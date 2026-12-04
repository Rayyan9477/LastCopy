import { currentBuild } from '../../domain/build.ts';

type ErrorCheck = { variant: string; change: string; accepted: number; row: string[]; aggregate: string };
type BrowserEvidence = {
  engine: string; version: string; replayed: number; businessDigest: string; requests: number; held: string[]; receiptSha256: string;
};
interface ProofReport {
  build: string; date: string;
  fixtures: { files: number; reproduced: number; tests: number; profiles: string[] };
  offsetting: ErrorCheck[];
  stale: { old: string; edit: string; changed: number; retained: number };
  browsers: BrowserEvidence[];
  access: { version: string; surfaces: number; serious: number; critical: number; keyboard: boolean; reflow: boolean; cancel: boolean };
}
declare const __LASTCOPY_PROOF__: ProofReport | null;
const result = __LASTCOPY_PROOF__;

export function ProofPage({ openDemo }: { openDemo: () => void }) {
  return <main className="standalone proof-page" aria-labelledby="proof-title">
    <header className="case-heading"><div><h1 id="proof-title">Verification evidence</h1>
      <p>Measured results for the synthetic Cedar Street archive.</p></div>
      <button type="button" className="primary" onClick={openDemo}>Run the Cedar Street demo</button></header>
    <section className="card proof-build" aria-label="Evidence identity">
      <dl><div><dt>Build fingerprint</dt><dd><code data-build={currentBuild.build}>{currentBuild.build}</code></dd></div>
        {result && <div><dt>Evidence date</dt><dd><time dateTime={result.date}>{result.date}</time></dd></div>}</dl>
    </section>
    {!result ? <p className="alert" role="status">No measured evidence is bundled for this build.</p> : <>
      <section className="card" aria-labelledby="fixture-title">
        <h2 id="fixture-title">Fixture and regression checks</h2>
        <dl className="proof-metrics">
          <div><dt>Approved files verified</dt><dd>{result.fixtures.files}</dd></div>
          <div><dt>Inputs reproduced byte-for-byte</dt><dd>{result.fixtures.reproduced}</dd></div>
          <div><dt>Automated tests passed</dt><dd>{result.fixtures.tests}</dd></div>
        </dl>
        <p>Source profiles tested · {result.fixtures.profiles.join(' · ')}</p>
      </section>
      <section className="card" aria-labelledby="offsetting-title">
        <h2 id="offsetting-title">Offsetting errors in an 18-loan total</h2>
        <div className="proof-table"><table>
          <caption>Detecting membership and attribute errors at each comparison level</caption>
          <thead><tr><th scope="col">Fixture</th><th scope="col">Change</th><th scope="col">Row-keyed evidence</th><th scope="col">Aggregate only</th></tr></thead>
          <tbody>{result.offsetting.map((test) => <tr key={test.variant}>
            <th scope="row">{test.variant}</th><td>{test.change}</td><td>{test.row.join(' · ')}</td><td>{test.aggregate}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section className="card" aria-labelledby="stale-title">
        <h2 id="stale-title">Decisions bound to cited evidence</h2>
        <p>{result.stale.old} → {result.stale.edit} · {result.stale.changed} stale · {result.stale.retained} carried.</p>
      </section>
      <section className="card" aria-labelledby="replay-title">
        <h2 id="replay-title">Release replay and network activity</h2>
        <ul className="proof-browsers">{result.browsers.map((item) => <li key={item.engine}>
          <strong>{item.engine} {item.version}</strong>
          <p>✓ {item.replayed} matching replays · {item.requests} network requests after load · Held {item.held.join(', ')}</p>
          <code>{item.businessDigest}</code>
        </li>)}</ul>
        <p>Both browsers downloaded byte-identical replay receipts. SHA-256 <code>{result.browsers[0]?.receiptSha256}</code></p>
      </section>
      <section className="card" aria-labelledby="access-title">
        <h2 id="access-title">Accessibility and recovery</h2>
        <p>axe-core {result.access.version} · {result.access.surfaces} screens checked · {result.access.serious} serious · {result.access.critical} critical</p>
        <ul>{result.access.keyboard && <li>Keyboard-only review, release and replay completed.</li>}
          {result.access.reflow && <li>Review panes reachable at mobile width and 200% zoom.</li>}
          {result.access.cancel && <li>Intake cancelled before a result was published, then retried.</li>}</ul>
      </section>
    </>}
    <p className="muted">These checks cover the bundled fixtures and recorded browser runs.</p>
  </main>;
}
