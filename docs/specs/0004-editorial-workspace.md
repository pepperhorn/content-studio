# 0004 — Editorial workspace for teaser production

- **Status:** approved
- **Ledger:** 0004
- **Author:** lead · **Date:** 2027-01-02
- **Autonomy:** e2e

## Problem and goals

Phase 1 captures and recovers concepts and sources. Give the producer a phone-usable board with saved status moves, a shared production kit and an editable teaser template on each concept. Let a synthetic editor continue from promotion into a streamed, multi-turn revision conversation, pass a selected revision between Codex and Claude fixtures, and request a HappyWan video fixture. Keep the visible conversation, revisions and observable run evidence together for review and analysis.

Start from the [product board and brand rules](../SPEC.md#4-board-and-release-model) and [Phase 1 access and recovery rules](0002-capture-and-archive.md). Item 0003 and [PR #5](https://github.com/pepperhorn/content-studio/pull/5) supply the concept source detail and must land before implementation. The private operations workspace supplies the two approved demo concepts and their production kit. Public development and CI use a synthetic kit and synthetic concepts.

## Non-goals

Live model calls, final teaser assembly, generalized brand editing, campaigns and publication automation are later work. The synthetic rehearsal exercises release evidence locally. Manual skips, status waivers, and reopening a scheduled or delivered release belong to the later release workflow. Blocked transitions report their cause without moving the card. Cancellation and failure belong to the run status in this item.

## Board and status

Show **Idea**, **Pre-production**, **Production**, **Editing**, **Scheduled**, and **Done**. Concepts and required teaser deliverables have separate cards and histories. An editor can create one teaser deliverable per concept with **Add teaser**, choosing a workspace kit version. This idempotent action creates the deliverable in Idea with its working template in one transaction. Existing and newly promoted concepts start in Idea. Restore keeps existing teaser records and history. Earlier records without these fields start in Idea with the option to add a teaser.

Use the same move operation for drag-and-drop with pointer or touch and an accessible **Move to** control for touch and keyboard. Owners and editors move cards. Viewers can inspect the board and move history. Each move atomically saves the status, previous status, actor, time, reason or evidence, and a new board revision. A stale revision or unmet gate leaves the saved position unchanged and explains why. Use a separate board revision from the capture-promotion revision.

| Teaser move | Required evidence and control |
| --- | --- |
| Idea → Pre-production | The concept has a responsible workspace owner or editor, a saved audience, and a brief. A teaser inherits the audience and brief or an editor saves its own. |
| Pre-production → Production | Studio computes the input checklist from selections in the current template. Each required asset has current clearance and each required selection and credit is present. Show unmet checklist entries to the editor. |
| Production → Editing | The editor links a saved template or Markdown revision for this teaser or its concept, or a successful fixture video for this teaser. |
| Editing → Scheduled | A human owner has approved the complete release revision. The local fixture seed supplies an accepted future schedule receipt for that revision. |
| Scheduled → Done | The local fixture seed supplies a labeled delivery confirmation for the scheduled revision. |

A concept moves from Idea to Pre-production after an owner or editor uses the concept form to select a current owner or editor and save the audience and brief. Every later parent move requires its linked teaser to have reached at least the target column. A concept without a teaser can advance as far as Pre-production. Adding a teaser there creates it in Idea and keeps the parent in Pre-production. Further parent moves wait for the teaser to reach the target column. Editors move the parent explicitly and follow the [parent release rules](../SPEC.md#4-board-and-release-model).

For the single required teaser in this item, the teaser may reach Done before its parent reaches Scheduled. As an exception to the parent Scheduled rule in §4, a Done teaser satisfies that gate when it has a recorded schedule acceptance and delivery confirmation for the same approved release revision and meets the current rights checks. The editor moves the parent from Editing to Scheduled using that evidence, then makes a separate move to Done using the confirmed delivery. Both moves record the evidence and actor in the parent history.

Allow adjacent forward moves and recheck current rights each time. An editor can move back one step within Idea through Editing with a reason. Move the parent back first if moving a teaser back would leave its parent ahead. A release revision is one immutable saved teaser template revision with its pinned kit and source selections. The owner reviews completeness, destination, price and rights and approves that exact revision in a human session. A new template revision, kit adoption or loss of clearance invalidates approval for a future move. Receipts stay linked to their recorded revisions. A Scheduled or Done fixture teaser keeps its pinned revision. Template edits, kit adoption and proposal acceptance require the later reopen flow. A local plan carries its own label and leaves the release stage unchanged.

Only a local operator can seed release evidence, and the server accepts it solely for Synthetic records in a synthetic workspace. Synthetic evidence is rejected on import into a private workspace and at move time. The two private demo concepts can use Idea through Editing. Their release columns remain visible for inspection.

## Shared kit, media and template

A workspace owner imports a versioned kit with the local operator CLI from a private file manifest and approved local files. Validate every file, class, size, reference, rights record and workspace association before publishing the version. Reuse workspace-scoped verified object storage. Show each asset's source, attribution, permitted use, clearance and expiry. A version contains the recipe, shot order and safe areas, the palette and typography, and reference-video, sting and backing-track entries. The authorized concept view shows asset metadata and an authenticated download for each file with current permission for that use, including the reference video. Reference-only assets with permission for local review can be downloaded for that purpose. An expired or revoked asset shows its metadata with download unavailable. Use the existing 64 MiB per-file limit and check current access, class and clearance on each editorial download. Keep private media paths and bytes in authorized local storage. The clean-checkout seed installs one public-safe kit with synthetic media shared by two concepts in the same synthetic workspace.

The kit version pins the recipe and its field schema. Each teaser has its own saved template revision with these fields:

| Field group | Values and review requirements |
| --- | --- |
| Identity and offer | Title and lineup labels, an HTTP(S) destination, and price in currency and integer minor units. |
| Editorial | Question, answer and supporting line, with two distinct HTTP(S) references or linked captures for the trivia. |
| Photo and parts | One image with credit and ordered part files. Select an asset in the pinned kit or an attachment on a capture linked to this concept in the same workspace. |
| Shot plan | Eight indexed shot entries with part reference, distinct rehearsal mark, and a camera start and end framing value. Shot timing and visual defaults come from the pinned recipe. |

Cap short text at 512 UTF-8 bytes per field, saved reference URLs at 4 KiB, and draft free text at 64 KiB. Save partial work with missing fields labeled. Required production clearance covers the selected photo, every part used by a shot, and each kit media entry marked required for production in the recipe. Reference-only entries can be used for review. A workspace owner records each selected asset's approved use, rights source and applicable expiry. Local Only permits the authorized local workflow. A rights restriction means an asset lacks current clearance for the intended use. Check remote eligibility independently.

Review checks completeness, rights and the destination and price fields. Persist draft values if review or a move is blocked. Owners or editors choose an updated version through a displayed diff. Copy compatible named values, preserve the prior revision, and flag removed, renamed or invalid values for attention. The other concept keeps its own pinned kit and values. Use the private recipe's assembly timing and visual defaults when its operator imports it. A synthetic fixture supplies distinct, runnable example values.

## Revision conversation and handoff

After promotion, offer **Start revision conversation** from the promotion receipt and concept detail. Open the workspace-scoped conversation for that concept. Keep a persisted multi-turn thread across visits. An editor selects one or more synthetic captures and either seeds a Markdown draft with those notes or opens a saved teaser template revision. The editor supplies the first instruction and can submit follow-up turns. Each user turn starts a streamed synthetic proposal against the selected base. Preserve the selected source IDs and scope.

A proposal targets Markdown body text or named template text fields for trivia. An accept action by a human owner or editor creates a new revision from the proposed text only if the base still matches. Its parent and source links remain available. The revision captures the original proposal and the decision. A reject action records the reason without editing the draft. Asset rights, source attachments, kit adoption, price, schedule, role, and status are independent explicit human operations.

An editor can hand a completed proposal or an accepted revision to the other text adapter. Preview the target model, selected revision, pinned input hashes and kit version, and selected visible turns before starting. Execute the exact previewed input or request a new preview. Keep the predecessor run ID. Reusing a request key with identical input returns the same run; changed input with that key conflicts. Reusing a stale document revision requires refreshing before acceptance.

Available revision adapters are deterministic Codex and Claude fixtures. Text and video share queued, running, succeeded, failed, cancelled and interrupted states. Show partial output as draft evidence. Accept only complete successful proposals. An owner or editor can cancel active work and retry a failed or interrupted run as a new linked attempt. Reconnecting the browser uses a durable event sequence. A worker restart reconciles from durable state and either finishes once or records interruption. Apply current membership and classification on each stream read and at execution; revocation closes access.

## HappyWan fixture and run evidence

From a completed synthetic text revision, select a template shot and review its pinned brief. The brief contains the shot index, prompt, ordered permitted input references and hashes, selected revision, kit version, aspect ratio and requested duration. The HappyWan fixture accepts a whole number of seconds from 2 through 45 and returns a labeled silent placeholder video under the file cap. The receipt records the requested duration and the placeholder's actual duration separately. Show the job status and authenticated result download in the same concept history. [Alibaba Cloud Token Plan](https://www.alibabacloud.com/help/en/model-studio/token-plan-video-generation) defines the `happywan` asynchronous job and duration range. The pinned template governs timing for eventual assembly.

Record versioned, ordered events with a sequence, timestamp, workspace, actor, conversation and run IDs, parent run or revision, adapter and fixture version, approved or selected input IDs and hashes, visible output or artifact reference, state, redacted error and decision, and synthetic usage and cost labels. Preserve visible chat, complete proposals and visible partial results from failed or cancelled runs. Tool evidence uses an explicit redacted event schema. Store no hidden reasoning, internal instructions, credentials or unrelated data. Replay is read-only. Authorized analysis export uses documented JSON or NDJSON with version and order. Keep records for the life of the workspace within its operator-approved retention. Workspace disposal and live retention enforcement remain operator work.

## Permissions, privacy and recovery

| Action | Credential and role |
| --- | --- |
| Read board, move history, concept and permitted kit media | A current human workspace session with a read role. |
| Move, edit, create teaser, save a template revision, adopt a kit version | A current human owner or editor session. |
| Start, hand off, retry, or cancel a fixture run; accept or reject a text proposal; inspect or export its conversation and trace | A current human owner or editor session. |
| Record permitted asset use and rights disposition | A current human owner session within that workspace. |
| Approve the exact teaser release revision | A current human workspace owner session. Check template completeness, destination, price and current asset clearance. Record the revision, actor and time. |
| Import a kit or seed synthetic release evidence | The local CLI using the workspace owner's operator grant. Accept release evidence only in the synthetic workspace. |

New user actions use the existing session-backed web service and documented REST interface. Service grants receive none of these new actions. CLI and MCP parity for new editorial actions are later work; kit import and fixture provisioning use the local operator CLI described above.

Enable fixture actions only for concepts classified Synthetic in a synthetic workspace. Each selected input and generated record, including the kit link, revision, chat, run, trace and artifact, carries the strictest linked classification. Validate permissions, classification and clearance at request time, before executing queued work and publishing a result, and during active stream reads. If a run loses eligibility, close the affected stream, stop queued or running work, and record one interrupted terminal event. Discard any late result from that attempt. A newer draft or template revision leaves an otherwise authorized run attached to its pinned input and makes acceptance against the outdated base conflict. Private demo kit and board work uses Local Only and its approved assets. The verifier checks for zero provider traffic, including on synthetic runs.

Extend local snapshots and encrypted SQLite backups with editorial versions, statuses, event history, rights and original files referenced by the kit and results. The remote archive projection sends only the previously supported eligible fields. Omit all new editorial collections and any extension fields in the remote projection and count omissions by type and reason without IDs. Use a local B2 double to verify the boundary.

Restore new packs and backups into a fresh directory with sends disabled, intake off and credentials absent. System-owned in-flight fixture runs restore to interrupted and require an explicit new run. Preserve historical events and references. Restore earlier supported Phase 1 packs and backups, validate them against their original format, and upgrade only the verified destination. Verify an upgraded copy and a rehearsal restoring the pre-upgrade backup with the earlier release. Work against clean and populated dev fixtures rather than changing a production directory.

## Scope and sequencing

Reuse the existing application service, SQLite, session policy and worker lease mechanisms. Keep existing phase checks required. Expected tripwires are local schema and migration changes, new action permissions and REST operations, and archive format and restore changes. Progress in separately testable increments through the board, kit and template, conversation and handoff, and HappyWan fixture. Each increment that creates durable data also handles its export and recovery. The plan schedules kit and template storage before any board gates that depend on it.

Implementation proof uses a mobile viewport on the development host's loopback preview with synthetic data. The operator performs private editor checks on that loopback with an authorized session, classes and retention. The already approved private viewer route can display the read-only views it permits. This item ships with the existing listener, gateway and origin configuration. Any new remote editor route needs a separately approved access contract. Each merge requires exact-head human approval.

## Acceptance criteria

- [ ] **AC1 · Board.** A viewer sees all six columns, the concept and teaser cards and saved history. An editor moves cards by pointer drag, touch drag and the keyboard-accessible **Move to** control, then reloads and checks status and history. Verify denial for viewer and cross-workspace moves, stale board revisions, skipped columns and unsupported moves. Check that a parent without a teaser stops at Pre-production, that **Add teaser** creates an Idea card there, and that later parent moves wait for the teaser to reach the target column.
  - Check each gate independently. Missing responsible person, audience or brief blocks Pre-production. A missing required selection, credit or current clearance blocks Production. A revision or clip unrelated to the teaser and its concept blocks Editing. Missing approval or an approval attempt by an editor blocks Scheduled. Adopting a new kit or losing clearance invalidates the earlier approval. Synthetic evidence is rejected for a private record on import and at move time. Valid owner approval and the required synthetic receipts advance the teaser and permit the corresponding parent moves.
  - With the parent still in Editing, move its required synthetic teaser through Scheduled to Done. The editor then moves the parent to Scheduled and Done separately. The parent history shows the actor and the evidence for each move. Reject the parent's Scheduled move if the teaser's schedule acceptance is missing or the receipts refer to different release revisions.
- [ ] **AC2 · Kit.** Two concepts in one synthetic workspace open the same kit and retrieve an authorized synthetic reference video and the other asset entries. Import a new kit version, inspect and adopt it on one concept, edit and reopen its template, and verify the other's values and pinned version. A missing required input is shown in the template and blocks the applicable move. Check that a reference-only file with review permission is downloadable for review and ineligible for production. An expired file and a cross-workspace file are unavailable to download.
- [ ] **AC3 · Conversation.** Promote a capture, seed a draft, start a Codex fixture proposal and submit a second user turn. Reload or reconnect mid-stream and verify ordered, deduplicated chat, then hand selected context and a completed proposal to Claude and accept the result as a new revision. While a run is active, save a newer draft and verify the run retains its pinned input and acceptance conflicts. Stale acceptance and rejection preserve prior revisions and the current draft. Restart the worker mid-run and verify exactly one terminal state. Retry an interrupted run as a linked run and cancel a separate text run. Test duplicate and changed requests. Revoke access during a run and verify the stream closes, the run records one interruption, and a late result is unavailable.
- [ ] **AC4 · Video.** Submit a versioned synthetic HappyWan shot brief, follow the job to an authorized downloadable placeholder, and verify an invalid duration, cancel and failure with a linked retry. Denied workspace, class and grants produce zero adapter work. Provider sends remain zero.
- [ ] **AC5 · Analysis and restore.** Export ordered visible chat and redacted event evidence. Inject a synthetic secret marker into a simulated adapter's credential field and verify its absence from traces, logs and exports. Verify that restricted new data is absent from all remote projection inputs. Restore new and Phase 1 archives and backups, verify hashes, statuses, pins, chat and revision ancestry, and confirm access grants and in-flight execution are absent. Rehearse compatibility and pre-upgrade rollback in disposable directories.
- [ ] **AC6 · Hands-on proof.** In a clean synthetic loopback preview complete board → kit → streamed revision → model handoff → video fixture → analysis history with both hosted checks passing. After the pre-merge proof and merge, separately record operator approval and verify that both authorized private demo concepts show their correct board, shared production kit, reference downloads and separate teaser templates. Use synthetic concepts for model runs.

## Deferred provider decisions

Choose a permitted live subscription or API route, region, policy, budget and credentials when activating providers. Alibaba's [Token Plan Personal Edition scope](https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview#important-information-before-subscribing) permits interactive supported tools and excludes custom application backends. A Studio backend needs an expressly permitted provider route. A tool-mediated manual handoff would need its own approval and evidence.
