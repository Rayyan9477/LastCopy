# Last Copy

Last Copy helps a volunteer custodian recover a retired tool library’s DBF archive, decide which loans can transfer, and keep unresolved loans visible for follow-up.

![Cedar Street reconciliation screen showing 18 matches and one held loan](docs/proof/gates/lc-07-operator-reviewed.png)

In Cedar Street, all **18 printed loans match**. **L-1020** still needs a shelf check for **T-099**, whose catalogue record is marked deleted. The case and report are synthetic. Last Copy supports dBASE III with DBT memos and Visual FoxPro with FPT memos.

## Try the Cedar Street review

[Open the reviewed Cedar Street case](https://last-copy-8b7b4305.vercel.app/?demo=reviewed). It requires no account.

To run a local copy, use Node 24 and npm from the repository root:

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1
```

1. Open the preview URL with `?demo=reviewed`. Choose **Inspect L-1020** and **Print verification sheet**.
2. Open **Verify release**, choose **Load Cedar Street release**, then **Use Cedar Street originals**. After **Replay matched**, choose **Download replay receipt**.
3. Open **Proof** and find **V2-O4**. A deleted row takes the place of a valid loan while the reported total stays at 18. Comparing physical rows exposes the difference.

Use **Start a fresh Cedar Street review** in the reviewed example to work through the decisions that move the accepted count from 16 to 18.

## How we used Kiro

Kiro CLI wrote specs for six implementation rounds (`replay-receipt`, `judge-evidence`, `release-hardening`, `legacy-intake`, `archive-boundary-followup`, and `review-round-3`), implemented the receipt and evidence checker, authored steering and startup hooks, and wrote fast-check properties for `release-hardening` and `archive-boundary-followup`. Kiro also wrote a follow-up spec for the deferred round-four fixes. The earlier archive work used Codex and Antigravity (AGY) while Kiro was deferred. The tool record links each contribution to actual runs. [Kiro evidence](docs/proof/kiro.md) · [Specs](.kiro/specs) · [Build log](docs/proof/build-log.md)

## Reproduce the work

Last Copy runs as a static site. A worker parses archive files in the browser. The reconciliation layer compares accepted physical rows with the report, and the verifier replays the review against the original file hashes. [Architecture](ARCHITECTURE.md) · [Data contracts](DATA-FLOW.md)

```sh
npm run typecheck
npm test
```

To verify the frozen fixture corpus, install `tools/fixtures/requirements.txt` in a Python virtual environment and run `python tools/fixtures/run.py verify`. Run `python tools/fixtures/run.py reproduce` to regenerate and compare isolated fixture copies. [Fixture contract](FIXTURES.md)

[Browser and replay evidence](docs/proof/gates/lc-07-dec5-pdf-sample.md) · [Accessibility evidence](docs/proof/accessibility.md) · [Synthetic builder baseline](docs/proof/results.md)

## Project contracts and license

[Product requirements](PRODUCT.md) · [Workflows](WORKFLOWS.md) · [Design](DESIGN.md) · [Historical implementation plan](IMPLEMENTATION-PLAN.md) · [Handoff](HANDOFF.md) · [Consultation record](CONSULTATION.md)

The app and original synthetic fixtures are MIT-licensed. Third-party libraries and tooling retain their own licenses. [License](LICENSE) · [Dependencies](docs/proof/dependencies.md)
