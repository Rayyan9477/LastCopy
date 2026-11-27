# Cedar Street answer key

Status: draft. Initials and date: pending. The sign-off covers the complete answer key, including variant expectations and the adapter expectations added in LC-01 C.

The planned row contents come from FIXTURES.md. LC-01 fills in fictional labels and categories where the plan gives only item identifiers. The independent report ledger names each printed occurrence. No application parser output was used.

CSV ordinals are one-based physical row positions. An empty return date is an empty source payload; its intended field state is explicitly recorded for each profile. The reported item for R17 is T-007 while its stored item is T7. R18 and R19 intentionally share L-1018.

Decision entries use fixture IDs and ordinal citations. They are inputs to later test setup, which resolves the citations against immutable inputs and supplies runtime digests. Ordinal R numbers apply to the loans table only. Variant files describe changes against this ledger unless they supply a replacement ledger.

The answer-key checksum is created after adapter expectations are complete, before sign-off and parser work. The approved checksum and the build log record that boundary while Git is deferred.
