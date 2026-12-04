import { useEffect, useState } from 'react';
import { readReviewedCase, reviewedDemoAvailable } from '../../demo/reviewed-case.ts';
import type { CaseDocument } from '../../persistence/case-file.ts';
import { ReopenedCase } from '../release/open-workspace.tsx';

export function ReviewedDemo({ openDemo }: { openDemo: () => void }) {
  const [doc, setDoc] = useState<CaseDocument>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!reviewedDemoAvailable) return;
    let active = true;
    void readReviewedCase().then((value) => {
      if (active) setDoc(value);
    }).catch((failure: unknown) => {
      if (active) setError(failure instanceof Error ? failure.message : 'The reviewed example could not be opened.');
    });
    return () => { active = false; };
  }, []);
  if (doc) return <ReopenedCase doc={doc} stored={false} close={openDemo} synthetic />;
  return <main className="standalone">
    <header className="case-heading"><div><h1>Cedar Street reviewed example</h1><p>Bundled synthetic case</p></div>
      <button type="button" className="secondary" onClick={openDemo}>Start a fresh Cedar Street review</button></header>
    {error || !reviewedDemoAvailable ? <p role="alert" className="alert">{error || 'The reviewed example is unavailable for this build.'}</p> :
      <p role="status" className="muted">Checking the saved case fingerprint…</p>}
  </main>;
}
