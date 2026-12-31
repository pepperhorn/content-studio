# Plan 0001 — Phase 0 local runtime spike

- **Spec:** [Phase 0 scope](../specs/0001-phase-zero.md)
- **Base:** main @ 33d896d
- **Verification (whole item):** `cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test`

## Approach

Package the [preliminary spike](../phase-0.md) as a standalone project under `spikes/phase-zero/`. Use the production build of Astro with the Node adapter in middleware mode. The test harness runs a loopback HTTP listener and a child worker against one disposable SQLite file. Follow the [runtime decision](../decisions/0001-local-runtime.md).

## Verification risks

The preliminary install used Node 26.13.1 and npm 11.20.0 on Linux x64. Plain npm ci tried to rebuild better-sqlite3 and failed because make was unavailable. The package includes a compatible binary for this platform. Confirm a fresh install with the pinned lockfile before relying on preliminary results.

The test listener binds to `127.0.0.1` on an ephemeral port. This harness needs no dev or preview server. Set `ASTRO_TELEMETRY_DISABLED=1` for the build. Keep generated output and dependencies out of Git. Use synthetic data throughout and make no provider calls.

## Tasks

### T1 — Reproducible local compatibility spike

- **Depends on:** —
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high for review because the fixture tests access checks across processes.
- **Owns:** `spikes/phase-zero/**` and this task's handoffs.
- **Acceptance:** All checks below.
- **Verify:** Run whole-item verification from a clean checkout. The npm test script builds the SSR bundle before it starts the harness. Include the observed HTTP, search, database, worker and cleanup assertions in the return handoff.

1. Build Astro 7 SSR with the pinned Node adapter. Use harness-held subjects injected through middleware locals. Request headers, cookies, URLs and bodies cannot select the subject. Missing identity returns 401 even when a client supplies an identity header. A conflicting header returns 401. A subject requesting a foreign workspace receives 403. Denials include no fixture data.
2. Write two distinct fixture records through the local service. Confirm FTS5 matches both with the same term before applying the workspace filter. Check both principals against both workspaces. Authorized results must contain exactly the expected record. Filter by workspace in SQL and check that no fixture marker appears in public client output.
3. Use an on-disk database in a uniquely named temporary directory. In both processes, check WAL, enabled foreign keys and a bounded busy timeout. Include a foreign-key constraint assertion.
4. Queue two jobs while a fixture actor is authorized. Run the worker as a separate OS process on the same database file. Process one job, then revoke the actor's membership from the harness and commit it before processing the other job. The first job succeeds. The second records denial with no output. Use the same local membership check for HTTP and worker operations and assert the worker's exit status within a bounded time.
5. Close HTTP and SQLite resources, bound child process lifetime and remove only the temporary fixture directory. Exercise cleanup after a controlled failure as well as success. Record the supported environment and reproduction commands.

## Merge order

T1 only.
