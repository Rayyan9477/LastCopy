import { IntakeHost } from '../../src/worker/host.ts';

const output = document.querySelector('#results');
const host = new IntakeHost();
const fixtureRoot = '/fixtures/golden/cedar-street';
const results = [];

async function fileFromUrl(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Missing fixture: ${url}`);
  return new File([await response.arrayBuffer()], url.split('/').at(-1));
}

try {
  for (const [profile, kind, expected, expectedHash] of [
    ['profile-a', 'dbt', 'A-dbase3', 'a8274c5449049e5bc452d3c87192aa17ad7be7df8cc54c48cebf11d91b270dbb'],
    ['profile-b', 'fpt', 'B-vfp', '73a36bde0b07aa6fbcd2e374196b080eae49fa7d86449ff2133849231b8b46f1'],
  ]) {
    const [table, companion] = await Promise.all([
      fileFromUrl(`${fixtureRoot}/${profile}/LOANS.DBF`),
      fileFromUrl(`${fixtureRoot}/${profile}/LOANS.${kind.toUpperCase()}`),
    ]);
    const input = { basisDigest: profile, role: 'loans', table, companions: [{ kind, file: companion }] };
    const slowSource = new File([table, new Uint8Array(2 * 1024 * 1024)], table.name);
    let cancelledAfterBytes = 0;
    try {
      await host.read({ ...input, table: slowSource }, (progress) => {
        if (progress.source === 'loans' && progress.bytesRead < progress.totalBytes) {
          cancelledAfterBytes = progress.bytesRead;
          host.cancel();
        }
      });
      throw new Error('Cancelled worker published a result.');
    } catch (error) {
      if (error.name !== 'AbortError' || cancelledAfterBytes <= 0) throw error;
    }
    const parsed = await host.read(input);
    const source = parsed.adapter;
    if (source.profileId !== expected || source.rows.length !== 24 || source.rows[20].deleted !== true) {
      throw new Error(`Unexpected profile or row coverage for ${profile}`);
    }
    if (source.memo?.pairing !== 'structurally-consistent' || source.sourceBytes.length !== table.size
        || source.memo.bytes.length !== companion.size || source.sourceSha256 !== expectedHash) {
      throw new Error(`Unexpected transferred evidence for ${profile}`);
    }
    results.push({ profile, rows: source.rows.length, sourceHash: source.sourceSha256, cancelledAfterBytes });
  }
  output.textContent = `PASS\n${JSON.stringify(results, null, 2)}`;
} catch (error) {
  output.textContent = `FAIL: ${error.stack ?? error.message}`;
}
