# Plan 0002 — Secure capture and archive

- **Status:** approved
- **Spec:** [Secure capture and archive](../specs/0002-capture-and-archive.md)
- **Base:** main @ 5528d02. Each handoff records its actual dispatch commit.
- **Verification (whole item):** `npm ci --ignore-scripts --no-audit --no-fund && npm run verify:phase1`

## Approach

Build one Node application service and one SQLite-backed worker. Use the repository layout in the [delivery plan](../IMPLEMENTATION.md), the proven Node, Astro and SQLite pins, and a single data directory outside the repository. Tests use fresh isolated directories. The private development preview uses a persistent data directory outside the checkout after the operator approvals and restore drill in AC2. Item 0002 applies the approved loopback boundary as an exception to the general dev-server rule in AGENTS.md. Bind web and test listeners to 127.0.0.1 on the handoff or an ephemeral test port. Stop before configuring access beyond loopback. Build the phase in three sequential tasks. Each leaves an independently testable application and adds to the same Phase 1 CI job.

## Verification risks

- Limit root npm workspaces to `apps/*` and `packages/*`. Keep `spikes/phase-zero` standalone and preserve its verification unchanged. Reuse the pinned SQLite prebuilt package where supported. Verify a clean install on Linux x64 in T1 before relying on it in the browser path.
- T1 proves browser provisioning with install scripts disabled on Ubuntu 24.04 x64. The workflow installs the pinned Chromium browser and runner prerequisites using the browser runner’s explicit setup command. The local verification entry point uses the same pinned browser binary. Provision system libraries during setup if needed. Browser tests may not silently skip.
- The native Android share sheet requires device evidence. In T2 prove the browser share handler's positive and denial paths locally. Record the physical-device exercise separately.
- Bind profile, actor, workspace and capture at the UI/service boundary. T2 owns the interrupted upload and actor-switch checks based on T1's authorization and upload protocol.
- T1 supplies the scope and capture policy operations. T3 adds the transactional outbox and calls that same policy service at execution time before any archive side effect. T3 owns leased execution and the expired grant and disabled-class tests against queued work. T1 proves the request-side policy without needing a worker.
- T3 owns the full capture-to-restore check against the previous tasks. CI uses fixture data and local stand-ins. The browser test must run with network requests limited to the test origin once setup is complete.

## Tasks

### T1 — Authenticated online capture and inbox

- **Depends on:** —
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `package.json`, `package-lock.json`, `.gitignore`, `tsconfig*.json`, `eslint.config.*`, `scripts/phase-one/**`, `.github/workflows/phase-one.yml`, `apps/web/**`, `packages/core/**`, `packages/db/**`, `packages/contracts/**`, `packages/cli/**`, `packages/mcp/**`, `tests/phase-one/**`, `tests/fixtures/phase-one/**` for synthetic fixtures, `docs/phase-1/preview.md`, and task handoffs.
- **Acceptance:** Implement AC1 and AC2 authorization, classification and operator bootstrap. Owners administer membership, grants and class policy through the local operator commands. Disabling a class prevents new intake, replay and remote writes for it, with the same restriction on queued work when T3 introduces execution. Existing data remains local and recoverable under the workspace's current access policy. Provide online paste and selected-file capture with the AC4 bounds and AC5 receipt contract. Implement AC6 inbox triage, promotion, provenance and read-only board. Put the common commands behind one service. T1 documents its implemented REST operations in OpenAPI. T3 owns export and its parity checks. Add schema and migration tests, two persistently isolated workspaces and audit redaction tests.
- **Verify:** The clean-checkout verify command above uses the pinned Node runtime and dependency lock. `verify:phase1` explicitly provisions the pinned Chromium test browser when missing, then runs lint, typecheck, the SSR build, migration checks, dependency audit, secret scanning, integration tests and browser tests. CI provisions the Linux browser prerequisites before invoking the same verify script. Exercise the common capture, search and promote operations through the UI, REST, CLI and MCP as two actors. Verify role and policy denials, expired and revoked grants, unavailable fixture login outside test mode, ignored client identity headers, origin and CSRF protections, foreign IDs and search isolation, stale edit conflicts and mixed-class inheritance. Check harmless invalid size, type and HTML-like text fixtures, authenticated opaque downloads and absence of a synthetic secret marker in logs. An identical receipt replays; changed input conflicts. The `Phase 1 build and test` job runs on the draft PR. Phase 0 CI remains required.

