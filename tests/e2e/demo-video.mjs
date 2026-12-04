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
  viewport: { width: 1920, height: 1080 }, acceptDownloads: true,
  recordVideo: { dir: fileURLToPath(temporary), size: { width: 1920, height: 1080 } },
});
const captions = ['WEBVTT', ''];
const started = performance.now();
const stamp = (value) => {
  const ms = Math.round(value);
  return [Math.trunc(ms / 3600000), Math.trunc(ms / 60000) % 60, Math.trunc(ms / 1000) % 60]
    .map((part) => String(part).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0');
};
async function show(page, text, duration = 5200, atTop = false) {
  await page.evaluate(({ message, atTop }) => {
    const caption = document.createElement('div');
    caption.id = 'recording-caption';
    caption.setAttribute('popover', 'manual');
    caption.textContent = message;
    Object.assign(caption.style, {
      position: 'fixed', top: atTop ? '22px' : 'auto', left: '12%', right: '12%', bottom: atTop ? 'auto' : '22px',
      width: 'auto', margin: '0', border: '0',
      background: '#172e27', color: '#fff', fontSize: '23px', fontWeight: '600',
      lineHeight: '1.3', padding: '12px 20px', textAlign: 'center', pointerEvents: 'none',
    });
    document.body.append(caption);
    caption.showPopover();
  }, { message: text, atTop });
  const early = performance.now() - started;
  await pause(duration);
  captions.push(stamp(early) + ' --> ' + stamp(performance.now() - started), text, '');
  await page.locator('#recording-caption').evaluate((caption) => caption.remove());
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
  await click('Open reviewed Cedar Street');
  await assertGolden(page);
  await top();
  await show(page, 'A volunteer custodian has a retired lending archive and one printed report. Which loans can move into the new register?', 8500);
  await show(page, 'Cedar Street can migrate 18 matched loans. The held loan still needs a shelf check for T-099.', 7300);
  await click('Start a fresh Cedar Street review');
  await click('Review field mapping');
  await show(page, 'The workbench reads the DBF tables and companion memos locally. Mapped values retain byte offsets.');
  await click('Confirm mappings');
  await click('Confirm case scope and dates');
  await click('Confirm printed scope');
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await click('Confirm all 19 pending lines');
  await show(page, 'The printed report independently supplies 18 loan lines and a control total.');
  await click('Prepare comparison');
  await summary.getByText(/16 accepted · 3 historical/u).waitFor();
  await top();
  await show(page, 'Before review, 16 loans are accepted and two printed rows are waiting for decisions.');
  await issue('L-1017').click();
  await review.getByText('Source bytes and locator', { exact: true }).first().click();
  await review.scrollIntoViewIfNeeded();
  await show(page, 'Inspect L-1017 at its original bytes. The printed line and live catalogue identify the T-007 alias.');
  await decide(page, 'L-1017', [['Loan R17', 'accept-open']], 'The printed item and catalogue identify T-007.');
  await top();
  await show(page, 'The alias decision raises the accepted count to 17.');
  await decide(page, 'L-1018', [['Loan R18', 'accept-open'], ['Loan R19', 'exclude']], 'The printed item and date identify R18.');
  await decide(page, 'L-1021', [['Loan R21', 'exclude']], 'The deletion marker and the separate L-1005 entry support exclusion.');
  await page.getByText('Exclusion policy', { exact: true }).click();
  await page.getByLabel('Policy rationale').fill('Exclude unreferenced deleted catalogue items.');
  await click('Preview exclusion policy');
  await click('Commit decision');
  await page.getByText('Decision committed.', { exact: true }).waitFor();
  await decide(page, 'L-1020', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await decide(page, 'T-099', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await assertGolden(page);
  await top();
  await show(page, 'All 18 printed loans match. The report omits L-1020 and its tool record is marked deleted. The next action is a shelf check for T-099.', 9300);
  await click('Print verification sheet');
  await page.getByRole('dialog', { name: 'Shelf-check verification sheet' }).waitFor();
  await show(page, 'The verification sheet lists the unresolved loan, its tool and a reproducible sample.', 6600);
  await page.keyboard.press('Escape');
  const generated = await release(page);
  await main.getByRole('region', { name: 'Save and release' }).scrollIntoViewIfNeeded();
  await show(page, 'The release bundles typed records, exceptions, print sheets and a hash manifest.', 6500);
  await verifyReplay(page, generated, 1);
  await page.getByRole('region', { name: 'Replay result' }).evaluate((result) => result.scrollIntoView({ block: 'center' }));
  await show(page, 'Replay matches the original files and the business digest. The downloaded JSON receipt records L-1020 and its shelf check.', 7600, true);
  await click('Proof');
  await page.getByRole('heading', { name: 'Release replay and network activity' }).waitFor();
  await top();
  await show(page, 'The Proof page ties the fixture checks and measured browser runs to this build.', 5500);
  await page.getByRole('row', { name: /V2-O4/u }).scrollIntoViewIfNeeded();
  await show(page, 'In a separate test, the total is still 18. Comparing rows catches one omitted loan and one extra deleted loan.', 7800);
  await show(page, 'Kiro CLI wrote the replay receipt spec and implementation. The project includes that spec and the regression evidence.', 7800, true);
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
  const elapsed = Math.round((performance.now() - started) / 1000);
  assert.ok(elapsed < 170, 'Recording exceeded the target duration.');
  await context.close();
  await video.saveAs(fileURLToPath(new URL('last-copy-local.webm', output)));
  await writeFile(new URL('last-copy-local.vtt', output), captions.join('\n'));
  console.log('Recorded production build ' + generated.manifest.app.build + ' in ' + elapsed + ' seconds of wall time.');
} finally { await browser.close(); }
