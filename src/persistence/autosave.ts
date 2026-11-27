import { decodeCase, encodeCase } from './case-file.ts';
import type { CaseDocument } from './case-file.ts';
import type { CaseLease } from './lock.ts';

const storeName = 'cases';
export const databaseName = 'lastcopy-case-v1';

interface StoredRevision { id: string; revision: number; digest: string; bytes: Uint8Array; updatedAt: string }
export type StoredHead = Pick<StoredRevision, 'revision' | 'digest'>;
export type CaseSummary = Pick<StoredRevision, 'id' | 'revision' | 'updatedAt'>;
export class RevisionConflict extends Error {
  constructor() { super('The saved revision changed. Reopen the latest browser copy before saving again.'); }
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
  return (await read<StoredRevision[]>((store) => store.getAll()))
    .map(({ id, revision, updatedAt }) => ({ id, revision, updatedAt }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function change(id: string, expected: StoredHead | null, lease: CaseLease, next?: StoredRevision) {
  if (lease.state !== 'writer') throw new Error('A case write requires the editing lock.');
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
          || (next && found && next.revision <= found.revision && next.digest !== found.digest)) {
          failure = new RevisionConflict();
          transaction.abort();
          return;
        }
        try { if (next) store.put(next); else store.delete(id); }
        catch (error) { failure = error; transaction.abort(); }
      };
    });
  } finally { db.close(); }
}

export async function saveRevision(value: CaseDocument, expected: StoredHead | null, lease: CaseLease) {
  const record: StoredRevision = { id: value.caseId, revision: value.revision, digest: value.caseDigest,
    bytes: encodeCase(value), updatedAt: value.updatedAt };
  await change(value.caseId, expected, lease, record);
  return { revision: record.revision, digest: record.digest };
}
export const deleteStored = (id: string, expected: StoredHead | null, lease: CaseLease) => change(id, expected, lease);
