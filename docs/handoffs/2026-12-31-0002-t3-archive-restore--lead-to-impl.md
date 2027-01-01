# Handoff 0002-t3 — Recoverable archive and private demo readiness

- **Date:** 2026-12-31
- **Type:** dispatch
- **Ledger:** 0002-t3
- **Spec:** [Secure capture and archive](../specs/0002-capture-and-archive.md)
- **Plan:** [Phase 1](../plans/0002-capture-and-archive.md), T3
- **Branch:** orch/0002-t3-archive-restore
- **Worktree:** created by T3
- **Base commit:** 9a4c1a8802424b2e8db6e7176a1449061ee20de5
- **PR base:** main
- **Port:** 5223 for the disposable task preview, bound to 127.0.0.1. Tests use ephemeral loopback ports.
- **Lead thread:** 3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb
- **Bulletin:** [0002-notes.md](0002-notes.md)
- **Status:** closed
- **PR:** [#4](https://github.com/pepperhorn/content-studio/pull/4), merged as `c133db9` on 2027-01-01

## Goal

Run a clean checkout through capture, recovery of an interrupted offline upload, editorial promotion, snapshot and restore in a fresh local data directory. Deliver a draft PR with repeatable proof and the development preview and recovery instructions needed before a private intake test.

## Context

Read [the product spec](../SPEC.md), [the delivery plan](../IMPLEMENTATION.md), the approved Phase 1 spec and T3 in its plan, [the T2 return handoff](2026-12-31-0002-t2-offline-capture--impl-to-lead.md), and [the preview guide](../phase-1/preview.md). The Content Studio project page in GBrain records the original synthetic fixture setup. The approved spec and plan govern T3. The local app and SQLite runtime are already pinned, and the Phase 0 spike remains standalone. Both Phase 0 and Phase 1 hosted checks are required.

## Scope

- **In:** AC7–AC9 and the full AC10 rehearsal. Add a transactional outbox, leased worker, immutable workspace snapshot, offline verification, encrypted local backup and restore, and the disabled-by-default B2 storage adapter with a local contract double. Carry forward the T2 trim and receipt contracts.
- **Out:** Real content, production identity, provider credentials, live B2 exercises, rendering, publication and remote preview access. Keep the worker and web on a shared external fixture data root and bind listeners to loopback.
- **Files you own:** The T3 paths in the approved plan, including worker, archive service and adapter, migration, contract and authorization glue, tests, verification, preview and recovery docs and your handoffs. Keep web changes scoped to snapshot requests, job status and the agreed integrated test.
- **Do not touch:** The standalone Phase 0 package, private ops repository, existing development data directories, secret stores and deployed apps.

## Acceptance criteria

- [ ] An authorized user can request a snapshot and inspect its status. SSR, REST/OpenAPI, CLI and MCP share the service and have equivalent permission decisions. The worker checks the initiating member or grant and class policy at execution and before publication. Show lease takeover, rejected stale completion, and terminal failure within three attempts.
- [ ] A valid workspace pack verifies offline. Records retain classifications, provenance, triage state, relationships, trim metadata and original checksums. An interrupted export preserves the prior latest pointer. Only a committed pack marks an included verified capture archived, including an unpromoted capture.
- [ ] A disabled-by-default B2 adapter implements the workspace object-store contract. The local double sees eligible records only. Derived records obey the strictest linked class. Remote omissions expose counts and reason codes. No restricted text, IDs, relationships or synthetic secret markers appear in the double or logs.
- [ ] Exercise a consistent SQLite backup while writes continue and recover its paired original objects. Use the established age CLI and disposable test recipients and identities outside the checkout. Verify that private snapshot packs, database backups and their original-object backups are encrypted and restorable. Pin and document CLI provisioning for the host preview and required CI. Fail verification if the real age round trip cannot run.
- [ ] Restore into a blank instance with external sends disabled. Reject a simple damaged or incomplete synthetic pack before exposing records. Membership is assigned by an operator after restore. Compare object digests, capture and concept counts, provenance, optional trim, per-record classification, redacted audit, triage state and authorized search. Check foreign keys, database integrity and object references and repeat workspace isolation.
- [ ] Rehearse AC10 from one clean synthetic preview, reusing the existing browser path and runner. Exercise offline reload, interrupted upload across restart, replay twice, one verified original, one capture and one concept, and no access/count/search hit in a second workspace. Continue into snapshot and clean restore. Retain the pre-confirmation share persistence checks and the manual upload check. Document separate physical Android evidence and give one clean-checkout route to the authorized development preview.

## Verify with

```sh
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

Add a named must-not-break check for stale lease completion. In a benign fixture, start snapshot A, expire its lease using the test clock, let the replacement commit snapshot B, then resume A. Assert that the digest and sequence of latest still match B and durable state identifies the completed generation. Prove the assertion fails with a temporary fixture that models a stale pointer overwrite, then rerun it on the candidate. Keep the negative control separate from the candidate verification. Record exact commands, environment and evidence in the return handoff.

## Known gotchas and decisions

- T2 stores resumable payloads on disk and metadata in SQLite. Pending uploads and browser drafts are outside the committed snapshot. Preserve the v1-to-v2 fixture upgrade and verify the next migration preserves committed data.
- Trim is optional and applies to the first audio attachment. Keep its nondestructive semantics and retain compatibility with untrimmed capture digests. The T2 preview's change of port changes the browser origin, so document which port synthetic operators use.
- The fixture must run the real established age implementation for encryption and decryption and use no private operator credentials. Keep identities and test artifacts outside Git and logs. Validate functionality and interoperability only and exercise ordinary controlled interruptions and synthetic fixtures.
- The first private test requires the approved development workspace, allowed classes, retention and AC9 backup and restore evidence in private operations before loading references.

## Open questions

None for the synthetic implementation. Report a scope or contract change to the lead before proceeding with it.

## Receiver ack

I will extend the existing loopback rehearsal through authorized snapshot, fenced publication, offline verification and isolated recovery. I will exercise encrypted database, original and archive recovery with disposable age keys and check class filtering with a local B2 double. I will preserve upload receipts and trim, run both clean suites and the stale lease control, and return evidence on a draft PR. No open questions.
