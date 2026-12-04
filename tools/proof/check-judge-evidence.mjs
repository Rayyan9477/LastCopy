// Offline check of the recorded synthetic Cedar Street (dBASE III / DBT) judge evidence.
// Usage: node tools/proof/check-judge-evidence.mjs <evidence-directory>
// It checks recorded files against each other. It does not replay the app, rederive the
// reconciliation, authenticate anyone, or say anything about real-world data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { outputs as OUTPUTS } from '../../src/export/manifest.ts';
import { packRelease, sameBytes, unpackRelease } from '../../src/export/zip.ts';

const ORIGINALS = { // fixed role to file name; names inside JSON are never used as paths
  catalogue: 'TOOLS.DBF',
  'catalogue-memo': 'TOOLS.DBT',
  loans: 'LOANS.DBF',
  'loans-memo': 'LOANS.DBT',
  report: 'cedar-street-loans-2026-04-18.pdf',
};
const HELD = { key: 'loans:20', loanId: 'L-1020', nextAction: 'Shelf check T-099.' };
const HEX = /^[0-9a-f]{64}$/u;

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const text = new TextDecoder('utf-8', { fatal: true });
const show = (value) => JSON.stringify(value)?.slice(0, 90);
const same = (label, actual, expected) => {
  try { assert.deepStrictEqual(actual, expected); } catch {
    throw new Error(`${label}: expected ${show(expected)}, got ${show(actual)}`);
  }
};
const lines = (bytes) => text.decode(bytes).split('\n').filter(Boolean).map((line) => JSON.parse(line));
const byRole = (list) => [...list].map(({ role, sha256 }) => ({ role, sha256 })).sort((a, b) => (a.role < b.role ? -1 : a.role > b.role ? 1 : 0));
// The recorded digest format orders object keys and encodes fractional coordinates as strings.
const digest = (value) => sha(JSON.stringify(value, (_key, item) => {
  if (typeof item === 'number' && !Number.isInteger(item)) return String(item);
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]));
}));

