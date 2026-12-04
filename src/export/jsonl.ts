import { decodeUtf8, requireValue, textBytes } from '../persistence/validation.ts';

function orderProperties(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(orderProperties);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => [key, orderProperties(item)]));
}
export const wireJson = (value: unknown): string => JSON.stringify(orderProperties(value));
export const jsonBytes = (value: unknown) => textBytes.encode(wireJson(value) + '\n');
export const jsonlBytes = (records: readonly unknown[]) => textBytes.encode(records.map((record) => wireJson(record) + '\n').join(''));

export function readJsonl<T>(bytes: Uint8Array, guard: (value: unknown) => value is T, filename: string): T[] {
  let text: string;
  try { text = decodeUtf8(bytes); } catch { throw new Error(filename + ' contains invalid UTF-8.'); }
  if (!text) return [];
  requireValue(text.endsWith('\n'), filename + ' is missing its final line break.');
  return text.slice(0, -1).split('\n').map((line, index) => {
    let value: unknown;
    try { value = JSON.parse(line); } catch { throw new Error(filename + ' has invalid JSON on line ' + (index + 1) + '.'); }
    requireValue(guard(value) && wireJson(value) === line, filename + ' has an invalid typed record on line ' + (index + 1) + '.');
    return value;
  });
}
