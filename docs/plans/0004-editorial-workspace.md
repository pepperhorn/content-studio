# Plan 0004 — Editorial workspace for teaser production

- **Status:** draft
- **Spec:** [Editorial workspace](../specs/0004-editorial-workspace.md)
- **Base:** main @ 1a09f037a67f9bec75efde3e2ab2b019cb6c398b, after PR #5. Each dispatch records its actual base.
- **Verification (whole item):** `(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test) && (npm ci --ignore-scripts --no-audit --no-fund && npm run verify:phase1)`
- **Final check:** T5

## Approach

Deliver five working increments in order. T1 adds local kit import and proves that objects and kit versions are recoverable. T2 shows the shared kit and independent editable teaser templates. T3 adds the board and release gates. T4 adds the streamed conversation and handoff. T5 adds the video fixture and proves the full synthetic journey. Each increment keeps capture and concept detail working and recovers its own durable state in the same PR.

Reuse the Node server, Astro entry, SQLite data directory, worker and existing session boundary. Scope editorial records by workspace at lookup and in DB references. Document new REST operations in OpenAPI. Operator import and fixture receipt seeding use the existing local owner operator path. At the server, use an explicit permission table that denies new editorial actions by default. Viewers and other human roles with workspace read access can read permitted board, concept and kit records. Allow mutations and the run stream and trace export only to the named human roles in the spec. Rights and approval are owner-only. Keep all editorial operations out of the set of service-issuable scopes and deny service credentials even if a stored scope list includes an editorial action. At every task, test its routes under viewer, reviewer, publisher, editor and owner sessions as applicable, an all-legacy-scopes bearer grant and a service grant with a seeded editorial scope. Test the same authorization matrix for streams, exports and protected downloads as those routes land.

Keep `Phase 0 build and test` and `Phase 1 build and test`. Add cases to the Phase 1 suites already run by CI. Use synthetic fixtures, test clocks and disposable directories. Restrict browser and worker traffic to the local test origin and local archive double during the rehearsal. Use mobile viewports with loopback on handoff ports 5241 through 5245 or ephemeral test ports.

## Recovery and compatibility

Use one version-aware recovery path for local packs and encrypted SQLite/object backups. Validate the recorded format and schema before upgrading a verified destination. Preserve original bytes and hashes, workspace classes and valid reference graphs. Keep historical actor and assignee IDs without requiring a restored membership row. Clear memberships and credentials during restore, leave intake and execution off, and require current eligible membership before acting on restored assignments and approvals. Reconcile restored in-flight runs to interrupted.

Every task owns the recovery notes and tests for its state. Each implementer retains a synthetic archive and sanitized backup fixture produced by its release code and includes the fixture and producing commit and format in its PR. T1 also supplies the Phase 1 fixtures from the pinned pre-work release. Commit only bounded, credential-free synthetic records and original bytes, and encrypt at test time with disposable keys. Subsequent tests exercise each predecessor's serialized structure as landed.

| Task | Hosted restore matrix for both packs and backups |
| --- | --- |
| T1 | Phase 1 at `1a09f03` and T1 |
| T2 | Phase 1, T1 and T2 |
| T3 | Phase 1, T1, T2 and T3 |
| T4 | Phase 1, T1, T2, T3 and T4 |
| T5 | Phase 1, T1, T2, T3, T4 and T5 |

For each row validate the predecessor fixtures in their original format, reopen the upgraded destination under the current release and check the new format round trip separately. T1 and T5 also rehearse rollback locally with a disposable source checkout detached at `1a09f037a67f9bec75efde3e2ab2b019cb6c398b`. Have that old release make and restore the pre-upgrade backup, rehearse the upgrade on a copy, then reopen a fresh restore of the unchanged backup with the old release. Record the old and new commands and proof in the handoff. The hosted suites verify format compatibility and recovery using committed fixtures. Document that operators take and verify a backup with the previous release before opening a private data directory with code that migrates on connect.

## Cross-task verification

