# Agent environment quirks

> **Fleet-class environment fixes** — problems that live in the *shared machine/environment*, not in
> any one agent's code or workflow, so **every** parallel agent on the same box/run will hit them.
> This is the durable home for "how to fix X" so an agent in run N+1 (or a peer mid-run) doesn't
> re-diagnose from scratch.
>
> **This is a stub.** It starts with the one quirk caught so far and grows by one entry each time an
> agent self-remediates an environmental fault. Pairs with the fleet-class self-remediation branch
> in the `threadmill` skill (`skills/threadmill/references/remediation.md` §1b — see the handoff
> `docs/handoffs/2026-06-09-fleet-class-fix-propagation.md`).

## How to use it
- **Read it at boot** (Phase 2.5 environment bootstrap) and apply anything relevant **before** you
  hit it.
- **When you fix a new environmental fault**, do both, in one motion: (1) broadcast it to live peers
  (`threads/<ts>-<id>-asks-broadcast-<topic>.md`, `kind: fleet-fix`, `status: working`, no
  `blocked_on`) so agents working *right now* apply it; (2) append an entry **here** so future runs
  inherit it.
- **Entry shape:** Symptom (the exact error a peer will see, verbatim) / Root cause (what it really
  is + the evidence that rules out the obvious-wrong cause) / Fix (copy-paste) / Verify / First seen.

---

## Quirks

### gh / git auth fails: "token invalid" / "Device not configured" / OSStatus -26276
- **Symptom:** `gh auth status` reports the token "invalid"; `git` push/fetch → "Device not
  configured"; `gh` may raise `tls: failed to verify certificate: x509: OSStatus -26276`.
- **Root cause — NOT a TLS / system trust-store failure.** A stale `GH_TOKEN` / `GITHUB_TOKEN`
  environment variable shadows the keyring credential (`gh` prefers env vars over the keyring).
  Evidence it isn't the cert store: a sibling agent's `gh` reaches the same `api.github.com` from the
  same machine with no cert error (`gh api rate_limit` → 200, thousands remaining). A device-flow
  re-login does **not** fix it — device-flow writes the keyring while the env var keeps overriding it.
- **Fix (idempotent — check first):**
  ```
  echo "GH_TOKEN=[$GH_TOKEN] GITHUB_TOKEN=[$GITHUB_TOKEN]"   # if either is non-empty:
  unset GH_TOKEN GITHUB_TOKEN
  ```
  If unset doesn't help: `curl -sS -I https://api.github.com | head -3` (connects cleanly ⇒ trust
  store fine, gh-only issue) and check `gh auth status` source — `(keyring)` good vs `(GH_TOKEN)` bad.
- **Verify:** `gh auth status` flips to `(keyring)` and `gh api rate_limit` returns 200.
- **First seen:** 2026-06-09, Hooper Brain ingestion-MVP run (m1 had a valid keyring token and merged
  fine; m2 hit this and mis-diagnosed it as TLS).
- **Also seen (m2 variant):** a sandboxed peasant whose keychain access was blocked fixed it via an
  inline token in the remote URL — see the m2 hub escalation for that workaround. Same family
  (credential source), different block (sandbox vs env-shadow).

<!-- Append new environmental quirks below, same shape. Keep entries short and verbatim where it
     matters (the exact error string is what lets a peer match the symptom fast). -->
