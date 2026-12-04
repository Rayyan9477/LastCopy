import { useEffect, useRef, useState } from 'react';
import { deleteStored, RevisionConflict, saveRevision, storedHead } from '../../persistence/autosave.ts';
import type { StoredHead } from '../../persistence/autosave.ts';
import { continuesCase } from '../../persistence/case-file.ts';
import type { CaseDocument } from '../../persistence/case-file.ts';
import { acquireCase } from '../../persistence/lock.ts';
import type { CaseLease } from '../../persistence/lock.ts';

const message = 'Browser autosave is unavailable. Download the case file to keep your review.';
export function useAutosave(caseId: string, active: boolean, reopenStored: boolean, opening?: CaseDocument) {
  const lease = useRef<CaseLease | undefined>(undefined);
  const enabled = useRef(reopenStored);
  const head = useRef<StoredHead | null>(null);
  const lineage = useRef({ caseId, opening, browserDigest: undefined as string | undefined });
  const pending = useRef<Promise<void> | undefined>(undefined);
  const [locking, setLocking] = useState(true);
  const [readOnly, setReadOnly] = useState(false);
  const [autoSave, setAutoSave] = useState(reopenStored);
  const [error, setError] = useState('');

  function fail(reason: unknown) {
    if (reason instanceof RevisionConflict) {
      setReadOnly(true);
      lease.current?.release();
      lease.current = undefined;
      setError(reason.message);
    } else {
      setError(message);
    }
    enabled.current = false;
    setAutoSave(false);
  }

  useEffect(() => {
    let open = true;
    if (lineage.current.caseId !== caseId || lineage.current.opening !== opening) {
      lineage.current = { caseId, opening, browserDigest: undefined };
    }
    const opened = lineage.current;
    head.current = null;
    setLocking(active);
    setReadOnly(false);
    if (active) void acquireCase(caseId).then(async (next) => {
      if (!open) { next.release(); return; }
      lease.current = next;
      setReadOnly(next.state === 'read-only');
      try {
        if (next.state === 'writer') {
          const latest = await storedHead(caseId);
          if (open) {
            head.current = latest;
            const continuesBrowser = !latest || (opened.browserDigest === undefined
              ? !!opening && continuesCase(opening, latest)
              : latest.digest === opened.browserDigest);
            if (continuesBrowser) opened.browserDigest = latest?.digest;
            else fail(new RevisionConflict('This browser has a different saved revision for this case. Open the browser copy or reopen the file as a separate case.'));
          }
        } else if (next.state === 'unavailable' && open) fail(undefined);
      } catch (error) {
        if (open) fail(error);
      } finally {
        if (open) setLocking(false);
      }
    }).catch((error) => { if (open) { fail(error); setLocking(false); } });
    return () => {
      open = false;
      const currentLease = lease.current;
      lease.current = undefined;
      if (currentLease) {
        if (pending.current) void pending.current.then(currentLease.release, currentLease.release);
        else currentLease.release();
      }
    };
  }, [active, caseId, opening]);

  async function persist(doc: CaseDocument) {
    const current = lease.current;
    if (readOnly || !current || current.state === 'read-only') throw new Error('This case is read-only in this tab.');
    if (!enabled.current || current.state !== 'writer' || head.current?.digest === doc.caseDigest) return;
    if (pending.current) throw new Error('Wait for the current browser save to finish.');
    const opened = lineage.current;
    pending.current = (async () => {
      try {
        const saved = await saveRevision(doc, head.current, current);
        opened.browserDigest = saved.digest;
        if (lease.current === current) head.current = saved;
      }
      catch (error) {
        if (lease.current === current) fail(error);
        if (error instanceof RevisionConflict) throw error;
      }
    })();
    try { await pending.current; }
    finally { pending.current = undefined; }
  }

  async function choose(enabledNow: boolean, document: CaseDocument) {
    if (locking || readOnly || pending.current) return;
    setError('');
    enabled.current = enabledNow;
    setAutoSave(enabledNow);
    if (enabledNow && lease.current?.state !== 'writer') fail(undefined);
    else if (enabledNow) await persist(document);
  }

  async function erase() {
    const current = lease.current;
    if (!current || current.state !== 'writer' || readOnly || pending.current) return;
    const opened = lineage.current;
    pending.current = (async () => {
      try {
        await deleteStored(caseId, head.current, current);
        opened.browserDigest = undefined;
        if (lease.current !== current) return;
        head.current = null;
        enabled.current = false;
        setAutoSave(false);
      } catch (error) {
        if (lease.current === current) fail(error);
        throw error;
      }
    })();
    try { await pending.current; }
    finally { pending.current = undefined; }
  }

  const acquiring = locking || (active && !lease.current && !readOnly && !error);
  return { locking: acquiring, readOnly, autoSave, error, persist, choose, erase, hasStored: head.current !== null };
}