- **T1 owns the object and projection boundary.** Register editorial objects with their backing object rows so startup recovery keeps them. Use the strictest class across capture attachments and editorial references for shared bytes, both when building a projection and in the current-state guard before each remote write. Give verified internal object loads separate authorization from capture and kit downloads. T1 proves capture-first and kit-first deduplication, revocation at write time and recovery after restart. Later tasks add their own protected records and assets to local recovery and prove they stay out of the remote projection.
- **T3 owns the kit-to-board boundary.** Use T2's pinned template, completeness and current rights checks. Evaluate forward moves and write status, history, evidence and board revision atomically. Test invalidation at kit adoption or loss of clearance. A rejected move leaves state unchanged.
- **T4 owns the run-to-revision boundary.** Runs keep their pinned input while accepting output requires the current base. Each run has one terminal event, and retries get their own attempt and predecessor link. Keep eligibility checks across request, execution, streaming and publication. Template lock and text-only changes are enforced in the same transaction as acceptance.
- **T5 owns the output-to-board boundary and whole-item proof.** An editor selects a successful clip in the board UI. Show that a same-teaser fixture result can satisfy Editing and an unrelated result cannot. Run the full synthetic rehearsal before requesting the last merge. After the merge obtain separate operator approval for the private demo steps and record their proof.

## Tasks

### T1 — Local kit import, objects and recovery

- **Depends on:** merged PR #5
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `packages/db/index.ts`, `packages/db/migrations/004.sql`, `packages/contracts/editorial.ts`, `packages/core/{operator,originals,staging,export,manifest,pack,recovery,kit}.ts`, `packages/cli/operator.ts`, `apps/worker/jobs.ts`, `tests/phase-one/fixture.ts`, `tests/phase-one/{access,api,archive,migration,uploads}.test.ts`, `tests/fixtures/phase-one/editorial/`, `docs/phase-1/{preview,recovery}.md` and task handoffs.
- **Acceptance:** AC2 for validated import and AC5 for the kit. The local operator imports an immutable workspace kit with its recipe, field schema, palette, typography, shot order, safe areas, verified objects, classes and provenance/use rights. Reuse original verification and crash recovery. Validate before publishing the version atomically and provide a local validate-only mode using the same input validation, with no committed kit, original, or permission change. Exercise it only on synthetic files until separately authorized for private operator work. Create the synthetic kit and reference assets for the two-concept seed. Preserve capture provenance and the online and resumable upload paths. Keep private pathnames as import inputs only. Add the versioned local pack records and compatible SQLite/objects backup handling. For B2 explicitly select previously eligible fields and record omissions by type and reason with no editorial IDs, paths, bytes or extensions disclosed.
- **Verify:** Run whole-item verification. Exercise the local CLI in a running disposable workspace and confirm the existing app can still create and reopen captures and concepts there. Prove failed import and validate-only leave no published kit, including across restart. Cover owner authorization, manifest validation and file cap. Test both online and resumable upload of the same bytes as a kit-only object, capture-first and kit-first ordering, and restart preservation. Preserve capture downloads for linked authorized captures and deny them for kit-only objects. Run the recovery matrix and old-release rollback. With the B2 double give a cloud capture the same bytes as a Local Only kit file. Confirm the shared object is omitted from remote write inputs. Also add the Local Only kit link after a cloud projection is built and before the remote writer runs, and show the final guard blocks its object and manifest sends.

### T2 — Concept kit view and independent templates

