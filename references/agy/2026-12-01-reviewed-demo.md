# AGY review of the reviewed Cedar Street entry

2026-12-01 · Conversation `301b58fe-3f27-44f8-ae60-654a5330e629` · SUCCESS. AGY received a synthetic brief and reviewed the shortcut design.

Codex used the review to check the build identity, real case reattachment and replay, keyboard focus, mobile layout, separate case IDs and preservation of the local draft. The shortcut check exposed a late bundled font request. The HTML now preloads that font on initial navigation.

## AGY response

1. **Integrity**
- **Fingerprint drift:** Verify the shortcut fails closed or warns clearly if the bundled case's build fingerprint mismatches the running build.
- **SHA-256 reattachment:** Test tampered or mismatched synthetic originals to ensure the worker rejects them rather than binding wrong sources to the manifest.
- **Outcome accuracy:** Assert 18 printed matches, L-1020 held, and shelf check T-099 derive from worker rehydration, not cached UI state.

2. **Privacy & Isolation**
- **Storage separation:** Confirm the shortcut never reads, overwrites, or leaks into user local drafts or fresh Cedar Street demos, with zero network requests.

3. **Accessibility**
- **Focus & announcements:** Verify shortcut activation sets predictable focus, announces loaded state via `aria-live`, and preserves keyboard navigation.

