import InlineWorker from './intake.worker.ts?worker&inline';
import type { IntakeEvent, IntakeInput, IntakeProgress, IntakeResult } from './protocol.ts';

type WorkerPort = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;
type WorkerFactory = () => WorkerPort;
type Run = { worker: WorkerPort; reject: (reason: unknown) => void };

const spawnWorker: WorkerFactory = () => new InlineWorker();

export class IntakeHost {
  private active: Run | undefined;
  private nextNonce = 0;

  constructor(private readonly createWorker: WorkerFactory = spawnWorker) {}

  cancel(): void {
    const run = this.active;
    if (!run) return;
    this.dispose(run);
    run.reject(new DOMException('Archive intake cancelled.', 'AbortError'));
  }

  read(input: IntakeInput, onProgress?: (progress: IntakeProgress) => void): Promise<IntakeResult> {
    this.cancel();
    const nonce = ++this.nextNonce;
    const basisDigest = input.basisDigest;
    return new Promise((resolve, reject) => {
      const worker = this.createWorker();
      const run = { worker, reject };
      this.active = run;

      const fail = (reason: unknown) => {
        if (this.active !== run) return;
        this.dispose(run);
        reject(reason);
      };
      worker.onmessage = (event: MessageEvent<IntakeEvent>) => {
        const message = event.data;
        if (this.active !== run) return;
        if (!message || typeof message !== 'object') {
          fail(new Error('The archive worker returned an invalid event.'));
          return;
        }
        if (message.nonce !== nonce || message.basisDigest !== basisDigest) return;
        if (message.type === 'progress') {
          try {
            onProgress?.(message.progress);
          } catch (error) {
            fail(error);
          }
        } else if (message.type === 'error') {
          fail(new Error(message.message));
        } else if (message.type === 'result') {
          this.dispose(run);
          resolve(message.result);
        } else {
          fail(new Error('The archive worker returned an unknown event.'));
        }
      };
      worker.onerror = (event) => {
        event.preventDefault();
        fail(new Error(event.message || 'The archive worker stopped unexpectedly.'));
      };
      worker.onmessageerror = () => fail(new Error('The archive worker returned an unreadable message.'));

      try {
        worker.postMessage({ ...input, type: 'read', nonce });
      } catch (error) {
        fail(error);
      }
    });
  }

  private dispose(run: Run): void {
    if (this.active === run) this.active = undefined;
    const { worker } = run;
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }
}