- **Depends on:** T1
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `packages/db/index.ts`, `packages/db/migrations/005.sql`, `packages/contracts/{domain,editorial,openapi}.ts`, `packages/core/{access,studio,operator,kit,export,manifest,pack,recovery,teaser}.ts`, `apps/web/{server,body}.ts`, `apps/web/src/{client,kit,teaser}.ts`, `apps/web/src/pages/index.astro`, `tests/phase-one/fixture.ts`, `tests/phase-one/{access,api,archive,migration,browser}.test.ts`, `tests/fixtures/phase-one/editorial/`, `docs/phase-1/{preview,recovery}.md` and task handoffs.
- **Acceptance:** Complete AC2 and the kit/template portion of AC1. Atomically add one teaser and working template per concept. Show authors and viewers the shared kit, reference media with current permission and their authorized concept sources. Let editors save partial templates and preview a kit difference before adoption. Preserve immutable revisions and mark incompatible values. Let owners record intended use, source and expiry for assets selected from the kit or from linked captures. Reuse T1's asset identity and access checks. Provide the production completeness and intended-use check for T3. The two synthetic concepts share the seeded kit and keep independent pinned versions and template values. Extend local recovery for templates and rights.
- **Verify:** Run whole-item verification, including synthetic mobile read and edit, reopen after reload, and retention of the other concept's data after adopting a new version. Exercise repeated creation, missing values, audience-facing credit and typed source options, allowed reference-only download and denied production use, expired/revoked and foreign downloads, and owner-only rights. Run the task authorization matrix and recovery row. Inspect B2 input and confirm no added editorial references or fields appear.

### T3 — Saved concept and teaser Kanban

- **Depends on:** T2
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `packages/db/index.ts`, `packages/db/migrations/006.sql`, `packages/contracts/{domain,editorial,openapi}.ts`, `packages/core/{access,studio,operator,board,teaser,export,manifest,pack,recovery}.ts`, `packages/cli/operator.ts`, `apps/web/server.ts`, `apps/web/src/{client,board,kit,teaser}.ts`, `apps/web/src/pages/index.astro`, `tests/phase-one/fixture.ts`, `tests/phase-one/{access,api,archive,migration,browser}.test.ts`, `tests/fixtures/phase-one/editorial/`, `docs/phase-1/recovery.md` and task handoffs.
- **Acceptance:** AC1, missing-input moves from AC2 and recovery of board state. Show separate cards in six columns, editable concept owner/audience/brief and teaser audience and brief overrides. Start old and new concepts in Idea unless restored to a saved stage. Use one status operation for drag and Move to, with a denial cause and saved history. Apply the approved parent/teaser rules, including the Done-teaser catch-up exception. Reuse T2 input and rights checks, scope Editing evidence to the same concept or teaser, and pin owner approval and synthetic receipts to the release revision. A local release plan displays its own label and leaves the stage unchanged. Keep private local progress through Editing. Lock template saves and kit adoption at the server once a teaser is Scheduled or Done. Keep pinned revision, status and approval unchanged on denial.
- **Verify:** Run whole-item verification. Cover each AC1 move and denial, pointer and touch drag, the keyboard control, reload and older concepts. Exercise tester-only invalid fixture receipts, rights expiring between teaser Done and parent Scheduled, denied parent-ahead rollback and a successful adjacent backward move with reason. Exercise viewer and cross-workspace denial, owner approval, rejected scheduled/done edits and kit adoption, and local plan label without movement. Recover prior formats and current board records. T4 and T5 exercise their evidence in this board UI later.

### T4 — Persisted revision conversation and fixture handoff

