---
inclusion: fileMatch
fileMatchPattern: ["fixtures/**", "**/expected*.json"]
---

# Fixture and answer-key guard

You are touching the frozen answer key or a fixture input.

- Do not edit `fixtures/**/ledger/`, any `expected*.json`, or fixture binaries to make a test pass. Change implementation code instead.
- If the answer key appears wrong, write the file, byte offsets and reasoning in `docs/proof/open-issues.md` and stop for the user's sign-off.
- New tests build synthetic values in memory. They do not add files under `fixtures/`.
- The inventory check must still pass afterwards: `python tools/fixtures/check_answer_key.py`.
- Reference answers: Cedar Street before decisions 16/3/0/5 loans, after decisions 18/3/2/1; catalogue 30/1/1. `FIXTURES.md` owns the full set.