### T2 — PWA share, recording and resumable offline capture

- **Depends on:** T1
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `apps/web/**`, `packages/core/**`, `packages/db/**`, `packages/contracts/**`, `packages/cli/**` and `packages/mcp/**` only where the upload protocol needs extension, plus `package.json`, `package-lock.json`, `tsconfig*.json`, `eslint.config.*`, `scripts/phase-one/**`, `.github/workflows/phase-one.yml`, `tests/phase-one/**`, `tests/fixtures/phase-one/**` for synthetic fixtures, `docs/phase-1/preview.md` and task handoffs.
- **Acceptance:** Complete AC3, AC4 and AC5 for recording with working-copy trim, share review, offline staging and resumed uploads. Keep staged payloads scoped to the original actor and workspace. Persistent offline staging is synthetic only. Acknowledge and clear local data using the committed receipt. A failed server finalize leaves the browser original available for retry.
- **Verify:** The Phase 1 command also runs browser tests for recording, pause, resume, playback, trim with the original preserved, share expiry and discard, and text, URL in text and file reaching review without persistence before confirmation. Exercise actual offline mode, sign-out, actor switch, changed metadata, declared size and quota limits and policy denial on synthetic fixtures. Prove client reload and server restart mid-upload, failed finalization retaining the pending original, lost receipt recovery before cleanup, 24-hour staging expiry with a test clock, and repeat submission producing one original and one inbox item. Provide separate Android installation and sharing instructions and record observed tests apart from remaining device checks.

### T3 — Recoverable archive, worker and demo readiness

- **Depends on:** T2
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `apps/worker/**`, `apps/web/**` for snapshot requests and archive status, `packages/adapters/**`, `packages/core/**`, `packages/db/**`, `packages/contracts/**`, `packages/cli/**`, `packages/mcp/**`, `package.json`, `package-lock.json`, `tsconfig*.json`, `eslint.config.*`, `scripts/phase-one/**`, `.github/workflows/phase-one.yml`, `tests/phase-one/**`, `tests/fixtures/phase-one/**` for synthetic fixtures, `docs/phase-1/preview.md`, `docs/phase-1/recovery.md` and task handoffs.
- **Acceptance:** Implement AC7–AC9 for fenced snapshot jobs, immutable workspace packs, offline verification, encrypted private packs and backups, isolated restore and the disabled-by-default B2 contract. Complete export authorization parity and the complete AC10 rehearsal. Public CI and fixture preview have no live B2, production login or publication access. Encrypt private backup and snapshot artifacts through the established age CLI with operator-managed recipients and decryption keys. Exercise encryption and restore with disposable test keys outside the checkout.
- **Verify:** Run the whole-item verify command with positive workflow evidence and fixture tests for lease takeover, rejected stale completion, retry exhaustion, revoked or expired grants and disabled classes before a queued side effect, invalid packs, interrupted export and restore isolation. Verify that the B2 double, manifests and logs omit restricted payloads and synthetic secret markers. Record each exported record’s classification and compare it along with hashes, record totals, promotion provenance and search before and after a clean restore. Encrypt the original-object portion of a private backup along with the SQLite portion and any private snapshot pack. Confirm the fixture ran with no provider sends. Document one clean-checkout path to bootstrap an authorized development user and start web and worker on the same data directory. For private intake, require AC2 approval and the AC9 backup and restore proof before loading references.

## Merge order

T1, then T2, then T3. Before merging T1 the lead records the observed `Phase 1 build and test` alongside `Phase 0 build and test` in `.ph-orch.json`. Keep the Phase 0 command in a subshell and append the documented root Phase 1 verification so the gate verifies both on the merge candidate and main. Confirm the actual check names and commands with the merge approval. Branch approval remains per the repository's merge policy.

## Follow-up outside Phase 1

The private operations repo holds the actual pilot intake references and rights checks. Test rendering, proof a storefront destination and prepare publication only in separately approved work.
