# Handoff 0002-t1 — Authenticated online capture and inbox

- **Type:** dispatch
- **Ledger:** 0002-t1
- **Spec:** [Secure capture and archive](../specs/0002-capture-and-archive.md)
- **Plan:** [Phase 1](../plans/0002-capture-and-archive.md), T1
- **Branch:** orch/0002-t1-online-capture
- **Base commit:** 08143cc065102058d29af8191fa1a6581a7bcceb
- **PR base:** main · [PR #2](https://github.com/pepperhorn/content-studio/pull/2)
- **Worktree:** created by T3
- **Port:** 5221, loopback only. Tests may use ephemeral loopback ports.
- **Lead thread:** 3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb
- **Bulletin:** `docs/handoffs/0002-notes.md`
- **Status:** closed

## Goal

Deliver a runnable development preview for online capture, inbox and concept promotion. Use two synthetic workspaces. Open one draft PR with evidence for T1.

## Approach and files

Read the full T1 plan and [Phase 0 evidence](../phase-0.md). Start with the verified runtime and the plan's repository paths. Implement the typed domain and data layer, then identity and operator bootstrap, then the capture/receipt and triage operations, and finally the four interfaces and hosted/local tests. Keep the local original store in `packages/core/` for T1. T3 owns `packages/adapters/` and can move the store behind the adapter boundary then. Keep the Phase 0 spike standalone and its lockfile unchanged.

Own only the T1 paths in the plan and the task handoffs. Keep the user interface focused on capture, inbox and a read-only concept board, with workspace selection and visible receipt or failure status. Use synthetic fixtures throughout. Run on 127.0.0.1 only. The approved loopback boundary applies here. No private catalog or media, live credentials, publishing, deployment, Android share, offline replay, export jobs or remote providers are part of T1.

## Acceptance and verification

- Boot a built preview from a clean checkout. Bootstrap both fixture workspaces outside the checkout. Exercise capture, search and promote through the UI, REST, CLI and MCP. Check actor, workspace, role and grant enforcement, including expired and revoked grants.
- Check receipt replay, changed-input conflict, stale revision conflict, safe bounded input, authenticated originals, and mixed-class local policy through normal entry points with harmless fixtures. Audit and logs must omit the synthetic secret marker and private payloads.
- Keep the first upload path online. T2 adds resumable chunks and offline state. T3 adds archive, outbox and worker-side policy checks. Document the operations and response shapes implemented now.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

Run the full check on this host with Node 26.13.1 and verify that the named Phase 1 workflow runs on the draft PR. Exercise the normal UI journey in the suite's browser runner at a mobile viewport. The workflow uses Ubuntu 24.04 x64. Record exact browser provisioning and clean setup on Ubuntu 26.04.1 too, since the merge gate runs here. Phase 0 CI must remain green.

The named must-not-break check compares both owner views, missing and foreign IDs, and scoped search results. Use synthetic workspace fixtures and report the exact expected and observed receipt, response and count. Test the success and denial cases without modifying the implementation to introduce a vulnerability.

## Open questions

None for the synthetic development task. Keep decisions about private data, provider integration and wider listener access out of this change.

## Receiver ack

I will build the loopback-only, synthetic online preview in the T1 paths. I will verify a clean install, scoped identity and policy checks, capture receipts, triage, and promotion across the built UI, REST, CLI and MCP, then return evidence and one draft PR. Recording, offline uploads, workers, archive and private use stay outside this task. No open questions.
