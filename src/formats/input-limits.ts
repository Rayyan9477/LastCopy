import { maxInputBytes } from './adapter.ts';

export const maxCaseBytes = 250 * 1024 * 1024;

export function requireArchiveSizes(
  files: readonly Pick<File, 'size'>[], inputLimit = maxInputBytes, caseLimit = maxCaseBytes,
) {
  let total = 0;
  for (const { size } of files) {
    if (!Number.isSafeInteger(size) || size < 0 || size > inputLimit) {
      throw new RangeError(`The selected input exceeds the ${inputLimit}-byte file limit.`);
    }
    total += size;
    if (total > caseLimit) throw new RangeError('The selected files exceed the case byte limit. Remove a file or choose a smaller source.');
  }
}
