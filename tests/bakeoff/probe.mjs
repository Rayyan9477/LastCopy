import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

import { adaptDbf } from '../../src/formats/adapter.ts';

const root = new URL('../../', import.meta.url);
const dependencies = createRequire(new URL('.venv/lc01-js-probe/package.json', root));
const read = (file) => readFile(new URL(file, root));
const directory = 'fixtures/golden/cedar-street';

const pdfPath = dependencies.resolve('pdfjs-dist/legacy/build/pdf.mjs');
const pdfjs = await import(pathToFileURL(pdfPath));
const rows = (await read(`${directory}/ledger/report-lines.csv`)).toString('utf8').trim().split(/\r?\n/u).slice(1);
const expectedLines = rows.map((line) => {
  const [, loan, item, description, member, issued] = line.split(',');
  const [year, month, day] = issued.split('-');
  return `${loan} ${item} ${description} ${member} ${day}/${month}/${year}`;
});
const pdfLoad = pdfjs.getDocument({
  data: new Uint8Array(await read(`${directory}/report/cedar-street-loans-2026-04-18.pdf`)),
  isEvalSupported: false,
  enableXfa: false,
  useSystemFonts: true,
});
const pdf = await pdfLoad.promise;
try {
  assert.equal(pdf.numPages, 1);
  const page = await pdf.getPage(1);
  const content = await page.getTextContent();
  const lines = new Map();
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const [, , , , x, y] = item.transform;
    const line = lines.get(y) ?? [];
    line.push({ x, text: item.str.trim() });
    lines.set(y, line);
  }
  const text = [...lines.entries()].sort(([a], [b]) => b - a).map(([, line]) =>
    line.sort((a, b) => a.x - b.x).map((item) => item.text).join(' '));
  assert.deepEqual(text.filter((line) => line.startsWith('L-')), expectedLines);
  assert(text.includes('Loans outstanding · Branch MAIN · as at 18/04/2026'));
  assert(text.includes('Loans outstanding: 18'));
  assert.equal(await pdf.getJSActions(), null);
  console.log(`PDF.js ${pdfjs.version}: 18 exact report lines, scope, total and no document JavaScript.`);
} finally {
  await pdfLoad.destroy();
}

const { DBFLoader } = dependencies('@loaders.gl/shapefile');
const cases = [];
const digest = (data) => createHash('sha256').update(data).digest('hex');
for (const profile of ['profile-a', 'profile-b']) {
  for (const source of [
    [`${directory}/${profile}/LOANS.DBF`, 'golden', 24],
    [`fixtures/negative/N1/${profile}/LOANS.DBF`, 'N1 truncated', 19],
    [`fixtures/negative/N2b/${profile}/LOANS.DBF`, 'N2b extra rows', 24],
    [`fixtures/negative/N3/${profile}/LOANS.DBF`, 'N3 missing memo', 24],
    [`fixtures/negative/N8b/${profile}/LOANS.DBF`, 'N8b unsupported version', 0],
  ]) {
    const [path, name, expectedPhysicalRows] = source;
    const buffer = await read(path);
    const kind = profile === 'profile-a' ? 'dbt' : 'fpt';
    const memoFile = path.replace(/DBF$/u, kind.toUpperCase());
    const companion = existsSync(new URL(memoFile, root)) ? await read(memoFile) : undefined;
    const actual = adaptDbf({
      bytes: buffer, role: 'loans', sourceSha256: digest(buffer),
      memo: companion && { bytes: companion, sourceSha256: digest(companion), kind },
    });
    assert.equal(actual.coverage.observedRows, expectedPhysicalRows, path);
    const adapter = {
      rows: actual.rows.length, pairing: actual.memo?.pairing,
      hasDeletedRow: actual.rows.some((row) => row.deleted),
      hasMemoLocator: actual.rows.some((row) => row.fields.some((field) => field.memo?.locator)),
      diagnosticCodes: [...new Set(actual.diagnostics.map((issue) => issue.code))],
    };
    try {
      const result = DBFLoader.parseSync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
      const first = result[0] ?? {};
      cases.push({
        profile, name, expectedPhysicalRows, adapter, returnedRows: result.length,
        hasDeletedRow: result.some((row) => row.LOANNO === 'L-1021'),
        fields: Object.keys(first).join(','),
        memo: result.find((row) => row.LOANNO === 'L-1007')?.NOTES ?? null,
        exposesLocator: Object.hasOwn(first, 'sourceOffset') || Object.hasOwn(first, 'byteRange'),
      });
    } catch (error) {
      cases.push({ profile, name, expectedPhysicalRows, adapter, error: error.message });
    }
  }
}
console.log(JSON.stringify(cases, null, 2));