function check(dir) {
  const read = (...path) => readFileSync(join(dir, ...path));
  const json = (...path) => JSON.parse(text.decode(read(...path)));
  const measured = json('measured.json');
  const zipBytes = read('release.zip');
  const receiptBytes = read('replay-receipt.json');
  const receipt = JSON.parse(text.decode(receiptBytes));
  const caseFile = json('case.json');

  // Zip inventory, manifest and outputs.
  const files = unpackRelease(zipBytes);
  assert.ok(sameBytes(zipBytes, packRelease(files)), 'Release ZIP does not match the app export format.');
  const manifest = JSON.parse(text.decode(files['manifest.json']));
  const releaseId = sha(files['manifest.json']);
  same('receipt.releaseId vs SHA-256 of manifest.json', receipt.releaseId, releaseId);
  same('manifest.schema', manifest.schema, 'lastcopy.manifest/1');
  same('manifest output paths', manifest.outputs.map((o) => o.path).sort(), [...OUTPUTS].sort());
  for (const { path, sha256, bytes } of manifest.outputs) {
    assert.ok(HEX.test(sha256), `${path}: descriptor sha256 is not a SHA-256`);
    same(`${path} byte length`, files[path].length, bytes);
    same(`${path} sha256`, sha(files[path]), sha256);
  }

  // Proof build and recorded browser receipts.
  const build = measured.build;
  assert.ok(HEX.test(build), 'measured.json build is not a SHA-256');
  same('manifest app keys', Object.keys(manifest.app).sort(), ['build', 'version']);
  same('manifest.app.build vs measured.build', manifest.app.build, build);
  same('case basis build vs measured.build', caseFile.basis?.app?.build, build);
  const receiptSha = sha(receiptBytes);
  same('browser records', measured.browsers.map((b) => b.engine).sort(), ['Chromium', 'Firefox']);
  for (const b of measured.browsers) {
    same(`${b.engine} replays`, b.replayed, 2);
    same(`${b.engine} post-load requests`, b.requests, 0);
    same(`${b.engine} held`, b.held, ['L-1020']);
    same(`${b.engine} businessDigest vs manifest`, b.businessDigest, manifest.businessDigest);
    same(`${b.engine} receiptSha256 vs supplied replay-receipt.json`, b.receiptSha256, receiptSha);
  }

  // Case binding.
  const { caseDigest, ...casePayload } = caseFile;
  same('case schema', caseFile.schema, 'lastcopy.case/1');
  same('case fingerprint', caseDigest, digest(casePayload));
  same('case basisDigest vs manifest', caseFile.basis?.basisDigest, manifest.basisDigest);
  same('case decisionSetDigest vs manifest', caseFile.decisionSetDigest, manifest.decisionSetDigest);
  const basis = JSON.parse(text.decode(files['basis.json']));
  same('case basis vs release basis', caseFile.basis, basis);
  const events = lines(files['decisions.jsonl']);
  for (const [kind, field] of Object.entries({ decision: 'decisions', policy: 'policies', evidence: 'evidence' })) {
    same('case journal ' + field, caseFile.journal[field], events.filter((event) => event.kind === kind).map(({ value }) => value));
  }

  // Manifest content for this sample.
  same('manifest label', manifest.label, 'Reviewed with holds');
  same('manifest dates', manifest.dates, { control: '2026-04-18', cutover: '2026-04-18' });
  same('manifest comparison', manifest.comparison, {
    accepted: 18, explainedDifferences: 0, level: 'row-keyed', possibleRange: [18, 19], report: 18, state: 'matched',
  });
  same('manifest loan ledger', manifest.ledger.loans,
    { accepted: 18, excluded: 2, held: 1, historical: 3, physical: 24, unreadBytes: 0 });

  // Receipt: exact keys and values.
  same('receipt keys', Object.keys(receipt).sort(),
    ['app', 'basisDigest', 'businessDigest', 'decisionSetDigest', 'heldLoans', 'originals', 'releaseId', 'schema']);
  same('receipt', receipt, {
    schema: 'lastcopy.replay-receipt/1',
    releaseId,
    app: manifest.app,
    basisDigest: manifest.basisDigest,
    decisionSetDigest: manifest.decisionSetDigest,
    businessDigest: manifest.businessDigest,
    originals: byRole(basis.originals),
    heldLoans: [HELD],
  });
  same('receipt heldLoans keys', Object.keys(receipt.heldLoans[0]).sort(), ['key', 'loanId', 'nextAction']);
  assert.ok(receiptBytes.at(-1) === 0x0a, 'replay-receipt.json does not end with a newline');

  // Originals by fixed role name, bound to basis, case and receipt.
  const actual = Object.entries(ORIGINALS).map(([role, name]) => ({ role, sha256: sha(read('originals', name)) }));
  same('originals vs basis.json', byRole(actual), byRole(basis.originals));
  same('originals vs case basis', byRole(actual), byRole(caseFile.basis.originals));
  same('originals vs receipt', byRole(actual), receipt.originals);

  // Physical accountability from the exported rows.
  const catalogue = lines(files['catalogue.jsonl']);
  const loans = lines(files['loans.jsonl']);
  const exceptions = lines(files['exceptions.jsonl']);
  same('projected business digest', digest({ catalogue, loans, exceptions }), manifest.businessDigest);
  const count = (d) => loans.filter((row) => row.disposition === d).length;
  for (const [role, rows, physical] of [['loans', loans, 24], ['catalogue', catalogue, 32]]) {
    same(role + ' physical row keys', rows.map(({ key }) => key).sort(),
      Array.from({ length: physical }, (_, index) => role + ':' + (index + 1)).sort());
  }
  same('loans by disposition', ['accepted-open', 'historical', 'excluded', 'held'].map(count), [18, 3, 2, 1]);
  same('loans in printed control cohort', loans.filter(({ controlMember }) => controlMember).length, 18);
  same('held loan rows', loans.filter(({ disposition }) => disposition === 'held').map(({ key, loanId }) => ({ key, loanId })),
    [{ key: HELD.key, loanId: HELD.loanId }]);
  const hold = exceptions.filter(({ kind, key, disposition }) => kind === 'row' && key === HELD.key && disposition === 'held');
  same('held physical row next action', hold.map(({ nextAction }) => nextAction), [HELD.nextAction]);

  return { build, releaseId };
}

try {
  assert.ok(process.argv.length === 3, 'usage: node tools/proof/check-judge-evidence.mjs <evidence-directory>');
  const { build, releaseId } = check(resolve(process.argv[2]));
  console.log('Judge evidence consistent (synthetic Cedar Street, dBASE III / DBT): 24 loans = 18 accepted-open + 3 historical + 2 excluded + 1 held; report 18 of 18 matched; Chromium and Firefox receipts identical.');
  console.log(`build ${build}`);
  console.log(`release ${releaseId}`);
  console.log(`held ${HELD.key} ${HELD.loanId}: ${HELD.nextAction}`);
  console.log('Scope: recorded synthetic artifacts. Recompute the review with the app replay.');
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  process.exitCode = 1;
}
