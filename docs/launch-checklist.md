# Last Copy launch responsibilities

The submission and demo are drafted locally. The owner's approval gates below apply when launch resumes. The official submission window closes December 4, 2026 at 2:00 p.m. Pacific, or 5:00 p.m. Eastern and December 5 at 03:00 PKT. [Official rules](https://kiroween.devpost.com/rules)

## On the owner

1. Confirm the submitting Devpost account, the Resurrection category, and the approved project description. If entering as a team, confirm the authorized representative.
2. Review the Kiro write-up for the replay receipt and evidence checker and retain their root `.kiro` artifacts in the approved source. [Kiro evidence](proof/kiro.md) · [Project requirements](https://kiroween.devpost.com/rules)
3. Pick the static host and the public GitHub owner and repository name. Sign in through the providers when needed. Explicitly authorize deployment and repository publication separately, including any commits and pushes you want made.
4. Review the local 2:25 walkthrough of frozen build `8b7b4305` with synthetic narration and English captions. Upload the English-captioned video to a public YouTube link, or separately authorize that upload using your channel. Then approve the final app, repository and video links and the Devpost filing. Confirm who will keep the judge-facing host available through the judging period.

Independent viewer timing is deferred. [Viewer protocol](proof/viewer-test.md)

## Project work after authorization

- Run `node tools/proof/check-current-proof.mjs` to check that the evidence links and screen-reader claims match the build. Check the exact build and disclosures. Publish the approved MIT-licensed source, tracked .kiro evidence and run instructions to the chosen public repository.
- Deploy the static build at an HTTPS root URL. In a clean browser profile, open the judge link with `?demo=reviewed` and confirm 18 matched, L-1020 held and the current Proof fingerprint. Then run the fresh Cedar Street import, review, release replay and post-load network check. Check the live URL and all submission links without an owner session.
- Re-verify the official rules on submission day. Confirm the English write-up and video, including the actual Kiro evidence, and assemble the final Resurrection entry. Keep the demo available to judges through January 29, 2027. [Submission and testing requirements](https://kiroween.devpost.com/rules)

## Local starting points

[Submission draft](submission.md) · [Current build evidence](proof/gates/lc-07-dec5-pdf-sample.md) · [Baseline results](proof/results.md)
