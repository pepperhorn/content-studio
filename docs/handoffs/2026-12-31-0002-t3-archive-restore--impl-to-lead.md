# Handoff 0002-t3 — Workspace archive and recovery

- Return · 2026-12-31 · [Dispatch and acknowledgment](2026-12-31-0002-t3-archive-restore--lead-to-impl.md) · [Approved spec](../specs/0002-capture-and-archive.md) · [Plan T3](../plans/0002-capture-and-archive.md) · [Bulletin](0002-notes.md)
- Branch `orch/0002-t3-archive-restore` · T3 worktree `t3-ba944719-2a14ad6b87fe7074` · PR base `main` · [Lead thread](t3-thread://v2/13cdc776-37f8-4283-ad26-2e61214e47ce/3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb)
- Dispatch base `6c80bda` includes T2 at `9a4c1a8`. Acknowledged at `9b3ec9b`. Code through `5745a36ec76132951dbc6d4d2c7755cb3e60b289`.
- Preview 127.0.0.1 port 5223 · automated tests use ephemeral loopback ports.

- Outcome **done** for the synthetic implementation. [Draft branch against main](https://github.com/pepperhorn/content-studio/compare/main...orch/0002-t3-archive-restore).

## Goal and scope

Recover a committed workspace after interrupted capture, promotion and snapshot. T3 owns the separate worker, local and B2 stores, migration 003, archive and recovery services, CLI, contracts, snapshot and status UI, Phase 1 tests and verification, [preview](../phase-1/preview.md), [recovery](../phase-1/recovery.md) and task handoffs. Phase 0 stayed unchanged. No real media, private operations, live provider, production identity, deployment or external audience. No open questions for the synthetic exercise.

## Verify with

Run from the checkout on Ubuntu 26.04.1 x64, Node 26.13.1 and npm 11.20.0. The verification script provisions age v1.3.1 and the pinned Chromium shell. The focused check uses the built server.

```sh
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
node --test --test-name-pattern='stale lease' tests/phase-one/archive.test.ts
node --test --test-name-pattern='offline reload, restart|snapshot and job status' tests/phase-one/{pwa,browser}.test.ts
```

### Separate negative control

On `5745a36`, a temporary copy wrote a stale digest after the replacement finished. The latest comparison failed as expected at sequence 1, with actual digest prefix `a03f2386` and expected `d11d8300`. The candidate passed the same assertion without the extra write. The control stays outside verification.

```sh
control=tests/phase-one/stale-control.test.ts
sed '/assert.deepEqual(latest(store), replacement)/i\  store.db.$client.prepare("UPDATE snapshots SET digest=? WHERE sequence=1").run(sha("stale"))' tests/phase-one/archive.test.ts > "$control"
node --test --test-name-pattern='stale lease' "$control"
rm -f "$control"
```

## Proof of done

Both clean suites passed at `5745a36` after the self-check and cleanup pass. Phase 0 verified success and controlled failure cleanup. Phase 1 passed all 43 checks with zero skips, including three migrations, 27 integration tests and 13 browser suite checks. Biome, TypeScript, Astro check, SSR build and Secretlint passed. npm audit found zero vulnerabilities. The populated v1 and v2 fixtures preserved existing data through migration 003.

- **AC7**. [Client checks](../../tests/phase-one/access.test.ts), [browser checks](../../tests/phase-one/browser.test.ts) and [job tests](../../tests/phase-one/archive.test.ts) cover the four interfaces. A member can inspect jobs, and a current editor or owner can request one. The same request returns the same job. Role downgrade, removal, grant expiry or revocation, missing scope and class disable denied work. A class change immediately before publication left no committed pack. Two SQLite connections exercised a 61-second clock advance, replacement completion at attempt 2 and a stale resume. Only B's directory remained with two captures. Three interrupted attempts preserved the prior sequence and digest and exposed failed state.
- **AC8**. The offline CLI accepted the intact fixture. Missing and changed bytes failed. An unpromoted included capture became archived while a later capture stayed unarchived. A pending synthetic marker stayed out of the manifest. A disabled double received zero writes. An enabled private bucket double received one encrypted eligible object and one encrypted manifest. Decryption showed one permitted capture and concept. The mixed concept, shared restricted object, related IDs and text were absent. Omissions counted five restricted records and audit separately. An interrupted double and a class change before the next manifest produced no committed job and no marker in logs.
- **AC9**. Disposable age identities and recipients lived outside Git. Both encrypted workspace and SQLite recovery passed. A concurrent connection committed a second original during the SQLite backup. Recovery yielded two searchable items and matching original bytes. Removing a paired object left the destination absent. Pack tests also refused malformed relationships, unknown versions, deletion fields, invalid lineage and an incorrect object path. Restore verified SQLite integrity and foreign keys and rebuilt search with no members or grants. An operator claimed the workspace once. Capture, object, promotion, concept and redacted audit rows matched the manifest, including trim, source order, classifications, dismissal, annotation and tags. Searches and downloads matched the source. The second workspace had zero hits and no access to foreign IDs.
- **AC10**. The [390 × 844 Chromium run](../../tests/phase-one/pwa.test.ts) staged a synthetic WAV offline, reloaded, interrupted the second chunk, restarted HTTP and SQLite and resumed at sequence 1. Denied finalize and a lost receipt kept the draft. Retry and two more replays returned one receipt. Download matched the fixture. One capture and one promoted concept remained. Inbox requested a snapshot, a separate worker consumed it, and status showed succeeded and Archived. The recovery CLI restored into a fresh directory. New operator grants repeated authorized search, board, download and second-workspace isolation checks. The other journeys retained share review with unchanged IndexedDB, cache and server state before confirmation, repeated share receipt checks, microphone simulation and manual upload.
- **Preview**. A separate disposable 5223 drill used local bootstrap, class enable, a scoped service grant, CLI capture, archive_export, a one-shot worker with a recipient, job_get, offline verification, restore-pack, backup and restore-backup. Verification reported sequence 1 and one text capture. Both new destinations opened successfully. The listener and temporary material were removed.

## Decisions made

- Assumed: the job itself is the transactional outbox row. The attempt number fences its renewable 60-second lease. One running job per workspace serializes publication. The highest committed SQLite sequence is the latest pointer. A digest-named directory alone cannot advance it.
- Assumed: a queued request requires its original session or service grant through publication. An existing disabled class blocks the whole local snapshot. Existing authorized local reads and recovery remain available.
- Assumed: each standalone pack carries prior digests in order. The trusted job digest anchors the current manifest. The verifier checks the structure without fetching previous packs. Rights start unassessed and allowed use is recovery. Nested triage, trim and source relationships inherit their containing record's class.
- Assumed: the B2 adapter accepts a private workspace bucket and an injected S3-compatible put operation. The shipped preview supplies neither. A filtered projection starts its own lineage to avoid sending local hashes. Only full local packs are for restore.
- Assumed: recovery uses an absent destination on a trusted local filesystem. The online backup uses temporary private SQLite scratch, then encrypts the sanitized database and every paired original. Restores preserve provenance but drop access, jobs, partial uploads and enabled intake. Operators retain prior archive directories separately. See the recovery guide for cleanup after process interruption.

## Self-check and follow-up

Self-check found and fixed five issues in one pass. Snapshot collection now uses a read transaction. The audit records HTTP 202 for accepted requests. The backup CLI refuses a missing database before opening it. Recovery rejects active access, policy or queue state. The verifier rejects invalid UTF-8. The orch-deslop pass removed incidental formatting changes and the worker's unnecessary credential digest selection. The final diff stays within T3 ownership. The bulletin was unchanged on reread before opening the PR.

Hosted checks and independent review remain with the lead. Physical Android installation, native sharing and hardware recording need the separate device checklist. No private intake until AC2 approval and AC9 evidence are recorded privately. A crash can leave private scratch or an unreferenced directory for operator cleanup. No power-loss or live bucket test ran.

## For GBrain (lead to promote)

The Linux x64 age release worked from a user-owned cache with a pinned archive digest. SQLite's online backup progress callback allowed a deterministic second-connection write during the fixture.
