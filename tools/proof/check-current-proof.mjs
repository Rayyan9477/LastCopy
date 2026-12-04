import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const gateRoot = new URL('docs/proof/gates/', root);
const read = (path) => readFile(new URL(path, root), 'utf8');
const proof = JSON.parse(await read('docs/proof/measured.json'));
const reviewed = JSON.parse(await read('docs/proof/reviewed-case.json'));
assert.match(proof.build, /^[a-f0-9]{64}$/u);
assert.equal(reviewed.basis.app.build, proof.build, 'Reviewed case and measured proof disagree.');

const requiredLinks = {
  'README.md': 'Browser and replay evidence',
  'HANDOFF.md': 'Current verification',
  'docs/judge-review.md': 'Current build evidence',
  'docs/submission.md': 'Current build evidence',
  'docs/launch-checklist.md': 'Current build evidence',
};
const buildHeading = /^Measured .+ on (?:production )?build \x60([a-f0-9]{64})\x60/mu;
const explicitBuild = /\bbuild\s+\x60([a-f0-9]{7,64})\x60/iu;
const currentBuild = /\b(?:current|latest|same|this) build\b/iu;
const speech = /\b(?:NVDA|screen[- ]reader|speech checkpoints?)\b/iu;
const success = /\b(?:passed|passes|passing|matched|completed|succeeded|successful(?:ly)?|fully green)\b|\bread\s+(?:all|every)\b|\b\d+\s*(?:\/|of)\s*\d+\b/iu;
const checkpointTotal = 14;
const fullPass = /\bNVDA\b.*\bpassed all 14 speech checkpoints\b/iu;
const cleanMarkdown = (text) => text
  .replace(/<!--[\s\S]*?-->/gu, '')
  .replace(/^[ \t]*(?:\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*(?:\x60{3,}|~{3,})[ \t]*$/gmu, '');
const labelKey = (text) => text.trim().replace(/\s+/gu, ' ').toLowerCase();

async function markdown(directory) {
  const files = [];
  for (const entry of await readdir(new URL(directory, root), { withFileTypes: true })) {
    if (entry.isDirectory()) files.push(...await markdown(directory + entry.name + '/'));
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(directory + entry.name);
  }
  return files;
}

function links(text) {
  const found = [];
  const references = new Map([...text.matchAll(/^[ \t]{0,3}\[([^\]\r\n]+)\]:[ \t]*<?([^\s>]+)>?/gmu)]
    .map(([, id, target]) => [labelKey(id), target]));
  for (const match of text.matchAll(/(?<!!)\[([^\]\n]+)\]\(\s*<?([^\s)>]+)>?(?:\s+["'][^"'\n]*["'])?\s*\)/gu)) {
    found.push({ label: match[1], target: match[2], index: match.index });
  }
  for (const match of text.matchAll(/(?<!!)\[([^\]\n]+)\](?:[ \t]*\[([^\]\n]*)\])?(?![:(])/gu)) {
    const target = references.get(labelKey(match[2] || match[1]));
    if (target) found.push({ label: match[1], target, index: match.index });
  }
  for (const match of text.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>(.*?)<\/a\s*>/gisu)) {
    found.push({ label: match[4].replace(/<[^>]+>/gu, ''), target: match[1] ?? match[2] ?? match[3], index: match.index });
  }
  return found;
}

const documents = ['README.md', 'HANDOFF.md', 'PRODUCT.md', 'ARCHITECTURE.md', 'DATA-FLOW.md',
  'IMPLEMENTATION-PLAN.md', 'WORKFLOWS.md', ...await markdown('docs/')];
