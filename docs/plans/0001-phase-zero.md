# Phase 0 implementation plan

See the [scope](../specs/0001-phase-zero.md), [runtime decision](../decisions/0001-local-runtime.md) and [preliminary evidence](../phase-0.md).

## T1 — Reproducible local compatibility spike

- **Owns** — `spikes/phase-zero/**` and the task handoffs.
- **Depends on** — None.
- **Stands alone** — Yes.
- **Kind** — impl.
- **Risk** — Standard. All data and identity are synthetic. The disposable fixture touches access and schema behavior, so use two plan reviewers.
- **Acceptance** — Pinned Astro 7 and Node adapter build SSR. Drizzle opens an on-disk SQLite fixture with WAL and foreign keys enabled and queries FTS5. Each synthetic workspace sees only its own marker even when the search term matches both. Missing or conflicting identity returns 401, foreign workspace access returns 403, and denials contain no fixture data. A separate worker records one success and one denial after membership revocation. Check disposable resource cleanup, including failure paths. Document supported environment and commands.
- **Verify** — From a clean checkout, run the commands below. The test owns its loopback server and temporary database. Confirm assertion coverage for foreign workspace access and revocation, with a tightly scoped synthetic broken-case check if useful.

```sh
cd spikes/phase-zero
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

Node 26.13.1 and npm 11.20.0 on Linux x64 passed this install in the preliminary spike. Plain npm ci tried to rebuild better-sqlite3 and failed because make was unavailable. The package includes a compatible binary for this platform. The built server is invoked by the harness with server-side fixture identity. This is a compatibility test for the pin set, fixture boundaries and local process behavior.
