import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));
function contents(directory: string): string[] {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = directory + '/' + entry.name;
    return entry.isDirectory() ? contents(path) : [path];
  });
}
const build = createHash('sha256');
for (const path of [...contents('src'), ...contents('fixtures/golden/cedar-street'), 'index.html',
  'vite.config.ts', 'tsconfig.json', 'package.json', 'package-lock.json'].sort()) {
  const bytes = readFileSync(join(root, path));
  build.update(path + '\0' + bytes.length + '\0').update(bytes);
}
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };

const fingerprint = build.digest('hex');
const proofPath = join(root, 'docs/proof/measured.json');
const proof = existsSync(proofPath) ? JSON.parse(readFileSync(proofPath, 'utf8')) : null;
const reviewedPath = join(root, 'docs/proof/reviewed-case.json');
const reviewedText = existsSync(reviewedPath) ? readFileSync(reviewedPath, 'utf8') : null;
const reviewed = reviewedText === null ? null : JSON.parse(reviewedText);
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '**/test-results/**'] },
  define: {
    __LASTCOPY_VERSION__: JSON.stringify(pkg.version),
    __LASTCOPY_BUILD__: JSON.stringify(fingerprint),
    __LASTCOPY_PROOF__: JSON.stringify(proof?.build === fingerprint ? proof : null),
    __LASTCOPY_REVIEWED_CASE__: JSON.stringify(reviewed?.basis?.app?.build === fingerprint ? reviewedText : null),
  },
});