const gateBuilds = new Map();
for (const path of documents) {
  const text = cleanMarkdown(await read(path));
  const required = requiredLinks[path] && labelKey(requiredLinks[path]);
  let foundRequired = false;
  for (const { label, target, index } of links(text)) {
    const requiredMatch = !!required && labelKey(label) === required;
    const url = new URL(target, new URL(path, root));
    const isGate = url.protocol === 'file:' && url.pathname.startsWith(gateRoot.pathname) && url.pathname.endsWith('.md');
    if (requiredMatch) {
      assert.ok(isGate, path + ' must link to a local measured gate for ' + label + '.');
      foundRequired = true;
    }
    if (!isGate) continue;
    const end = text.indexOf('\n', index);
    const line = text.slice(text.lastIndexOf('\n', index) + 1, end < 0 ? undefined : end);
    const lineBuild = explicitBuild.exec(line)?.[1];
    const refersToCurrent = requiredMatch || /\b(?:current|latest)\b/iu.test(label)
      || (!path.startsWith('docs/proof/gates/') && currentBuild.test(line)
        && (!lineBuild || proof.build.startsWith(lineBuild.toLowerCase())));
    if (!gateBuilds.has(url.pathname)) {
      const gate = await readFile(url, 'utf8');
      gateBuilds.set(url.pathname, buildHeading.exec(gate)?.[1]);
    }
    if (refersToCurrent) {
      assert.equal(gateBuilds.get(url.pathname), proof.build, path + ' links to a different build at ' + target + '.');
    }
  }
  if (required) assert.ok(foundRequired, path + ' has no measured build link.');
}

assert.match(proof.date, /^\d{4}-\d{2}-\d{2}$/u);
const nvda = JSON.parse(await read('docs/proof/nvda-' + proof.date + '.json'));
assert.equal(nvda.build, proof.build, 'Screen-reader record and measured proof disagree.');
assert.equal(nvda.date, proof.date);
if (nvda.status === 'passed') {
  assert.equal(nvda.checkpoints.length, checkpointTotal);
  assert.ok(nvda.checkpoints.every(({ matched }) => matched));
  assert.equal(nvda.nativeReceipt.method, 'native Enter');
  assert.equal(nvda.retainedHold.loanId, 'L-1020');
} else {
  assert.equal(nvda.status, 'incomplete');
  assert.ok(nvda.reason && Array.isArray(nvda.checkpoints) && nvda.checkpoints.length <= checkpointTotal,
    'Record why the native audit is incomplete and retain the observed checkpoints.');
}

const accessibilityPath = 'docs/proof/accessibility.md';
const accessibility = await read(accessibilityPath);
const current = accessibility.split(/^## /mu)[1];
assert.ok(current?.includes(proof.build), 'The first accessibility record must name the current build.');
assert.equal(fullPass.test(current), nvda.status === 'passed', 'The current accessibility summary must match the speech result.');

for (const path of documents) {
  const text = cleanMarkdown(path === accessibilityPath ? current : await read(path));
  const datedGate = path.startsWith('docs/proof/gates/');
  const recordedBuild = buildHeading.exec(text)?.[1];
  const pastGate = datedGate && recordedBuild !== proof.build;
  const historicalLog = path === 'docs/proof/build-log.md';
  const withoutLinks = text.replace(/\[([^\]\r\n]+)\]\([^)\r\n]+\)/gu, '$1');
  const statements = withoutLinks.split(/\r?\n|(?<=[.!?])\s+(?=[A-Z])/u);
  for (const statement of statements) {
    if (!speech.test(statement) || !success.test(statement)) continue;
    const build = explicitBuild.exec(statement)?.[1];
    if (build && !proof.build.startsWith(build.toLowerCase()) && (!currentBuild.test(statement) || pastGate || historicalLog)) continue;
    if ((pastGate || historicalLog) && !build) continue;
    assert.equal(nvda.status, 'passed', path + ' claims an NVDA pass without matching build evidence.');
    const count = /\b(\d+)\s*(?:\/|of)\s*(\d+)\b|\b(\d+)\s+(?:speech )?checkpoints?\b/iu.exec(statement);
    if (count) {
      assert.equal(Number(count[1] ?? count[3]), checkpointTotal, path + ' cites an incorrect NVDA checkpoint count.');
      if (count[2]) assert.equal(Number(count[2]), checkpointTotal, path + ' cites an incorrect NVDA checkpoint total.');
    }
  }
}

console.log('Current proof links, reviewed case and accessibility record agree on build ' + proof.build + '.');