- **Depends on:** T3
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `packages/db/index.ts`, `packages/db/migrations/007.sql`, `packages/contracts/{domain,editorial,openapi,runs}.ts`, `packages/core/{access,studio,board,teaser,conversation,runs,export,manifest,pack,recovery}.ts`, `packages/adapters/text-fixtures.ts`, `apps/worker/{start,jobs,editorial-jobs}.ts`, `apps/web/{server,body}.ts`, `apps/web/src/{client,board,teaser,conversation}.ts`, `apps/web/src/pages/index.astro`, `tests/phase-one/fixture.ts`, `tests/phase-one/{access,api,archive,migration,browser}.test.ts`, `tests/fixtures/phase-one/editorial/`, `docs/phase-1/recovery.md` and task handoffs.
- **Acceptance:** AC3, AC5 for text and the revision-evidence path of AC1. From promotion or concept detail start a persisted synthetic conversation with a pinned Markdown or teaser-revision base. Reconnect to durable ordered chat and progress using its event cursor. Support a second turn, exact previewed selection and handoff to the other model fixture, text-only proposal acceptance/rejection and ordered redacted export. Use one leased lifecycle for text and later video. Recheck eligibility before start, handoff, retry, execution, stream and publication. Reject a private workspace, Local Only concept or any selected input that makes the run ineligible before creating an attempt or calling an adapter. Reject acceptance on a Scheduled or Done teaser even if its run began before scheduling. Restore history without reactivating interrupted jobs.
- **Verify:** Run whole-item verification. Drive two turns, reconnect, handoff and acceptance in the browser, then select the same-teaser revision as Editing evidence and move the card. Use deterministic delayed work to cover stale acceptance, rejection, revocation, restart, cancel and linked retry. Check a denied Scheduled or Done acceptance preserves draft, revision, status and approval. Test duplicate and changed requests, preview mismatch, Local Only and private start/handoff/retry, strictest linked class, and the authorization matrix including stream and trace export. Confirm ineligible requests create no run or fixture work. Inject a synthetic credential marker at the text adapter boundary and check persisted events, logs and analysis export. Run current and predecessor restore tests and inspect remote inputs for editorial omissions.

### T5 — Synthetic HappyWan job and integrated rehearsal

- **Depends on:** T4
- **Stands alone:** yes
- **Kind:** impl
- **Risk:** high
- **Owns:** `packages/db/index.ts` and `packages/db/migrations/008.sql` if persistent fields are needed, `packages/contracts/{domain,editorial,openapi,runs}.ts`, `packages/core/{access,studio,board,originals,runs,conversation,video,export,manifest,pack,recovery}.ts`, `packages/adapters/happywan-fixture.ts`, `apps/worker/{start,jobs,editorial-jobs}.ts`, `apps/web/{server,body}.ts`, `apps/web/src/{client,board,teaser,conversation,video}.ts`, `apps/web/src/pages/index.astro`, `tests/phase-one/fixture.ts`, `tests/phase-one/{access,api,archive,migration,browser}.test.ts`, `tests/fixtures/phase-one/editorial/`, `docs/phase-1/{preview,recovery}.md` and task handoffs.
- **Acceptance:** AC4, AC5, AC6 and the clip path of AC1. From a completed synthetic text revision preview and submit the exact versioned HappyWan brief with permitted files, duration and aspect ratio. Save status, terminal outcomes and an authenticated download of the silent placeholder with requested and actual duration labeled separately. Use T4's worker and trace contract and T1's verified original storage. Make an authorized same-teaser fixture result eligible as Editing evidence. Document the synthetic walkthrough and the steps for checking the two private demos after the merge and operator approval.
- **Verify:** Run whole-item verification. Exercise denial before adapter work for invalid duration, byte/reference policy, scope and class, plus success, failure/retry and cancel. Inject a synthetic credential marker into HappyWan adapter metadata and check logs, persisted evidence and exports. In the browser pick the finished clip from its teaser, advance to Editing and confirm another teaser's clip is refused. Use the complete synthetic board → kit/template → Codex conversation → Claude handoff → HappyWan → analysis history sequence. Run all restore matrix cases, the old-release rollback and checks for object hashes, complete or interrupted runs, protected outputs, no credentials or replay, remote omissions and zero provider traffic. Keep separate evidence for private operator verification after merge.

## Merge order

T1 → T2 → T3 → T4 → T5. Every merge needs exact-head human approval. Each task lands a runnable and recoverable increment. Ownership spans the state, service, UI and verification paths for each increment, and overlapping files are owned in sequence. T1 carries the importer and object/recovery boundary without also taking on template and browser work. The final reviewer replays the original user requirements against the integrated T5 build and confirms both hosted checks on that head. Keep listener, gateway and origin configuration in the approved dev contract. Private demo operation and future live provider activation have separate approvals.
