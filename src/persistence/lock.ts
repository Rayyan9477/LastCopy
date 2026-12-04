export type CaseLease = { state: 'writer' | 'read-only' | 'unavailable'; release(): void };

export function acquireCase(caseId: string): Promise<CaseLease> {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    return Promise.resolve({ state: 'unavailable', release() {} });
  }
  return new Promise((resolve) => {
    void navigator.locks.request('lastcopy-case/' + caseId, { ifAvailable: true }, (lock) => {
      if (!lock) { resolve({ state: 'read-only', release() {} }); return; }
      return new Promise<void>((release) => resolve({ state: 'writer', release }));
    }).catch(() => resolve({ state: 'unavailable', release() {} }));
  });
}
