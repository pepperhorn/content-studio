# Plan 0002 — Secure capture and archive

- **Status:** approved
- **Spec:** [Secure capture and archive](../specs/0002-capture-and-archive.md)
- **Base:** main @ 42cf69b
- **Verification (whole item):** `npm ci --ignore-scripts --no-audit --no-fund && npm run verify:phase1`

## Approach

Build one Node application service and one SQLite-backed worker. Use the repository layout in the [delivery plan](../IMPLEMENTATION.md), the proven Node, Astro and SQLite pins, and a single data directory outside the repository. Tests and the preview use fresh isolated directories. Build the phase in three sequential tasks. Each leaves an independently testable application and adds to the same Phase 1 CI job.

## Verification risks

- Reuse the pinned SQLite prebuilt package where supported. Verify a clean install on Linux x64 in T1 before relying on it in the browser path.
- The native Android share sheet requires device evidence. In T2 prove the browser share handler's positive and denial paths locally. Record the physical-device exercise separately.
- Bind profile, actor, workspace and capture at the UI/service boundary. T2 owns the interrupted upload and actor-switch checks based on T1's authorization and upload protocol.
- T3 owns the full capture-to-restore check against the previous tasks. CI uses fixture data and local stand-ins. The browser test must run with network requests limited to the test origin once setup is complete.

## Tasks

### T1 — Authenticated online capture and inbox

- **Depends on:** —
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** root workspace manifests and verification scripts, `.github/workflows/phase-one.yml`, `apps/web/**`, `packages/core/**`, `packages/db/**`, `packages/contracts/**`, `packages/cli/**`, `packages/mcp/**`, `tests/phase-one/**`, `docs/phase-1/preview.md`, and task handoffs.
- **Acceptance:** Implement AC1 and AC2 authorization, classification and operator bootstrap. Owners administer membership, grants and class policy through the local operator commands. Disabling a class prevents new intake, replay and remote writes for it, including queued writes. Existing data remains local and recoverable under the workspace's current access policy. Provide online paste and selected-file capture with the AC4 bounds and AC5 receipt contract. Implement AC6 inbox triage, promotion, provenance and read-only board. Put the common commands behind one service. Expose the export API contract here only if it has a useful implemented behavior; T3 owns actual export execution and parity. Add schema and migration tests, two persistently isolated workspaces and audit redaction tests.
- **Verify:** Fresh install and `npm run verify:phase1` on Linux x64. Start the built loopback app and exercise the normal online capture and promote path for two separate fixture identities. Confirm foreign record, blob and search access reveals no foreign metadata. Reusing an identical receipt is harmless; changing the input with the same receipt key conflicts. Verify expired and revoked service grants. The job named `Phase 1 build and test` runs the new verification in GitHub Actions on the draft PR. Existing Phase 0 CI stays green.

### T2 — PWA share, recording and resumable offline capture

- **Depends on:** T1
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** the T1 web app and narrowly scoped extensions to core, database and contract code for resumable uploads, browser test files and dependencies, `docs/phase-1/preview.md`, and task handoffs.
- **Acceptance:** Complete AC3, AC4 and AC5 for recording with working-copy trim, share review, offline staging and resumed uploads. Keep staged payloads scoped to the original actor and workspace. Persistent offline staging is synthetic only. Acknowledge and clear local data using the committed receipt. A failed server finalize leaves the browser original available for retry.
- **Verify:** The Phase 1 command also runs browser tests that exercise share text, a URL in text and a supported file reaching review. Prove client reload and server restart mid-upload followed by repeat submission, one original and one inbox item. Check sign-out, actor switch, changed metadata and policy denial on synthetic fixtures. Include a separate Android installation and sharing checklist with observed and untested results clearly distinguished.

### T3 — Recoverable archive, worker and demo readiness

- **Depends on:** T2
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `apps/worker/**`, `packages/adapters/**`, archive and worker integration in the shared service, schema, REST, CLI and MCP, new Phase 1 archive tests and verification hooks, `docs/phase-1/preview.md`, `docs/phase-1/recovery.md`, and task handoffs.
- **Acceptance:** Implement AC7–AC9 for fenced snapshot jobs, immutable workspace packs, offline verification, encrypted private packs and backups, isolated restore and the disabled-by-default B2 contract. Complete export authorization parity and the complete AC10 rehearsal. Public CI and fixture preview have no live B2, production login or publication access.
- **Verify:** Run the whole-item verify command with positive workflow evidence and fixture tests for lease takeover and rejected stale completion, invalid packs, interrupted export and restore isolation. Record each exported record’s classification and compare it along with hashes, record totals, promotion provenance and search before and after a clean restore. Encrypt the original-object portion of a private backup along with the SQLite portion and any private snapshot pack. Confirm the fixture ran with no provider sends. Document how to use the isolated development preview for the separate operator-approved private intake test.

## Merge order

T1, then T2, then T3. Require the observed Phase 1 CI job and the agreed local command on the first application merge and retain the Phase 0 gate. Branch approval remains per the repository's merge policy.

## Follow-up outside Phase 1

The private operations repo holds the actual pilot intake references and rights checks. Test rendering, proof a storefront destination and prepare publication only in separately approved work.
