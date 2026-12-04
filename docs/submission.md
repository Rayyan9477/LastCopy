# Last Copy Devpost draft

**Category** Resurrection

## What it does

The retired Cedar Street lending system left behind DBF files, memo files and a printed loans report. Last Copy brings those records back into use. It helps a tool-library custodian decide which loans can migrate, trace each decision to its source, and keep open work visible to the next custodian. It runs in the browser with dBASE III and Visual FoxPro archives.

In the fictional Cedar Street case, reviewing an alias and a duplicate moves the accepted count from 16 to 18. All 18 printed lines match. Loan L-1020 stays held because its catalogue record was deleted and the tool location remains unknown. The reviewer leaves a shelf check for T-099. A second custodian can replay the release with the exact originals and download a receipt that ties the remaining shelf check to the release ID and the source hashes.

The Proof page shows a separate test where a valid loan is omitted and a deleted row takes its place. The total stays at 18. Checking the rows catches both changes. The measured build records 273 passing tests. On Windows Chromium and WSL Firefox, both memo profiles produced matching receipt bytes and zero network requests after load in the recorded replay journeys.

NVDA 2026.3.1 with Google Chrome passed all 14 speech checkpoints on build `8b7b4305`. It read the shelf-check table and downloaded the verified receipt using native Enter, with L-1020 held for shelf check T-099. [Accessibility record](proof/accessibility.md)

In a synthetic builder comparison, Excel 16.0's direct DBF import showed 23 of 24 physical loan rows. Last Copy accounted for all 24, including the deletion-flagged row. Both review paths identified the held orphan. [Builder baseline](proof/results.md)

## Judge walkthrough

[Open the hosted Cedar Street walkthrough](https://last-copy-8b7b4305.vercel.app/?demo=reviewed). No sign-in is required.

1. Open the app with `?demo=reviewed` or select **Open reviewed Cedar Street**. The saved synthetic case reopens against the bundled originals.
2. Select **Inspect L-1020**. The register matches 18 printed lines, and the held loan calls for a shelf check for T-099. Open the verification sheet to see what the operator takes to the shelf.
3. Choose **Start a fresh Cedar Street review** to work through the alias and duplicate decisions and see accepted loans move from 16 to 18.
4. Open **Verify release**, choose **Load Cedar Street release**, then **Use Cedar Street originals**. Download the receipt after **Replay matched**. Open **Proof** for the cross-browser receipt hash and the V2-O4 physical-row example.

[Current build evidence](proof/gates/lc-07-dec5-pdf-sample.md)

## How we used Kiro

Kiro CLI's requirements-first workflow wrote the replay-receipt spec before implementation. Kiro then added the JSON builder, connected it to verified replay and implemented the download and input invalidation in the Verify screen. Kiro wrote Cedar Street tests for both memo formats, including repeatability, altered source files and separate physical rows with the same loan ID. Codex tested the browser downloads independently and AGY CLI reviewed the code and demo path. [Kiro evidence](proof/kiro.md)

Kiro also specified and wrote the initial offline evidence checker. It checks a locally packaged synthetic evidence folder offline. Judges can reproduce the receipt in the app through **Verify release**. Codex tightened those checks and verified that altered artifacts fail, including a swapped hold with updated hashes. AGY CLI reviewed the checker. [Judge kit spec](../.kiro/specs/judge-evidence/tasks.md)

In the release-hardening round, Kiro CLI wrote the requirements first, then fast-check regressions, then the implementation. One property showed an eligible physical row disappearing when it shared a loan ID with a matching row. The fix keeps a separate result per physical row. A second property showed that replay needed to compare the printable output bytes before issuing a receipt. Kiro reused the release generator for that check. The workspace steering kept the approved fixture answer key and exact-byte proof rules visible in the session. The December 3 Kiro CLI session recorded both startup hooks and matched their outputs to the fixture check and focused test results. [Observed Kiro startup](proof/kiro-hooks/2026-12-03-session-start.json) · [Hardening spec](../.kiro/specs/release-hardening/tasks.md) · [Kiro evidence](proof/kiro.md)

## Tool and dependency disclosure

Codex, Antigravity (AGY), Claude Code (planning and reviews), and Copilot SDK (repository hygiene, Nov 29) assisted alongside Kiro CLI. TypeScript, React, Vite, PDF.js, fflate, the self-hosted font packages and the test tooling are pre-existing dependencies. Cedar Street and its variants are original synthetic fixture inputs.

## Submission prerequisites

- Include the Kiro usage write-up and the root `.kiro` specs, steering and hooks with the approved source.
- Publish the licensed public GitHub source and the hosted demo after authorization. Check the hostile or unsupported inputs and the full Cedar Street journey against the clean deployed origin. Keep the hosted demo usable through the end of judging.
- Review the local 2:25 walkthrough of frozen build `8b7b4305` with English captions and synthetic narration. Upload the approved walkthrough to a public YouTube URL after authorization.
- Add the verified app, repository and video URLs to the Devpost form. Re-read the rules on submission day. The submission deadline is December 4, 2026, at 2:00 p.m. Pacific (December 5, 03:00 PKT). [Official rules](https://kiroween.devpost.com/rules)

See the [launch checklist](launch-checklist.md) for ownership, access and approval steps. Independent viewer timing remains deferred.
