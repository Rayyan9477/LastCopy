export const reviewRulesVersion = 'lc-review-v1';

function canonicalValue(value: unknown): unknown {
  if (value == null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('A digest input contains a non-finite number.');
    return Number.isInteger(value) ? value : String(value);
  }
  if (Array.isArray(value)) return value.map((item) => canonicalValue(item ?? null));
  if (typeof value !== 'object') throw new Error('Unsupported digest input.');
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => [key, canonicalValue(item)]));
}

export const canonicalJson = (value: unknown) => JSON.stringify(canonicalValue(value));

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
export function digest(value: unknown): Promise<string> {
  return sha256(new TextEncoder().encode(canonicalJson(value)));
}
