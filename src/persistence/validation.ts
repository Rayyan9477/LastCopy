export const textBytes = new TextEncoder();
const reader = new TextDecoder('utf-8', { fatal: true });
export const hex64 = /^[0-9a-f]{64}$/u;
export const rowKey = /^(catalogue|loans):[1-9][0-9]*$/u;
export const caseKey = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
export const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const hasText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
export const isHash = (value: unknown): value is string => typeof value === 'string' && hex64.test(value);
export const isInteger = (value: unknown, min = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
export const isEnum = <T extends string>(value: unknown, values: readonly T[]): value is T =>
  typeof value === 'string' && values.some((candidate) => candidate === value);
export const hasFields = (value: unknown, names: string[]): value is Record<string, string> =>
  isObject(value) && names.every((name) => hasText(value[name]));
export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export const decodeUtf8 = (bytes: Uint8Array) => reader.decode(bytes);
export function readJson(bytes: Uint8Array, name: string): unknown {
  try { return JSON.parse(decodeUtf8(bytes)) as unknown; }
  catch { throw new Error(name + ' contains invalid UTF-8 or JSON.'); }
}
