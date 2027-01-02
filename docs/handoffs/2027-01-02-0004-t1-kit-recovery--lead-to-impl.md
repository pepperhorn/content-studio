# Handoff 0004-t1 — Local kit import and recovery

- **Date:** 2027-01-02
- **Type:** dispatch
- **Ledger:** 0004 · **Spec:** [Editorial workspace](../specs/0004-editorial-workspace.md) · **Plan:** [T1](../plans/0004-editorial-workspace.md#t1--local-kit-import-objects-and-recovery)
- **Branch:** `orch/0004-t1-kit-recovery` · **Worktree:** created by T3
- **PR:** draft against main
- **Base commit:** `a60869138cf396fd9cdc49977d66dc5d2f181e58` · **PR base:** main
- **Port:** 5241 using a disposable launcher, or an ephemeral test port. Bind to `127.0.0.1` in either case.
- **Lead thread:** 3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb
- **Bulletin:** [0004 notes](0004-notes.md) on origin/main. Read before starting and before opening the PR.
- **Status:** open

## Goal

An authorized local owner can validate and import an immutable workspace production kit. The existing capture workflows keep working, and the kit's files and rights survive recovery without appearing in cloud archive writes.

## Context

Read the approved spec, reviewed plan, [Phase 1 recovery guide](../phase-1/recovery.md) and [runtime decision](../decisions/0001-local-runtime.md). PR #5 is on main at `1a09f037a67f9bec75efde3e2ab2b019cb6c398b`, the pre-editorial release for rollback proof. Use the pinned runtime, existing test suites and a disposable local directory.

## Scope

- **In.** Local operator import and validate-only, kit and original storage, snapshot class checks and projection, local archive and backup/restore compatibility, and the synthetic kit and media inputs for the next task.
- **Out.** Teaser/template UI, board status, model routes, private demo files, staging or production configuration, and live object or provider sends.
- **Files you own.** `packages/db/index.ts`, `packages/db/migrations/004.sql`, `packages/contracts/editorial.ts`, `packages/core/{access,operator,originals,staging,export,manifest,pack,recovery,kit}.ts`, `packages/cli/operator.ts`, `apps/worker/jobs.ts`, `tests/phase-one/fixture.ts`, `tests/phase-one/{access,api,archive,migration,uploads}.test.ts`, `tests/fixtures/phase-one/editorial/`, `docs/phase-1/{preview,recovery}.md` and the handoffs for this task.
- **Boundary.** If verification identifies a necessary change outside those paths, give the lead the failing check and affected path before changing it. Keep real data and credentials out of the worktree and test evidence.

## Acceptance criteria

- [ ] A current local owner can validate or import the synthetic workspace kit. Check each file, its enabled workspace class, permitted use, provenance, size and digest. Persist the kit and original references atomically. A failed import or validate-only publishes no kit or file. Track immutable versions and local rights. Document validation and import commands and include the synthetic kit and its approved-for-fixture reference entries.
- [ ] The same bytes can be shared by a capture and kit within the workspace after either write order, including a resumable capture. The data survives restart. Authorized capture access still works for capture-linked originals. The capture download route cannot retrieve a kit-only original.
- [ ] Snapshot authorization accounts for editorial classes at request and at worker execution and write time. New and queued snapshot requests cannot bypass disabled intake. Local recovery remains available with intake disabled. Apply the strictest class across all references to shared bytes at projection and at the guard before each remote write. The B2 double sees only the allowed Phase 1 fields and count/reason omissions, without editorial IDs, bytes or paths.
- [ ] Restore the pinned Phase 1 and current packs and backups in disposable directories, check original hashes and rights, and prove credentials, memberships, jobs and intake remain off. Include small credential-free synthetic fixtures and their producing revision and format so successor tests use the actual serialization. Record rollback with the previous release and document taking the old-release backup before upgrade.

## Verify with

```bash
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

Run local operator validation and import while the disposable app is running. Confirm the existing capture workflow can reopen its linked sources. Cover non-owner and service denial, a disabled class and invalid input before publishing, both duplicate paths and restart, capture-only download authorization, snapshot refusal on disabled kit classes, and restore with intake disabled. Exercise both hosted-format fixture versions under the current release. Rehearse the pinned old release's restore locally using the untouched pre-upgrade backup, then record the upgrade on a separate copy. Document which proof is local and which runs in the existing hosted suite.

**Must-not-break check.** In a controlled B2 double, link identical bytes to a cloud capture and a Local Only kit asset. Check that the shared bytes are absent under ordinary projection and that adding the kit link after building the projection and before the writer stops the stale object and manifest sends. For the failure control, isolate the prior capture-only class decision in that synthetic fixture and show that it treats the same object as eligible. The candidate must deny it at the actual write boundary. Report the failing assertion and passing command, or identify any evidence you could not obtain.

## Known gotchas

- `projects/content-studio/outcomes/0002-phase1-capture-and-archive` records the lease/recovery proof and encrypted original objects. Retain those boundaries and validate old packs before changing verified copies.
- `projects/content-studio/specs/0004-editorial-workspace` records the synthetic-first scope, Local Only demos and exact-head merge approvals.
- Widening a classified-object lookup to recognize kit links must leave capture download authorization bound to an eligible capture. The stored object row and byte hash alone do not grant a download.
- The existing server entry point fixes its own port. Use the preview API in a disposable launcher or the existing ephemeral test harness instead of editing the server entry point. The approved spec's loopback requirement applies to this item.
- Use a tracked filename for sanitized backup fixtures, accounting for the SQLite ignore pattern. Encrypt at test time with disposable keys.

## Open questions

None at dispatch.

## Receiver ack

I will add owner-only validation and immutable kit import, share verified originals without widening capture downloads, and enforce linked classes through the final archive write. I will test synthetic loopback workflows, both recovery formats, the B2 double and old-release rollback, and return a draft against main. Starting at the dispatched 49deadbb commit with no open questions.
