# Plan 0001 — Phase 0 local runtime spike

- **Spec:** [Phase 0 scope](../specs/0001-phase-zero.md)
- **Base:** main @ f2e1fa7
- **Verification (whole item):** `cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test`

## Approach

Build the standalone project under `spikes/phase-zero/` using the [preliminary spike](../phase-0.md) as a starting point. The preliminary results establish build and install feasibility and cover only part of T1. Report evidence from the packaged implementation for every acceptance check, including the full HTTP matrix, the worker result committed before revocation, the second result after revocation, and cleanup after a controlled failure. Use Astro 7.5.5 with the Node adapter 11.2.3 in middleware mode. Use Drizzle ORM 0.45.4 with better-sqlite3 13.2.0. The test harness runs a loopback HTTP listener and a child worker against one disposable SQLite file. Follow the [runtime decision](../decisions/0001-local-runtime.md).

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

1. Build Astro 7 SSR with the pinned Node adapter. Use harness-held subjects injected through middleware locals. Request headers, cookies, URLs and bodies cannot select the subject. Through the built SSR handler, each subject's request for its own workspace returns 200 with exactly its own fixture record. Missing identity returns 401 even when a client supplies an identity header. A conflicting header returns 401. A subject requesting a foreign workspace receives 403. Denials include no fixture data.
2. Write two distinct fixture records through the local service. Confirm FTS5 matches both with the same term before applying the workspace filter. Check both principals against both workspaces. Authorized results must contain exactly the expected record. Filter by workspace in SQL and check that no fixture marker appears in public client output.
3. Open the on-disk database through Drizzle and better-sqlite3 in both processes. Use Drizzle for fixture writes, membership and job operations, and the scoped FTS5 query. Check WAL, enabled foreign keys and a bounded busy timeout on those same connections. Include a foreign-key constraint assertion.
4. Queue two jobs while a fixture actor is authorized. Run the worker as a separate OS process on the same database file. Process one job, then revoke the actor's membership from the harness and commit it before processing the other job. The first job succeeds. The second records denial with no output. Use the same local membership check for HTTP and worker operations and assert the worker's exit status within a bounded time.
5. Close HTTP and SQLite resources, bound child process lifetime and remove only the temporary fixture directory. Exercise cleanup after a controlled failure as well as success. Record the pinned dependency versions, supported environment, reproduction commands and observed cleanup.

## Merge order

T1 only.
