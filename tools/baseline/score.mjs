import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const read = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const [excel, workbench, key] = await Promise.all([
  read('test-results/lc-07/excel.json'), read('test-results/lc-07/workbench.json'),
  read('fixtures/golden/cedar-street/ledger/expected.json'),
]);
const source = excel.find((entry) => entry.profile === 'profile-a' && entry.role === 'LOANS');
const tools = excel.find((entry) => entry.profile === 'profile-a' && entry.role === 'TOOLS');
assert.ok(source?.opened && tools?.opened && source.fields.includes('DATEIN') && tools.fields.includes('TOOLNO'));

// Builder classifications from the visible spreadsheet rows and mirrored PDF.
const decisions = new Map([
  ...Array.from({ length: 18 }, (_, i) => [i + 1, 'accepted-open']),
  [19, 'excluded'], [20, 'held'], [22, 'historical'], [23, 'historical'], [24, 'historical'],
]);
const physical = (key) => Number.parseInt(key.slice(1), 10);
const answer = new Map(Object.entries(key.after.loanDispositions).map(([key, disposition]) => [physical(key), disposition]));
assert.equal(answer.size, 24);
const imported = new Map(source.rows.map((row) => [Number.parseInt(row.MEMBER.slice(2), 10), row]));
assert.equal(imported.size, decisions.size);
assert.ok([...decisions.keys()].every((ordinal) => imported.has(ordinal)));
assert.ok(!imported.has(21) && !tools.rows.some((item) => item.TOOLNO === 'Q-099'));
assert.ok(source.rows.every((row) => !row.NOTES) && tools.rows.every((row) => !row.CONDITION));
assert.ok(excel.filter((item) => item.profile === 'profile-b').every((item) =>
  !item.opened || !item.fields.includes(item.role === 'LOANS' ? 'LOANNO' : 'TOOLNO')));

const grade = (result) => ({
  visible: result.size,
  correctlyClassified: [...result].filter(([ordinal, disposition]) => answer.get(ordinal) === disposition).length,
  orphanFoundAndHeld: result.get(20) === 'held',
  wronglyCarried: [...result].filter(([ordinal, disposition]) => disposition === 'accepted-open' && answer.get(ordinal) !== 'accepted-open').length,
  omitted: [...answer.keys()].filter((ordinal) => !result.has(ordinal)),
});
const app = new Map(workbench.dispositions.map(([key, state]) => [Number.parseInt(key.split(':')[1], 10), state]));
const output = { build: workbench.build, excelVersion: source.version, excel: grade(decisions), lastCopy: grade(app),
  excelImportSeconds: tools.readSeconds + source.readSeconds, workbenchScriptSeconds: workbench.seconds,
  visibleCatalogue: tools.rows.length, numericTimingIsNotOperatorTime: true, operator: 'builder-assisted' };
assert.equal(output.lastCopy.correctlyClassified, answer.size);
await writeFile(new URL('test-results/lc-07/score.json', root), JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
