import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { boot, prepare, reviewGolden, release } from './release.mjs';

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const { page, network, errors } = await boot(context);
  const start = performance.now();
  await prepare(page);
  await reviewGolden(page);
  const bundle = await release(page);
  const seconds = (performance.now() - start) / 1000;
  const decode = new TextDecoder();
  const loans = decode.decode(bundle.files['loans.jsonl']).trim().split('\n').map((line) => JSON.parse(line));
  const output = { seconds, version: browser.version(), build: bundle.manifest.app.build, ledger: bundle.manifest.ledger.loans,
    held: loans.filter((row) => row.disposition === 'held').map((row) => row.loanId), dispositions: loans.map((row) => [row.key, row.disposition]),
    requests: network.length, errors };
  await writeFile(new URL('../../test-results/lc-07/workbench.json', import.meta.url), JSON.stringify(output, null, 2));
  console.log(JSON.stringify(output.ledger), output.held, seconds.toFixed(3) + ' s scripted elapsed.');
} finally { await browser.close(); }
