import { continuesCase, decodeCase, encodeCase } from './case-file.ts';
import type { CaseDocument, CaseHead } from './case-file.ts';
import type { CaseLease } from './lock.ts';

const storeName = 'cases';
export const databaseName = 'lastcopy-case-v1';

interface StoredRevision { id: string; revision: number; digest: string; bytes: Uint8Array; updatedAt: string }
export type StoredHead = CaseHead;
export type CaseSummary = Pick<StoredRevision, 'id' | 'revision' | 'updatedAt'>;
export class RevisionConflict extends Error {
  constructor(message = 'The saved revision changed. Reopen the latest browser copy before saving again.') { super(message); }
}

function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function read<T>(select: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const request = select(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  } finally { db.close(); }
}

export async function storedHead(id: string): Promise<StoredHead | null> {
  const found = await read<StoredRevision | undefined>((store) => store.get(id));
  return found ? { revision: found.revision, digest: found.digest } : null;
}

export async function openStored(id: string): Promise<CaseDocument | null> {
  const found = await read<StoredRevision | undefined>((store) => store.get(id));
  return found ? decodeCase(found.bytes) : null;
}

export async function listStored(): Promise<CaseSummary[]> {
  const db = await database();
  try {
    const cases = await new Promise<CaseSummary[]>((resolve, reject) => {
      const summaries: CaseSummary[] = [];
      const transaction = db.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const { id, revision, updatedAt } = cursor.value as StoredRevision;
        if (typeof id === 'string' && Number.isInteger(revision) && typeof updatedAt === 'string'
          && Number.isFinite(Date.parse(updatedAt))) summaries.push({ id, revision, updatedAt });
        cursor.continue();
      };
      transaction.oncomplete = () => resolve(summaries);
      transaction.onabort = () => reject(transaction.error ?? request.error);
    });
    return cases.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally { db.close(); }
}

async function change(id: string, expected: StoredHead | null, lease: CaseLease, next?: CaseDocument) {
  if (lease.state !== 'writer') throw new Error('A case write requires the editing lock.');
  const record: StoredRevision | undefined = next && { id, revision: next.revision, digest: next.caseDigest,
    bytes: encodeCase(next), updatedAt: next.updatedAt };
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      let transaction: IDBTransaction;
      try { transaction = db.transaction(storeName, 'readwrite', { durability: 'strict' }); }
      catch (error) {
        if (!(error instanceof TypeError)) throw error;
        transaction = db.transaction(storeName, 'readwrite');
      }
      const store = transaction.objectStore(storeName);
      const previous = store.get(id) as IDBRequest<StoredRevision | undefined>;
      let failure: unknown;
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Autosave was interrupted.'));
      previous.onsuccess = () => {
        const found = previous.result;
        if (found?.revision !== expected?.revision || found?.digest !== expected?.digest
          || (next && found && !continuesCase(next, found))) {
          failure = new RevisionConflict();
          transaction.abort();
          return;
        }
        try { if (record) store.put(record); else store.delete(id); }
        catch (error) { failure = error; transaction.abort(); }
      };
    });
  } finally { db.close(); }
}

export async function saveRevision(value: CaseDocument, expected: StoredHead | null, lease: CaseLease) {
  await change(value.caseId, expected, lease, value);
  return { revision: value.revision, digest: value.caseDigest };
}
export const deleteStored = (id: string, expected: StoredHead | null, lease: CaseLease) => change(id, expected, lease);
