# Phase 0 local runtime spike

- **Status:** approved
- **Ledger:** 0001 · **Plan:** [Phase 0 plan](../plans/0001-phase-zero.md)
- **Author:** lead · **Date:** 2026-12-31
- **Autonomy:** gated

Approval covers a draft PR.

The first implementation change verifies the local runtime described in [the product spec](../SPEC.md) and [phase 0 of the delivery plan](../IMPLEMENTATION.md).

Provide a disposable, reproducible compatibility test for Astro 7 SSR, its Node adapter, Drizzle and SQLite. A built SSR page must return only the current synthetic workspace's result and reject missing, conflicting or unauthorized identity. A separate process must use the same on-disk database and reject work after fixture membership is revoked. Verify WAL, foreign keys and FTS5 with the selected driver.

Use locked spike dependencies and two synthetic workspaces. Keep the server bound to loopback and use server-injected fixture identities. Record dependency versions, supported test environment, reproduction commands and cleanup. Keep private policy decisions and upstream capability verification on the [phase 0 checklist](../phase-0.md).
