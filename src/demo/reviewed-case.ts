import { currentBuild } from '../domain/build.ts';
import { decodeCase } from '../persistence/case-file.ts';

declare const __LASTCOPY_REVIEWED_CASE__: string | null;
const snapshot = __LASTCOPY_REVIEWED_CASE__;
export const reviewedDemoAvailable = snapshot !== null;

export async function readReviewedCase() {
  if (snapshot === null) throw new Error('The reviewed example is unavailable for this build.');
  const doc = await decodeCase(new TextEncoder().encode(snapshot));
  if (doc.basis.app.build !== currentBuild.build) throw new Error('The reviewed example belongs to a different build.');
  return doc;
}
