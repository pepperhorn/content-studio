# 0004-t1 — Local kit import and recovery

- Return to lead, 2027-01-02. Status closed for implementation, draft pending review.
- [Dispatch and receiver acknowledgement](2027-01-02-0004-t1-kit-recovery--lead-to-impl.md) · [Spec](../specs/0004-editorial-workspace.md) · [Plan T1](../plans/0004-editorial-workspace.md#t1--local-kit-import-objects-and-recovery) · [Bulletin](0004-notes.md)
- Branch `orch/0004-t1-kit-recovery` against `main`, dispatched at `49deadbb20de579023f7e31da0e19049cec3a558`.
- Lead thread `3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb`. No questions outstanding.
- Worktree `/home/t3box/.t3/worktrees/content-studio/t3-981c2a37-5a3255c4d7253e55`. Preview used ephemeral IPv4 loopback ports.
- [Draft PR by branch](https://github.com/pepperhorn/content-studio/pulls?q=is%3Apr+head%3Aorch%2F0004-t1-kit-recovery)

## Goal and scope

A current owner can validate or import a workspace kit and recover its original files and rights. Files owned are the [dispatch paths](2027-01-02-0004-t1-kit-recovery--lead-to-impl.md#scope). Changes cover migration 004, the local operator, original storage, snapshot policy and serialization, worker checks, tests, fixtures and the [preview](../phase-1/preview.md#validate-and-import-the-synthetic-production-kit) and [recovery](../phase-1/recovery.md#before-upgrading) guides. No new listener routes, UI, private inputs, live services or deployment work.

## Return

Outcome **done**. Implementation and tests span `49deadbb..e5d3a59`. Self-check found and fixed one input validation issue. A malformed UTF-8 byte in the rights source previously passed validation. Both modes now reject it. The second pass found no further issues. The orch-deslop pass removed unrelated formatting and a row cast. Both suites passed again.

## Acceptance and proof of done

Local Linux x64, Node 26.13.1, npm 11.20.0 and age 1.3.1, tested code at `e5d3a59`. All inputs synthetic.

1. **Owner import passed.** [API](../../tests/phase-one/api.test.ts) ran both operator commands against the running preview. Validate-only left zero kits and files after restart. Import returned `fixture-v1` and five files. The tests reopened a promoted capture from its concept after restart, rejected version reuse and preserved two versions with five objects. Invalid workspace, class, rights, references, size, format and digest published nothing, including failure on the last file. [Access](../../tests/phase-one/access.test.ts) denied foreign, non-owner, login and service credentials, including a seeded kit scope, and denied both modes with intake off.
2. **Original reuse passed.** [Upload tests](../../tests/phase-one/uploads.test.ts) ran online and resumable captures, capture first and kit first. Each retained the same object ID and actor across restart. The linked capture returned the original bytes. Kit-only and foreign requests returned 404.
3. **Snapshot and B2 isolation passed.** [Archive tests](../../tests/phase-one/archive.test.ts) refused new and queued snapshots and stopped publication and remote writes after policy changes. The decrypted double received Phase 1 fields with count/reason omissions. A Local Only link excluded the shared cloud capture and bytes. Added metadata on otherwise eligible records and nested triage stayed out.
4. **Recovery passed.** The [retained matrix](../../tests/fixtures/phase-one/editorial/README.md) verified both saved pack formats and both encrypted backup formats. Mislabeled schemas failed before publication. A new encrypted round trip preserved restricted assets, expired and revoked rights, classes, recipes, links and hashes. Restored membership, credentials, jobs and enabled classes were empty. These tests run in the existing Phase 1 suite. Hosted results and human approval remain with the lead.

## Verify with

```sh
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
export PATH="$(sh scripts/phase-one/age.sh):$PATH"
node --test --test-name-pattern='Local Only kit blocks B2' tests/phase-one/archive.test.ts
```

Phase 0 passed both cleanup cases. Phase 1 passed 3 migration, 42 service and 16 browser/PWA tests, including the mobile source journey at 390 × 844. Audit reported zero vulnerabilities.

**Must-not-break control.** In a disposable Node load hook, replace just the worker's final classified-object query with the capture-only join and `HAVING min(c.classification='cloud')` used by the test control. The control ran `node --import "$DRILL/control.mjs" --test --test-name-pattern="Local Only kit blocks B2 at before" tests/phase-one/archive.test.ts`. The double saw two writes after a Local Only link arrived before the object (`2 !== 0`) and two after the link arrived between the object and manifest (`2 !== 1`). Unmodified candidate passed all three focused checks. The first race sent nothing, the second sent only the earlier eligible object. Ordinary projection sent only the filtered manifest.

**Local rollback only.** A disposable clone detached at `1a09f037a67f9bec75efde3e2ab2b019cb6c398b` created a synthetic capture and promoted it to Sail. The following commands used absolute external paths, with the old and new repositories selected as shown.

```sh
(cd "$OLD" && node packages/cli/recovery.ts backup "$LIVE" "$BACKUP" "$RECIPIENT")
sha256sum "$BACKUP/"* > "$DRILL/before.sha"
(cd "$OLD" && node packages/cli/recovery.ts restore-backup "$BACKUP" "$DRILL/initial" "$IDENTITY")
cp -a "$DRILL/initial" "$DRILL/upgrade-copy"
node --input-type=module -e "import { connect } from './packages/db/index.ts'; connect(process.argv[1]).close()" "$DRILL/upgrade-copy"
node packages/cli/recovery.ts restore-backup "$BACKUP" "$DRILL/current-restore" "$IDENTITY"
(cd "$OLD" && node packages/cli/recovery.ts restore-backup "$BACKUP" "$DRILL/rollback-final" "$IDENTITY")
sha256sum --check --status "$DRILL/before.sha"
```

Reopened each destination with its matching release and checked the concept source, original bytes and inactive tables. Initial and rollback stores reported schema 3 and pack 1. The upgraded copy and new restore reported schema 4 and pack 2. All four reported SHA-256 `baa5d1659f5415ebaf7c5d0c852d74fe3a6918b21e474c154cabbc878c9482c1`. Encrypted backup checksums were unchanged.

## Decisions made

- Assumed: the manifest and assets are regular files up to 64 MiB each, with asset names relative to the same directory. This keeps import paths out of stored records and bounds each read.
- Assumed: the reference video is review-only. Required recipe entries must permit production. Expired or revoked rights remain historical metadata for T2 to check at use time.
- Workspace and version identify an immutable kit. The outer CLI transaction stays on grant-file operations. Kit import owns its transaction so failed file writes can be collected after rollback. It holds the SQLite writer while checking files, which can delay concurrent writes on large imports.
- SQLite links drive current object classification. The pack verifier separately recomputes the strictest class from the archived links. Recovery never enables intake.

No open questions or out-of-scope issues. T2 owns the concept view, kit downloads, templates and adoption. Private checks need separate approval.

## For GBrain (lead to promote)

Keep capture download authorization separate from internal integrity reads when extending deduplicated storage. Test a new restrictive link after projection and again between object and manifest writes.
