import type { FieldDescriptor, FieldObservation } from './types.ts';

type Scalar = Pick<FieldObservation, 'state' | 'value'>;
const asciiDecoder = new TextDecoder('windows-1252');
const julianUnixEpoch = 2440588;
const millisecondsPerDay = 86_400_000;

export const asAscii = (bytes: Uint8Array): string => asciiDecoder.decode(bytes);

export function calendarDate(year: number, month: number, day: number): string | null {
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
  const february = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  const lengths = [31, february, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > lengths[month - 1]) return null;
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

function decodeDate(raw: string): Scalar {
  if (/^ *$/u.test(raw)) return { state: 'blank' };
  if (!/^\d{8}$/u.test(raw)) return { state: 'malformed' };
  const value = calendarDate(Number(raw.slice(0, 4)), Number(raw.slice(4, 6)), Number(raw.slice(6)));
  return value === null ? { state: 'malformed' } : { state: 'value', value };
}

function decodeDateTime(bytes: Uint8Array): Scalar {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const julian = view.getInt32(0, true);
  const millis = view.getInt32(4, true);
  if (julian === 0 && millis === 0) return { state: 'blank' };
  if (julian <= 0 || millis < 0 || millis >= millisecondsPerDay) return { state: 'malformed' };
  const date = new Date((julian - julianUnixEpoch) * millisecondsPerDay + millis);
  if (!Number.isFinite(date.valueOf()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
    return { state: 'malformed' };
  }
  return { state: 'value', value: date.toISOString().replace(/(?:\.000)?Z$/u, '') };
}

function decodeNumeric(value: string): Scalar {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/u.exec(value);
  if (!match) return { state: 'malformed' };
  const [, sign, whole = '', fraction, fractionalOnly, exponent] = match;
  if (exponent === undefined) return { state: 'value', value };
  const power = Number(exponent);
  if (!Number.isSafeInteger(power) || Math.abs(power) > 255) return { state: 'malformed' };
  const digits = whole + (fraction ?? fractionalOnly ?? '');
  const point = whole.length + power;
  const width = Math.max(digits.length, point) + Math.max(0, -point);
  if (width > 255) return { state: 'malformed' };
  const decimal = point <= 0 ? '0.' + '0'.repeat(-point) + digits
    : point >= digits.length ? digits.padEnd(point, '0')
      : digits.slice(0, point) + '.' + digits.slice(point);
  return { state: 'value', value: (sign === '-' ? '-' : '') + decimal };
}

export function decodeScalar(field: FieldDescriptor, bytes: Uint8Array): Scalar {
  if (field.type === 'C') {
    return { state: bytes.every((byte) => byte === 0x20 || byte === 0) ? 'blank' : 'undecoded' };
  }
  if (field.type === 'I') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { state: 'value', value: String(view.getInt32(0, true)) };
  }
  if (field.type === 'T') return decodeDateTime(bytes);
  const raw = asAscii(bytes);
  if (field.type === 'D') return decodeDate(raw);
  const value = raw.replace(/^ +| +$/gu, '');
  if (value === '') return { state: 'blank' };
  if (field.type === 'L') {
    if (/^[TY]$/iu.test(value)) return { state: 'value', value: true };
    if (/^[FN]$/iu.test(value)) return { state: 'value', value: false };
    if (value === '?') return { state: 'value', value: 'unknown' };
    return { state: 'malformed' };
  }
  return decodeNumeric(value);
}
