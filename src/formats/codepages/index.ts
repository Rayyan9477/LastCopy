import { cp437, cp850 } from './oem.ts';

// Visual FoxPro language driver IDs whose encodings are available in this build.
const driverPages = new Map<number, string>([
  [0x01, 'cp437'], [0x02, 'cp850'], [0x03, 'windows-1252'], [0x04, 'macintosh'],
  [0x65, 'ibm866'], [0x78, 'big5'], [0x79, 'euc-kr'], [0x7a, 'gbk'],
  [0x7b, 'shift_jis'], [0x7c, 'windows-874'], [0x7d, 'windows-1255'],
  [0x7e, 'windows-1256'], [0x96, 'x-mac-cyrillic'], [0xc8, 'windows-1250'],
  [0xc9, 'windows-1251'], [0xca, 'windows-1254'], [0xcb, 'windows-1253'],
]);

export const declaredCodePage = (mark: number): string | undefined => driverPages.get(mark);

export function decodeFieldText(bytes: Uint8Array, page: string, trimPadding = false): string {
  let end = bytes.length;
  if (trimPadding) {
    while (end > 0 && (bytes[end - 1] === 0x20 || bytes[end - 1] === 0x00)) end -= 1;
  }
  if (page === 'cp437' || page === 'cp850') {
    const upper = page === 'cp437' ? cp437 : cp850;
    let result = '';
    for (let index = 0; index < end; index += 1) {
      const byte = bytes[index];
      result += byte < 0x80 ? String.fromCharCode(byte) : upper[byte - 0x80];
    }
    return result;
  }
  return new TextDecoder(page, { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, end));
}
