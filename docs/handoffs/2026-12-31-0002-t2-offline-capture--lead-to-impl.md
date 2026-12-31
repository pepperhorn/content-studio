# Handoff 0002-t2 — Browser recording, share and offline capture

- **Type:** dispatch
- **Ledger:** 0002-t2
- **Spec:** [Secure capture and archive](../specs/0002-capture-and-archive.md)
- **Plan:** [Phase 1](../plans/0002-capture-and-archive.md), T2
- **Branch:** orch/0002-t2-offline-capture
- **Base commit:** 2d7213e6a84441bc814578797d013c34dad6eacb
- **PR base:** main
- **Worktree:** created by T3
- **Port:** 5222, loopback only. Tests may use ephemeral loopback ports.
- **Lead thread:** 3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb
- **Bulletin:** `docs/handoffs/0002-notes.md`
- **Status:** closed
- **PR:** [#3](https://github.com/pepperhorn/content-studio/pull/3), merged as `9a4c1a8` on 2026-12-31

## Goal

Extend the merged online capture preview with browser audio recording, an installable Android share-target manifest, confirmation, synthetic offline staging and resumable uploads. Deliver an independently testable draft PR. T3 owns snapshot jobs, the object-store adapters and restore.

## Scope and approach

Read [the T1 preview instructions](../phase-1/preview.md) and [T1 verification](2026-12-31-0002-t1-online-capture--impl-to-lead.md). Preserve the existing typed capture and authorization service, shared receipt shape, actor/workspace binding, and online behavior. Add the bounded upload and finalize contract with OpenAPI coverage first, then the static cached PWA shell and its confirmed offline records, then recording and the share review surface. Keep original audio immutable. Keep unconfirmed shares transient and make clear when they expire or must be reshared. Synthetic is the only class that can stage persistently offline. Nothing in an offline record can grant authority on reconnect.

Own only the T2 paths and handoffs in the plan. Keep all evidence synthetic. Use the browser suite to send a realistic multipart share and exercise a benign delayed/restarted upload. Do not handle production identity, app deployments, real audio or B2 credentials. Keep listeners on loopback and request tests on the local test origin. Record what the browser suite proves separately from a real Android share-sheet test. Do not require real hardware to close synthetic T2 verification.

## Verify with

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

- Verify the positive share review for text, URL in text and a file, and no IndexedDB, cache or server persistence before confirmation. Test discard, expiry, sign-in recovery and manual fallback.
- Verify an authorized synthetic recording can pause, resume, play and trim without changing the original. Test device/storage unavailability, an incomplete recording and safe finalization as the file approaches the cap.
- Stage a synthetic memo with the browser offline, reload, reconnect as the same actor and restart the server in mid-upload. Verify the persisted staged data can finish, a lost committed receipt recovers on retry and a failed finalize leaves the staged original available. An identical retry is idempotent. Reject changed digest or sequence reuses, unsafe size or quota and class violations. Use a fixture clock to check provisional staging expiry.
- Verify Local Only and Cloud Eligible cannot persist in IndexedDB and the pending record cannot be seen or replayed under a second actor or workspace. The named must-not-break check observes one verified original and one capture despite reconnect and repeated retries, with no record or search hit for the other workspace.
- Run local verification on Ubuntu 26.04.1 with the pinned runtime and retain both hosted CI checks. Report on-host evidence, browser viewport and any device limitations in the return handoff.

## Open questions

None for synthetic development. Private workload approvals and provider integrations remain with the operator. The approved plan describes Android hardware and private intake as separate evidence.

## Receiver ack

I will extend the typed capture service and OpenAPI for bounded, resumable synthetic intake. I will add a static offline shell, confirmed shares and recording with reversible trim. I will verify restart, receipt recovery and isolation on loopback, keep private classes online only and report physical Android separately. No open questions.
