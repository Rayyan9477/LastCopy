import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot, decide, assertGolden, release, verifyReplay } from './release.mjs';

const output = new URL('../../docs/demo/', import.meta.url);
const temporary = new URL('../../test-results/lc-07/video/', import.meta.url);
await mkdir(temporary, { recursive: true });
const browser = await chromium.launch({ slowMo: 180 });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1060 }, acceptDownloads: true,
  recordVideo: { dir: fileURLToPath(temporary), size: { width: 1440, height: 1060 } },
});
const captions = ['WEBVTT', ''];
const started = performance.now();
const stamp = (value) => {
  const ms = Math.round(value);
  return [Math.trunc(ms / 3600000), Math.trunc(ms / 60000) % 60, Math.trunc(ms / 1000) % 60]
    .map((part) => String(part).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0');
};
async function show(text, duration = 5200) {
  const early = performance.now() - started;
  await pause(duration);
  captions.push(stamp(early) + ' --> ' + stamp(performance.now() - started), text, '');
}

try {
  const { page, errors, network } = await boot(context);
  const video = page.video();
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const issue = (name) => page.getByRole('complementary', { name: 'Review issues' }).getByRole('button', { name: new RegExp(name) });
  const main = page.locator('main:visible');
  const summary = page.getByRole('region', { name: 'Reconciliation summary' });
  const review = page.getByRole('region', { name: 'Record inspection' });
  const top = () => page.evaluate(() => window.scrollTo(0, 0));
  await show('Last Copy recovers the lending archive of a fictional tool library.');
  await click('Open Cedar Street demo');
  await click('Review field mapping');
  await show('The workbench reads the DBF tables and companion memos locally. Mapped values retain byte offsets.');
  await click('Confirm mappings');
  await click('Confirm case scope and dates');
  await click('Confirm printed scope');
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await click('Confirm all 19 pending lines');
  await show('The printed report independently supplies 18 loan lines and a control total.');
  await click('Prepare comparison');
  await summary.getByText(/16 accepted · 3 historical/u).waitFor();
  await top();
  await show('Before review, 16 loans are accepted and two printed rows are waiting for decisions.');
  await issue('L-1017').click();
  await review.getByText('Source bytes and locator', { exact: true }).first().click();
  await review.scrollIntoViewIfNeeded();
  await show('Inspect L-1017 at its original bytes. The printed line and live catalogue identify the T-007 alias.');
  await decide(page, 'L-1017', [['Loan R17', 'accept-open']], 'The live catalogue and printed line identify T-007.');
  await top();
  await show('The alias decision raises the accepted count to 17.');
  await decide(page, 'L-1018', [['Loan R18', 'accept-open'], ['Loan R19', 'exclude']], 'The report item and date identify R18.');
  await decide(page, 'L-1021', [['Loan R21', 'exclude']], 'Source row is marked deleted and the printed L-1005 is a separate row.');
  await page.getByText('Exclusion policy', { exact: true }).click();
  await page.getByLabel('Policy rationale').fill('Exclude unreferenced deleted catalogue items.');
  await click('Preview exclusion policy');
  await click('Commit decision');
  await page.getByText('Decision committed.', { exact: true }).waitFor();
  await decide(page, 'L-1020', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await decide(page, 'T-099', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await assertGolden(page);
  await top();
  await show('All 18 printed loans match. L-1020 remains held. The operator’s next action is a shelf check for T-099.', 7800);
  await click('Print verification sheet');
  await page.getByRole('dialog', { name: 'Shelf-check verification sheet' }).waitFor();
  await show('The verification sheet lists the unresolved loan, its tool and a reproducible sample.', 6600);
  await page.keyboard.press('Escape');
  const generated = await release(page);
  await main.getByRole('region', { name: 'Save and release' }).scrollIntoViewIfNeeded();
  await show('The release bundles typed records, exceptions, print sheets and a hash manifest.', 6500);
  await verifyReplay(page, generated, 1);
  await show('The verifier recalculates the business digest from the originals. L-1020 remains held.', 7000);
  await click('Proof');
  await page.getByRole('heading', { name: 'Release replay and network activity' }).waitFor();
  await top();
  await show('The Proof page ties the fixture checks and measured browser runs to this build.', 6500);
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
  const elapsed = Math.round((performance.now() - started) / 1000);
  assert.ok(elapsed < 170, 'Recording exceeded the target duration.');
  await context.close();
  await video.saveAs(fileURLToPath(new URL('last-copy-local.webm', output)));
  await writeFile(new URL('last-copy-local.vtt', output), captions.join('\n'));
  console.log('Recorded production build ' + generated.manifest.app.build + ' in ' + elapsed + ' seconds of wall time.');
} finally { await browser.close(); }
