import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const results = fileURLToPath(new URL('test-results/proof-checker/', root));
await mkdir(results, { recursive: true });
const scratch = await mkdtemp(join(results, 'case-'));
const read = (path) => readFile(new URL(path, root), 'utf8');
async function put(path, contents) {
  const target = join(scratch, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

const proof = JSON.parse(await read('docs/proof/measured.json'));
const nvdaPath = 'docs/proof/nvda-' + proof.date + '.json';
const incomplete = { date: proof.date, build: proof.build, status: 'incomplete', checkpoints: [], reason: 'Synthetic evidence test.' };
const complete = {
  date: proof.date, build: proof.build, status: 'passed',
  checkpoints: Array.from({ length: 14 }, () => ({ matched: true })),
  nativeReceipt: { method: 'native Enter' }, retainedHold: { loanId: 'L-1020' },
};
const gate = 'docs/proof/gates/current.md';
const historical = 'docs/proof/gates/earlier.md';
const oldBuild = '851ab145061c2bb273e37a2806702015afc1b54364173aaeef93f84a712b42b9';
const docs = {
  'README.md': '[Browser and replay evidence](' + gate + ')',
  'HANDOFF.md': '[Current verification](' + gate + ')',
  'PRODUCT.md': '# Product',
  'ARCHITECTURE.md': '# Architecture',
  'DATA-FLOW.md': '# Data flow',
  'IMPLEMENTATION-PLAN.md': '# Plan',
  'WORKFLOWS.md': '# Workflows',
  'docs/judge-review.md': '[Current build evidence](proof/gates/current.md)',
  'docs/submission.md': '[Current build evidence](proof/gates/current.md)',
  'docs/launch-checklist.md': '[Current build evidence](proof/gates/current.md)',
  'docs/operator-notes.md': 'NVDA passed 14 of 14 checkpoints on build ' + '\x60' + oldBuild + '\x60.',
};
const accessibility = 'docs/proof/accessibility.md';
const accessibilityNote = (status) => '# Accessibility\n\n## Current audit\n\n' + status + ' on build \x60' + proof.build + '\x60.\n';
for (const [path, text] of Object.entries(docs)) await put(path, text + '\n');
await put(gate, 'Measured December 4 on build \x60' + proof.build + '\x60.\n');
await put(historical, 'Measured December 3 on build \x60' + oldBuild + '\x60.\n');
await put(accessibility, accessibilityNote('Windows focus blocked the walkthrough'));
await put(nvdaPath, JSON.stringify(incomplete));
await put('docs/proof/measured.json', JSON.stringify(proof));
await put('docs/proof/reviewed-case.json', await read('docs/proof/reviewed-case.json'));
const checker = join(scratch, 'tools/proof/check-current-proof.mjs');
await mkdir(dirname(checker), { recursive: true });
await copyFile(new URL('tools/proof/check-current-proof.mjs', root), checker);
const run = () => spawnSync(process.execPath, [checker], { encoding: 'utf8' });
const clean = run();
assert.equal(clean.status, 0, clean.stderr);

const cases = [
  ['README.md', 'On the current build NVDA read every checkpoint.', /claims an NVDA pass/u],
  ['docs/launch-checklist.md', 'The screen reader succeeded on the current build.', /claims an NVDA pass/u],
  ['docs/judge-review.md', 'NVDA was fully green on the latest build.', /claims an NVDA pass/u],
  ['docs/submission.md', 'NVDA Passed the current build.', /claims an NVDA pass/u],
  ['docs/proof/operator-test.md', '| Screen reader | Passed on the current build |', /claims an NVDA pass/u],
  ['docs/operator-notes.md', '[Current build evidence][prior]\n\n[prior]: proof/gates/earlier.md', /links to a different build/u],
  ['docs/operator-notes.md', '<a href="proof/gates/earlier.md">Latest build evidence</a>', /links to a different build/u],
  ['README.md', '[Browser and replay evidence](' + historical + ')', /links to a different build/u],
];
for (const [path, planted, expected] of cases) {
  const previous = docs[path] ?? '';
  try {
    await put(path, previous + '\n\n' + planted + '\n');
    const result = run();
    assert.equal(result.status, 1, planted);
    assert.match(result.stderr, expected);
  } finally { await put(path, previous + '\n'); }
}

await put(nvdaPath, JSON.stringify(complete));
await put(accessibility, accessibilityNote('NVDA passed all 14 speech checkpoints'));
await put('docs/operator-notes.md', 'NVDA passed 12 of 12 speech checkpoints on the current build.\n');
const wrongCount = run();
assert.equal(wrongCount.status, 1);
assert.match(wrongCount.stderr, /incorrect NVDA checkpoint count/u);
await put('docs/operator-notes.md', docs['docs/operator-notes.md'] + '\n');
const finished = run();
assert.equal(finished.status, 0, finished.stderr);
console.log('Proof checker accepted complete and incomplete test records and rejected ' + (cases.length + 1) + ' stale claims or links.');
