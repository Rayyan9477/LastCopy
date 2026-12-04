# Last Copy release checklist

The steps below apply when preparing a release or updating a deployment.

## On the owner

1. Confirm the static host and public repository for the release. Authorize deployment and repository publication separately, including any commits or pushes.
2. Review the Kiro record for the replay receipt and evidence checker and retain the root `.kiro` artifacts with the approved source. [Kiro evidence](proof/kiro.md)
3. Review the narrated walkthrough and English captions before sharing the recording. Confirm the app, repository, and recording links before sharing them.

Independent viewer timing is deferred. [Viewer protocol](proof/viewer-test.md)

## Project work after authorization

- Run `node tools/proof/check-current-proof.mjs` to check that the evidence links and screen-reader claims match the build. Check the exact build and disclosures. Publish the approved MIT-licensed source, tracked .kiro evidence and run instructions to the chosen public repository.
- Serve the static build at an HTTPS root URL. In a clean browser profile, open `?demo=reviewed` and confirm 18 matched, L-1020 held and the current Proof fingerprint. Run the fresh Cedar Street import, review, release replay and post-load network check. Check shared links without an owner session.

## Local starting points

[Project overview](submission.md) · [Current build evidence](proof/gates/lc-07-dec5-pdf-sample.md) · [Baseline results](proof/results.md)
