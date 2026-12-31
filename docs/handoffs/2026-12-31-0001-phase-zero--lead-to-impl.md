# Handoff 0001 — Phase 0 local runtime spike

- **Date:** 2026-12-31
- **Type:** dispatch
- **Ledger:** 0001 · **Spec:** [Phase 0 scope](../specs/0001-phase-zero.md) · **Plan:** [Phase 0 plan](../plans/0001-phase-zero.md), T1
- **Branch:** orch/0001-phase-zero · **Worktree:** created by T3
- **PR base:** main · [PR #1](https://github.com/pepperhorn/content-studio/pull/1)
- **Base commit:** 0765691851e60b70db5af9f269775aa7c2c1b2a9
- **Lead thread:** 3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb
- **Bulletin:** `docs/handoffs/0001-notes.md`
- **Status:** closed

## Goal

Package the phase 0 compatibility harness and open a draft PR with evidence for every acceptance check in T1.

## Context

Read the linked spec and plan, the [runtime decision](../decisions/0001-local-runtime.md), and [preliminary results](../phase-0.md). The dispatch brief provides the local archive of the preliminary spike. Use it as a starting point. It covered the first clean install, SSR responses and a basic worker transition. T1 also requires the explicit sequence, scoped results, SQLite settings and failure cleanup in the current plan. Record any differences from the preliminary version.

## Scope and ownership

Own `spikes/phase-zero/**`, this handoff's acknowledgement and the return handoff. Use the pinned versions in T1. Keep the SSR harness on an ephemeral loopback port, with identity held by the harness. The fixture can run entirely from `npm test`. Exclude build artifacts and dependencies from Git. Use synthetic records and local processes throughout. Production authentication, provider integrations, deployment and CI are outside this task.

## Acceptance and verification

Map the return handoff to each of the five numbered acceptance checks in the plan. Use a clean checkout on the documented runtime.

```sh
cd spikes/phase-zero
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

The must-not-break checks cover exact workspace-scoped results and denial for an existing queued job after its actor loses membership. Include positive controls for both checks and the observed failure-path cleanup. Record the expected and observed results from the built handler and separate worker along with the tested commit.

## Known gotchas

Plain npm ci attempted a native rebuild on the lead's machine. The prebuilt better-sqlite3 binary worked with `--ignore-scripts` on Linux x64. The built server is started by the test harness. It needs no dev server.

## Open questions

None.

## Receiver ack

I will package the synthetic loopback spike, verify both subjects against both workspaces, and prove that the worker rechecks membership after a committed revocation. I will check the live SQLite settings and cleanup on success and failure, then report all five T1 results in a separate handoff and open a draft PR. No open questions.
