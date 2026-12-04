# Judge evidence verification: tasks

- [x] Read the LC-07 gate, measured.json, release e2e test and recorded receipt, reference manifest and case.
- [x] Write requirements, design and tasks.
- [x] Write `tools/proof/check-judge-evidence.mjs`.
- [x] Codex stages the offline bundle and runs positive and seven negative checks, including changed artifact bytes and changed row semantics with updated hashes.
- [x] Codex runs both clean static browser journeys and records the checks in the build log.
- [x] AGY reviews the design and the final checker.

The recorded release confirmed the actual basis and exception fields. The checker now validates the saved case fingerprint, compares the case journal to exported events, recomputes the exported business digest and ties the action to the exact held row. [Verification](../../../docs/proof/gates/lc-07-judge-kit.md)
