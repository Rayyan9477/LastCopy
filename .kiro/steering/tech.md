# Tech

TypeScript, React 19 and Vite 8, with a dedicated Web Worker for file reading. Tests use Vitest 5 and fast-check 4; browser checks use Playwright. Other runtime dependencies: `fflate` (zip) and `pdfjs-dist`. Fixture tooling is Python under `tools/fixtures/`.

## Commands

| Purpose | Command |
|---|---|
| Unit tests | `node node_modules/vitest/vitest.mjs run <files>` or `npm test` |
| Typecheck | `npm run typecheck` |
| Answer-key inventory | `python tools/fixtures/check_answer_key.py` |
| Fixture verify | `npm run fixtures:verify` |
| Browser suites | `npm run test:release`, `npm run test:polish` (overwrite `test-results/` evidence; run only when the task says so) |

## Exact-byte proof

- Release outputs are compared as bytes, never as parsed objects or "looks equal" text. Use the shared release generator for both export and replay, so there is one code path that writes each output.
- Digests are SHA-256 over canonical JSON (`src/domain/digests.ts`). `releaseId` is the hash of the exact `manifest.json` bytes.
- `vite.config.ts` hashes `src/`, `fixtures/golden/cedar-street/`, `index.html` and the config and package files into the build fingerprint. Any change there invalidates `docs/proof/measured.json` and the reviewed demo until Codex re-measures. Never edit measured proof files or claim a re-measurement from Kiro.
- Existing releases and replay receipts (`lastcopy.replay-receipt/1`) must keep their current match semantics. Do not change a schema string, key order or digest input unless a task says so.

## Read before editing

Before changing a file, read the function being changed and its callers or tests, and look at `git status` output you were given or the files themselves for work already in progress. Do not overwrite a file you have not read. A read that only confirms the file exists does not count.

## Scope limits

- No shell use in authoring-only tasks; no commits, push, deploy, publication or account actions without the user's go-ahead in the current session.
- Security tests use synthetic in-memory values and validity checks. Do not add crafted exploit files, loaders or payload recipes.
- No global Kiro settings changes and no auto-fixing hooks.
