import { unzipSync, zipSync } from 'fflate';
import { outputs } from './manifest.ts';
import type { ReleasePath } from './manifest.ts';
import { requireValue } from '../persistence/validation.ts';

export const bundleLimit = 200 * 1024 * 1024;
const zipPaths: readonly ReleasePath[] = [...outputs, 'manifest.json'];
export type ReleaseFiles = Record<ReleasePath, Uint8Array>;
export const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, index) => byte === b[index]);

export function packRelease(files: ReleaseFiles): Uint8Array {
  requireValue(zipPaths.reduce((size, path) => size + files[path].length, 2048) <= bundleLimit, 'The ZIP would exceed 200 MiB. Download the individual files.');
  return zipSync(Object.fromEntries(zipPaths.map((path) => [path, files[path]])), {
    level: 0, mtime: new Date(1980, 0, 1),
  });
}

export function unpackRelease(bytes: Uint8Array): ReleaseFiles {
  requireValue(bytes.length >= 22 && bytes.length <= bundleLimit, 'Release ZIP is empty or exceeds 200 MiB.');
  // Our releases are single-disk ZIPs with stored entries and an unadorned end record.
  const end = bytes.length - 22;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  requireValue(view.getUint32(end, true) === 0x06054b50 && view.getUint32(end + 4, true) === 0
    && view.getUint16(end + 8, true) === zipPaths.length && view.getUint16(end + 10, true) === zipPaths.length
    && view.getUint16(end + 20, true) === 0 && view.getUint32(end + 12, true) + view.getUint32(end + 16, true) === end,
    'Release ZIP directory is invalid or has unexpected entries.');
  const checked = new Set<string>();
  const files = unzipSync(bytes, { filter: (file) => {
    requireValue(zipPaths.some((path) => path === file.name) && !checked.has(file.name), 'Unexpected or duplicate ZIP entry ' + file.name + '.');
    requireValue(file.compression === 0 && file.size === file.originalSize && file.size <= bytes.length, 'Invalid stored ZIP entry ' + file.name + '.');
    checked.add(file.name);
    return true;
  } });
  for (const path of zipPaths) requireValue(files[path] instanceof Uint8Array, 'Release ZIP is missing ' + path + '.');
  return files as ReleaseFiles;
}
