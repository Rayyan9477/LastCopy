import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const check = process.argv[2];
const commands = {
  inventory: ['python', 'tools/fixtures/check_answer_key.py'],
  'domain-tests': [process.execPath, 'node_modules/vitest/vitest.mjs', 'run',
    'tests/domain/release.test.ts', 'tests/domain/reconcile.test.ts', 'tests/domain/report-setup.test.ts',
    'tests/domain/review-followup.test.ts'],
};
if (!Object.hasOwn(commands, check)) throw new Error('Choose inventory or domain-tests.');
const [command, ...args] = commands[check];
const result = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
const output = new URL('../../test-results/kiro-hooks/', import.meta.url);
mkdirSync(output, { recursive: true });
const observedAt = new Date().toISOString();
const eventId = randomUUID();
const file = check + '-' + observedAt.replace(/[^\dTZ]/gu, '') + '-' + eventId + '.json';
const parent = process.platform === 'win32'
  ? /^"([^"]+)"/mu.exec(spawnSync('tasklist.exe', ['/FI', 'PID eq ' + process.ppid, '/FO', 'CSV', '/NH'],
    { encoding: 'utf8', windowsHide: true, timeout: 5000 }).stdout ?? '')?.[1]
  : spawnSync('ps', ['-p', String(process.ppid), '-o', 'comm='], { encoding: 'utf8', timeout: 5000 }).stdout?.trim();
const knownMarkers = ['KIRO_AGENT_NAME', 'KIRO_CLI_VERSION', 'KIRO_SESSION_ID', 'KIRO_WORKSPACE_DIR'];
writeFileSync(new URL(file, output), JSON.stringify({
  eventId, check, observedAt, parentProcess: parent ? basename(parent) : null,
  kiroMarkerNames: knownMarkers.filter((name) => Object.hasOwn(process.env, name)),
  exitCode: result.status ?? 1, stdout: result.stdout, stderr: result.stderr ?? result.error?.message,
}, null, 2) + '\n', { flag: 'wx' });
console.log('[last-copy hook] ' + check + ' event=' + eventId + ' exit=' + (result.status ?? 1));
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
