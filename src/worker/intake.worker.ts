import { readIntake } from './intake.ts';
import type { IntakeEvent, IntakeRequest } from './protocol.ts';

interface IntakeWorkerScope {
  onmessage: ((event: MessageEvent<IntakeRequest>) => void) | null;
  postMessage(message: IntakeEvent, transfer?: Transferable[]): void;
}

const scope = globalThis as unknown as IntakeWorkerScope;
scope.onmessage = async ({ data: request }) => {
  if (request.type !== 'read') return;
  const { nonce, basisDigest } = request;
  try {
    const { result, transfer } = await readIntake(request, (event) => scope.postMessage(event));
    scope.postMessage({ type: 'result', result, basisDigest, nonce }, transfer);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The selected source could not be read.';
    scope.postMessage({ type: 'error', message, basisDigest, nonce });
  }
};
