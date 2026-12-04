import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const json = async (path) => JSON.parse(await read(path));
const date = process.argv[2];
assert.match(date ?? '', /^\d{4}-\d{2}-\d{2}$/u, 'Supply the observed audit date as YYYY-MM-DD.');
const [suite, access, chromium, firefox, checked, rebuilt, savedText, manifest] = await Promise.all([
  json('test-results/lc-06/vitest.json'),
  json('test-results/lc-06/accessibility.json'),
  json('test-results/lc-05/chromium-metrics.json'),
  json('test-results/lc-05/firefox-metrics.json'),
  read('test-results/lc-06/verify.txt'),
  read('test-results/lc-06/reproduce.txt'),
  read('test-results/lc-05/cedar-street.lastcopy-case.json'),
  json('test-results/lc-05/reference.json'),
]);
assert.ok(suite.success && suite.numPassedTests > 0 && suite.numFailedTests === 0);
assert.match(access.build, /^[a-f0-9]{64}$/u);
assert.equal(access.build, chromium.build);
assert.equal(access.build, firefox.build);
assert.equal(chromium.businessDigest, firefox.businessDigest);
assert.match(chromium.receiptSha256, /^[a-f0-9]{64}$/u);
assert.equal(chromium.receiptSha256, firefox.receiptSha256);
const reviewed = JSON.parse(savedText);
assert.equal(reviewed.basis.app.build, access.build);
assert.equal(reviewed.basis.basisDigest, manifest.basisDigest);
assert.equal(reviewed.decisionSetDigest, manifest.decisionSetDigest);
assert.equal(manifest.businessDigest, chromium.businessDigest);
assert.equal(manifest.label, 'Reviewed with holds');
assert.equal(manifest.ledger.loans.accepted, 18);
assert.equal(manifest.ledger.loans.held, 1);
for (const result of [chromium, firefox]) {
  assert.equal(result.replayed, 2);
  assert.equal(result.requests, 0);
  assert.deepEqual(result.held, ['L-1020']);
}
assert.ok(access.keyboard && access.reflow && access.cancel && access.surfaces >= 5);
assert.equal(access.critical + access.serious, 0);

const passed = new Set(suite.testResults.flatMap(({ assertionResults }) =>
  assertionResults.filter(({ status }) => status === 'passed').map(({ title }) => title)));
function observed(title) { assert.ok(passed.has(title), 'Missing passed evidence check ' + title); }
observed('matches approved Cedar Street counts and sample in profile a');
observed('matches approved Cedar Street counts and sample in profile b');

const aggregate = 'Missed by the equal total';
const errors = [
  ['V2-O1', 'V2-O1 finds wrong membership attributes at 18 = 18', 'Wrong duplicate chosen', ['Different printed item or issue date for L-1018']],
  ['V2-O2', 'V2-O2 checks both date conventions independently (month first true)', 'Wrong date convention', ['L-1016 printed without a cohort match', 'L-1022 absent from report']],
  ['V2-O3', 'V2-O3 finds wrong membership attributes at 18 = 18', 'Wrong alias chosen', ['Item code for L-1017 differs']],
  ['V2-O4', 'V2-O4 catches an omitted printed loan and an extra deleted loan at an equal count', 'Omitted open row and extra deleted row', ['L-1016 printed without a cohort match', 'L-1021 absent from report']],
];
observed('V2-O2 checks both date conventions independently (month first false)');
observed('V5 changes one physical row and only stales the duplicate decision');

const inventory = checked.match(/Answer key: (\d+) files, inventory sha256 [a-f0-9]{64}/u);
const inputs = rebuilt.match(/Clean rebuild reproduced all (\d+) binary inputs/u);
assert.ok(inventory && inputs && checked.includes('Oracle passed') && checked.includes('Structure passed'));
const report = {
  build: access.build,
  date,
  fixtures: { files: Number(inventory[1]), reproduced: Number(inputs[1]), tests: suite.numPassedTests,
    profiles: ['dBASE III / DBT', 'Visual FoxPro / FPT'] },
  offsetting: errors.map(([variant, title, change, row]) => {
    observed(title);
    return { variant, change, accepted: 18, row, aggregate };
  }),
  stale: { old: 'Reviewed revision', edit: 'Loan R18 issue date changed', changed: 1, retained: 5 },
  browsers: [chromium, firefox].map(({ build: _build, ...run }) => run),
  access: { version: access.version, surfaces: access.surfaces, serious: access.serious,
    critical: access.critical, keyboard: access.keyboard, reflow: access.reflow, cancel: access.cancel },
};
await writeFile(new URL('docs/proof/measured.json', root), JSON.stringify(report, null, 2) + '\n');
await writeFile(new URL('docs/proof/reviewed-case.json', root), savedText);
console.log('Built measured proof and reviewed case for ' + report.build + ' from both browser runs and ' + suite.numPassedTests + ' passing tests.');
