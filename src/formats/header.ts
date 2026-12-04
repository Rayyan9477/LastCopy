import { asAscii, calendarDate } from './scalars.ts';
import type { DbfHeader, FieldDescriptor, ProfileId } from './types.ts';

const fixedHeaderBytes = 32;
const descriptorBytes = 32;
const backlinkBytes = 263;

interface HeaderInspection {
  profileId: ProfileId | null;
  header: DbfHeader;
  headerBytes: number;
  fields: FieldDescriptor[];
  fault?: { start: number; length: number; detail: string };
}

function supportedType(type: string, length: number, flags: number, visual: boolean): boolean {
  if (visual && (flags & 0x04) && (type === 'C' || type === 'M')) return false;
  switch (type) {
    case 'C':
    case 'N': return true;
    case 'D': return length === 8;
    case 'L': return length === 1;
    case 'M': return length === (visual ? 4 : 10);
    case 'F': return visual;
    case 'I': return visual && length === 4;
    case 'T': return visual && length === 8;
    default: return false;
  }
}

export function inspectHeader(bytes: Uint8Array): HeaderInspection {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = bytes[0] ?? null;
  const visual = version === 0x30;
  const profileId: ProfileId | null = visual ? 'B-vfp' : version === 0x03 || version === 0x83 ? 'A-dbase3' : null;
  const header: DbfHeader = {
    version,
    lastUpdate: bytes.length >= 4 ? calendarDate(1900 + bytes[1], bytes[2], bytes[3]) : null,
    declaredRows: bytes.length >= 8 ? view.getUint32(4, true) : 0,
    headerLength: bytes.length >= 10 ? view.getUint16(8, true) : 0,
    recordLength: bytes.length >= 12 ? view.getUint16(10, true) : 0,
    tableFlags: bytes[28] ?? 0,
    codePageMark: bytes[29] ?? 0,
  };
  const headerBytes = Math.min(bytes.length, Math.max(fixedHeaderBytes, header.headerLength));
  const fields: FieldDescriptor[] = [];
  const base = { profileId, header, headerBytes, fields };
  const failed = (start: number, length: number, detail: string) => ({
    ...base, fields: [], fault: { start, length, detail },
  });
  if (bytes.length < fixedHeaderBytes) {
    return failed(0, bytes.length, 'The fixed DBF header is incomplete.');
  }
  if (profileId === null) return base;

  const standardTerminator = header.headerLength - 1 - (visual ? backlinkBytes : 0);
  const aligned = (at: number) => at >= fixedHeaderBytes && (at - fixedHeaderBytes) % descriptorBytes === 0;
  // Profile A only: one NUL after an aligned 0x0D terminator is accepted as header padding.
  const padded = !visual && header.headerLength <= bytes.length && aligned(header.headerLength - 2)
    && bytes[header.headerLength - 2] === 0x0d && bytes[header.headerLength - 1] === 0x00;
  const terminator = padded ? header.headerLength - 2 : standardTerminator;
  if (
    header.headerLength > bytes.length || terminator < fixedHeaderBytes
    || (terminator - fixedHeaderBytes) % descriptorBytes !== 0 || bytes[terminator] !== 0x0d
  ) {
    return failed(8, 2, 'The header length does not locate a complete descriptor area and terminator.');
  }
  const names = new Set<string>();
  let offset = 1;
  let nullBit = 0;
  for (let start = fixedHeaderBytes; start < terminator; start += descriptorBytes) {
    const name = asAscii(bytes.subarray(start, start + 11)).split('\u0000')[0].trimEnd();
    const type = String.fromCharCode(bytes[start + 11]);
    const length = bytes[start + 16];
    const decimals = bytes[start + 17];
    const flags = visual ? bytes[start + 18] : 0;
    const system = visual && Boolean(flags & 0x01);
    const nullFlags = system && type === '0' && name.toUpperCase() === '_NULLFLAGS';
    if (!name || names.has(name.toUpperCase()) || length === 0) {
      return failed(start, descriptorBytes, 'A field has an empty or duplicated name or a zero width.');
    }
    if (visual && view.getUint32(start + 12, true) !== offset) {
      return failed(start + 12, 4, 'The field displacement disagrees with the other field widths.');
    }
    names.add(name.toUpperCase());
    const field: FieldDescriptor = {
      name, type, length, offset, decimals, flags, system, descriptorStart: start,
      supported: nullFlags || (!system && supportedType(type, length, flags, visual)),
    };
    if (visual && !system && (flags & 0x02)) field.nullBit = nullBit++;
    fields.push(field);
    offset += length;
  }
  if (fields.length === 0 || offset !== header.recordLength) {
    return failed(10, 2, 'Record length does not equal the deletion byte and declared field widths.');
  }
  if (version === 0x03 && fields.some((field) => field.type === 'M')) {
    return failed(0, 1, 'A no-memo dBASE profile declares a memo field.');
  }
  return base;
}
