# Product

Last Copy is a browser-local workbench for a retired tool library. It reads the DBF archive (dBASE III + DBT, Visual FoxPro + FPT), reconciles it with the legacy printed loans report, and exports a reviewed loan register with explicit holds. The user is a volunteer custodian who needs an opening balance for a replacement system.

Authoritative contracts: `DATA-FLOW.md` (entities, codes, labels, export), `ARCHITECTURE.md` (format profiles), `FIXTURES.md` (expected answers), `DESIGN.md` (copy and visual rules), `AGENTS.md` (working rules).

## Review and hold invariants

- A deletion flag is evidence about the file. A recorded return is evidence about the loan. Deleted rows stay held until an explicit decision or a recorded policy.
- Blank, null, malformed and unknown stay distinct value states. A value counts as empty only under a convention the confirmed mapping states.
- A matching total never raises a release label. Labels come only from the derivation table in `DATA-FLOW.md`. "18 = 18, 1 held" is the reference case.
- Every accepted physical row is compared on its own, even when two rows share a loan ID.
- Control date, cutover date and report scope are visible before any comparison.
- Every derived value traces to a source locator. Originals stay read-only.
- User files stay in the browser. A privacy, recovery or reconciliation claim cites a measured test.
- Fixtures are original and synthetic.

## Honesty

Do not claim a hook, test, measurement or Kiro feature was used unless it was observed in a real session and logged in `docs/proof/`.
