# 0004 — Editorial workspace for teaser production

- **Status:** draft
- **Ledger:** 0004
- **Author:** lead · **Date:** 2027-01-02
- **Autonomy:** e2e

## Problem and goals

Phase 1 captures and recovers concepts and sources. Give the producer a phone-usable board with saved status moves, a shared production kit and an editable teaser template on each concept. Let a synthetic editor continue from promotion into a streamed, multi-turn revision conversation, pass a selected revision between Codex and Claude fixtures, and request a HappyWan video fixture. Keep the visible conversation, revisions and observable run evidence together for review and analysis.

Start from the [product board and brand rules](../SPEC.md#4-board-and-release-model) and [Phase 1 access and recovery rules](0002-capture-and-archive.md). Item 0003 and [PR #5](https://github.com/pepperhorn/content-studio/pull/5) supply the concept source detail and must land before implementation. The private operations workspace supplies the two approved demo concepts and their production kit. Public development and CI use a synthetic kit and synthetic concepts.

## Non-goals

Live model calls, final teaser assembly, generalized brand editing, campaigns and publication automation are later work. The synthetic rehearsal exercises release evidence locally. Manual skips, status waivers, and reopening a scheduled or delivered release belong to the later release workflow. Blocked transitions report their cause without moving the card. Cancellation and failure belong to the run status in this item.

## Board and status

Show **Idea**, **Pre-production**, **Production**, **Editing**, **Scheduled**, and **Done**. Concepts and required teaser deliverables have separate cards and histories. An editor can create one teaser deliverable per concept with **Add teaser**, choosing a workspace kit version. The action creates the deliverable and working template in one transaction and is idempotent. Existing and newly promoted concepts start in Idea. Restore keeps any existing teaser and history; earlier records without these fields start in Idea with the option to add a teaser.

Use the same move operation for drag-and-drop with pointer or touch and an accessible **Move to** control for touch and keyboard. Owners and editors move cards. Viewers can inspect the board and move history. Each move atomically saves the status, previous status, actor, time, reason or evidence, and a new board revision. A stale revision or unmet gate leaves the saved position unchanged and explains why. Use a separate board revision from the capture-promotion revision.

| Move | Required evidence and control |
| --- | --- |
| Idea → Pre-production | An owner or editor uses the concept form to select a current owner or editor as the responsible person and save an audience and brief. The teaser inherits the concept brief unless an editor saves a teaser brief. |
| Pre-production → Production | The editor completes the pinned template's required source selections, including the photo credit, and records the input checklist. A workspace owner records clearance and permitted use for each required asset with its rights source and expiry when applicable. An incomplete, expired or restricted asset blocks the move. |
| Production → Editing | The editor links a saved draft revision or an approved working artifact. |
| Editing → Scheduled | A human owner records approval of the exact release revision. The required output also has an accepted future schedule receipt from the local fixture seed. |
| Scheduled → Done | The required output has matching delivery evidence. The local fixture seed can supply a labeled confirmation for the scheduled revision. |

Allow adjacent forward moves. An editor may move one step back within Idea through Editing with a reason. The parent concept moves by an explicit editor action. It reaches Scheduled or Done only when the required teaser's evidence meets the [parent rules](../SPEC.md#4-board-and-release-model) and the parent passes its gate. A local plan is visible with its own label, short of a schedule receipt.

Only a local operator can seed release evidence, and the server accepts it solely for Synthetic records in a synthetic workspace. Synthetic evidence is rejected on import into a private workspace and at move time. The two private demo concepts can use Idea through Editing. Their release columns remain visible for inspection.

## Shared kit, media and template

A workspace owner imports a versioned kit with the local operator CLI from a private file manifest and approved local files. Validate every file, class, size, reference, rights record and workspace association before publishing the version. Reuse workspace-scoped verified object storage. Show each asset's source, attribution, permitted use, clearance and expiry. Separate reference-only assets from assets cleared for reuse. A version contains the recipe, shot order and safe areas, palette and typography, and reference-video, sting and backing-track entries. The authorized concept view shows the metadata and an authenticated download for each permitted file, including the reference video. Use the existing 64 MiB per-file limit and check the current access and classification on each download. Keep private media paths and bytes in authorized local storage. The clean-checkout seed installs one public-safe kit with synthetic media shared by two concepts in the same synthetic workspace.

The kit version pins the recipe and its field schema. Each teaser has its own saved template revision with these fields:

| Field group | Values and review requirements |
| --- | --- |
| Identity and offer | Title and lineup labels, an HTTP(S) destination, and price in currency and integer minor units. |
| Editorial | Question, answer and supporting line, with two distinct source references for the trivia. |
| Photo and parts | One authorized image reference with credit, plus ordered part references within the workspace. |
| Shot plan | Eight indexed shot entries with part reference, distinct rehearsal mark, and a camera start and end framing value. Shot timing and visual defaults come from the pinned recipe. |

Cap short text at 512 UTF-8 bytes per field, saved reference URLs at 4 KiB, and draft free text at 64 KiB. Save partial work with missing fields labeled. Review checks completeness, rights and the destination and price fields. Persist draft values even if review or a move is blocked. Owners or editors choose an updated version through a displayed diff. Copy compatible named values, preserve the prior revision, and flag removed, renamed or invalid values for attention. The other concept keeps its own pinned kit and values. Use the private recipe's assembly timing and visual defaults when its operator imports it. A synthetic fixture supplies distinct, runnable example values.

## Revision conversation and handoff

After promotion, offer **Start revision conversation** from the promotion receipt and concept detail. Open the workspace-scoped conversation for that concept. Keep a persisted multi-turn thread across visits. An editor selects one or more synthetic captures and either seeds a Markdown draft with those notes or opens a saved teaser template revision. The editor supplies the first instruction and can submit follow-up turns. Each user turn starts a streamed synthetic proposal against the selected base. Preserve the selected source IDs and scope.

A proposal targets Markdown body text or named template text fields for trivia. An accept action by a human owner or editor creates a new revision from the proposed text only if the base still matches. Its parent and source links remain available. The revision captures the original proposal and the decision. A reject action records the reason without editing the draft. Asset rights, source attachments, kit adoption, price, schedule, role, and status are independent explicit human operations.

An editor can hand a completed proposal or an accepted revision to the other text adapter. Preview the target model, selected revision, pinned input hashes and kit version, and selected visible turns before starting. Execute the exact previewed input or request a new preview. Keep the predecessor run ID. Reusing a request key with identical input returns the same run; changed input with that key conflicts. Reusing a stale document revision requires refreshing before acceptance.

Available revision adapters are deterministic Codex and Claude fixtures. Text and video share queued, running, succeeded, failed, cancelled and interrupted states. Show partial output as draft evidence. Accept only complete successful proposals. An owner or editor can cancel active work and retry a failed or interrupted run as a new linked attempt. Reconnecting the browser uses a durable event sequence. A worker restart reconciles from durable state and either finishes once or records interruption. Apply current membership and classification on each stream read and at execution; revocation closes access.

## HappyWan fixture and run evidence

From a completed synthetic text revision, select a template shot and review its pinned brief. The brief contains the shot index, prompt, ordered permitted input references and hashes, selected revision, kit version, aspect ratio and requested duration. The HappyWan fixture accepts a whole number of seconds from 2 through 45 and returns a labeled silent placeholder video under the file cap. Show the job status and authenticated result download in the same concept history. [Alibaba Cloud Token Plan](https://www.alibabacloud.com/help/en/model-studio/token-plan-video-generation) defines the `happywan` asynchronous job and duration range. The pinned template governs timing for eventual assembly.

Record versioned, ordered events with a sequence, timestamp, workspace, actor, conversation and run IDs, parent run or revision, adapter and fixture version, approved or selected input IDs and hashes, visible output or artifact reference, state, redacted error and decision, and synthetic usage and cost labels. Preserve visible chat, complete proposals and visible partial results from failed or cancelled runs. Tool evidence uses an explicit redacted event schema. Store no hidden reasoning, internal instructions, credentials or unrelated data. Replay is read-only. Authorized analysis export uses documented JSON or NDJSON with version and order. Keep records for the life of the workspace within its operator-approved retention. Workspace disposal and live retention enforcement remain operator work.

## Permissions, privacy and recovery

| Action | Credential and role |
| --- | --- |
| Read board, move history, concept and permitted kit media | A current human workspace session with a read role. |
| Move, edit, create teaser, publish a template revision, adopt a kit version | A current human owner or editor session. |
| Start, hand off, retry, or cancel a fixture run; accept or reject a text proposal; inspect or export its conversation and trace | A current human owner or editor session. |
| Record permitted asset use and review disposition | A current human owner session within that workspace. Synthetic release fixtures use the operator path below. |
| Import a kit or seed synthetic release evidence | The local CLI using the workspace owner's operator grant. Accept release evidence only in the synthetic workspace. |

New user actions use the existing session-backed web service and documented REST interface. Service grants receive none of these new actions. CLI and MCP parity for new editorial actions are later work; kit import and fixture provisioning use the local operator CLI described above.

Enable fixture actions only for concepts classified Synthetic in a synthetic workspace. Each selected input and generated record, including the kit link, revision, chat, run, trace and artifact, carries the strictest linked classification. Validate it at request time, before queued work and publication of a result, and during active stream reads. Changed or disabled inputs close an active stream and stop queued work. Private demo kit and board work uses Local Only and its approved assets. No provider network traffic is part of this item's verifier, even for synthetic content.

Extend local snapshots and encrypted SQLite backups with editorial versions, statuses, event history, rights and original files referenced by the kit and results. The remote archive projection sends only the previously supported eligible fields. Omit all new editorial collections and any extension fields in the remote projection and count omissions by type and reason without IDs. Use a local B2 double to verify the boundary.

Restore new packs and backups into a fresh directory with sends disabled, intake off and credentials absent. System-owned in-flight fixture runs restore to interrupted and require an explicit new run. Preserve historical events and references. Restore earlier supported Phase 1 packs and backups, validate them against their original format, and upgrade only the verified destination. Verify an upgraded copy and a rehearsal restoring the pre-upgrade backup with the earlier release. Work against clean and populated dev fixtures rather than changing a production directory.

## Scope and sequencing

Reuse the existing application service, SQLite, session policy and worker lease mechanisms. Keep existing phase checks required. Expected tripwires are local schema and migration changes, new action permissions and REST operations, archive format and restore changes, and authenticated dev preview access. Progress in separately testable increments through the board, kit and template, conversation and handoff, and HappyWan fixture. Each increment that creates durable data also handles its export and recovery. The plan orders the exact tasks and final integration check.

Implementation proof uses a loopback mobile browser viewport and synthetic data. Private hands-on review uses an operator-approved development origin, allowed classes, retention and the appropriate session role. Any change beyond an already authorized origin or role requires an explicit decision. Each merge requires exact-head human approval.

## Acceptance criteria

- [ ] **AC1 · Board.** A viewer sees all six columns, the concept and teaser cards and saved history. An editor moves and reloads using pointer drag, touch drag and the keyboard-accessible control. The server denies a stale or unauthorized move, an unmet rights or input gate, an unsupported transition and fixture release evidence on a private record. Labeled synthetic evidence advances the teaser and then allows the parent move.
- [ ] **AC2 · Kit.** Two concepts in one synthetic workspace open the same kit and retrieve an authorized synthetic reference video and the other asset entries. Import a new kit version, inspect and adopt it on one concept, edit and reopen its template, check a missing or expired input, and verify the other's values and pinned version. Cross-workspace media access is denied.
- [ ] **AC3 · Conversation.** Promote a capture, seed a draft, start a Codex fixture proposal and submit a second user turn. Reload or reconnect mid-stream and verify ordered, deduplicated chat, then hand selected context and a completed proposal to Claude and accept the result as a new revision. Preserve earlier revisions and the current draft after rejection or stale acceptance. Test duplicate and changed requests, and access revocation during a run.
- [ ] **AC4 · Video.** Submit a versioned synthetic HappyWan shot brief, follow the job to an authorized downloadable placeholder, and verify an invalid duration, cancel and failure with a linked retry. Denied workspace, class and grants produce zero adapter work. Provider sends remain zero.
- [ ] **AC5 · Analysis and restore.** Export ordered visible chat and redacted event evidence. Verify that a synthetic secret marker is absent from traces, logs and exports, and that restricted new data is absent from all remote projection inputs. Restore new and Phase 1 archives and backups, verify hashes, statuses, pins, chat and revision ancestry, and confirm access grants and in-flight execution are absent. Rehearse compatibility and pre-upgrade rollback in disposable directories.
- [ ] **AC6 · Hands-on proof.** In a clean synthetic loopback preview complete board → kit → streamed revision → model handoff → video fixture → analysis history with both hosted checks passing. After the pre-merge proof and merge, separately record operator approval and verify that both authorized private demo concepts show their correct board, shared production kit, reference downloads and separate teaser templates. Use synthetic concepts for model runs.

## Deferred provider decisions

Choose a permitted live subscription or API route, region, policy, budget and credentials when activating providers. Alibaba's [Token Plan Personal Edition scope](https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview#important-information-before-subscribing) permits interactive supported tools and excludes custom application backends. A Studio backend needs an expressly permitted provider route. A tool-mediated manual handoff would need its own approval and evidence.
