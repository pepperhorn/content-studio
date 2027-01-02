# 0004 — Editorial workspace for teaser production

- **Status:** draft
- **Ledger:** 0004
- **Author:** lead · **Date:** 2027-01-02
- **Autonomy:** e2e

## Problem

Phase 1 can capture and recover a concept and its references. A producer still has to leave Studio to move work through production, find the shared brand materials, customize a teaser, or keep track of revisions made with different model assistants.

## Goals

Give the producer a phone-usable board with saved status moves, a shared production kit and an independent editable template on each concept. Let an editor stream proposed text revisions with a choice of synthetic Codex and Claude adapters, hand a specific revision to the other adapter, and request a synthetic Alibaba Cloud HappyWan video job. Keep the visible conversations, decisions and run evidence together for review and process analysis.

The hands-on milestone covers both approved PepperHorn concepts for board and kit work and two synthetic concepts for model work. The [product board and brand rules](../SPEC.md#4-board-and-release-model), [Phase 1 access and recovery rules](0002-capture-and-archive.md), and concept source view in PR #5 carry forward.

## Non-goals

Live provider activation and spend, final teaser rendering, campaign scheduling, automated publication and a general-purpose brand editor are later items. The first build exercises local fixtures and retains the template and the evidence needed for those later steps.

## User-visible behavior

### Board and status

- Show **Idea**, **Pre-production**, **Production**, **Editing**, **Scheduled**, and **Done**. Concepts and their teaser deliverables have separate cards and move histories. The first build supports one required teaser deliverable per concept. Open the appropriate record from its card. Editors and owners move cards by drag-and-drop or an accessible **Move to** control that works on touch and keyboard. Viewers can read the board and the move history.
- Store a move and its actor, time, prior status, new status, and applicable reason or evidence together. Apply both controls through one permission-checked operation with a revision precondition. An unavailable or stale move yields an explanation and leaves the visible card at its saved position.
- Apply the product's entry and exit rules. Advancing from Idea requires an owner, audience and brief. Entering Production requires the applicable rights and inputs. Entering Editing requires the relevant source assets or draft copy. Scheduled requires an accepted future schedule receipt. Done requires the appropriate publication or authorized delivery evidence. The concept's readiness follows required deliverables and its own approval history. Skips and waivers follow the product rules, with a recorded reason and applicable approval. The synthetic rehearsal supplies labeled fixture evidence for release gates. Saving a local plan leaves the card's release status unchanged.
- Existing concepts receive an explicit initial Idea status on upgrade. Preserve their current sources, classifications and revision behavior. The operator can advance each demo once its conditions are met.

### Shared kit and editable template

- Open the kit from either concept. Show the recipe, shot timing and safe areas, the palette and typography guide, the reference video, and the sting and backing-track entries. Make a locally available approved reference video usable through an authenticated file link. Display the source, attribution, intended use, and rights or review state of each asset. Imported references open on a deliberate user action.
- Version the shared kit and pin each concept's working template to a kit version. A new kit version applies to new work. An existing concept can inspect and explicitly adopt the updated version. Draft changes on one concept leave the other concept's template and pinned version intact.
- Start the editable template from the supplied 45.5-second, 1080 × 1920, 30 fps recipe. Show the running order and brand defaults alongside per-tune fields for title, trivia and its two supporting sources, photo and credit, part references, eight shot and rehearsal-mark selections, destination, lineup and starting price. Save and reopen partial work. Show missing rights and fields at review time. Approved values travel with future handoffs. Use operator-supplied brand colors, fonts, rights and prices, and display an unresolved field when its value is unavailable.

### Revisions, handoff and run history

- From a concept, start a streamed text proposal against a specific draft or template revision and selected context. Provide synthetic Codex and Claude choices. Show the user-visible messages and the run state as they arrive. The proposal can be accepted as a new revision, rejected with a recorded outcome, or handed to the other model with an explicit selection of visible context. Retain the old version and link each proposal and handoff to its inputs and predecessor.
- Show the proposed handoff input before starting it, including the target adapter, selected revision, brand version and selected context. A refresh or reconnect resumes the event stream from a saved sequence. A repeated request with the same identity returns the same run. Conflicting document edits remain visible for review and preserve the current accepted revision.
- Offer an explicit synthetic HappyWan video job from a selected revision and versioned shot brief. Show queued, running and terminal outcome, progress where available, and the returned fixture artifact or a clear failure. Link the video job to the same concept and run history. [Alibaba Cloud Token Plan](https://www.alibabacloud.com/help/en/model-studio/token-plan-video-generation) defines `happywan` as an asynchronous video model. Its 45-second maximum makes it a candidate for individual shots within the 45.5-second template assembly.
- Keep the visible chat, proposed and accepted revisions, ordered job and tool events, redacted request and result summaries, time, model, usage or cost, output references, and decisions. Replay these records in the workspace and export them in documented JSON or NDJSON for authorized analysis. Keep trace records scoped to the workspace, run, class and retention policy. Trace fields carry visible content and observable evidence only. Omit hidden reasoning, internal instructions and credentials.

## Constraints

- Reuse the existing application service, SQLite, workspace sessions, and worker mechanisms. Use structured typed operations, workspace filtering, optimistic writes, durable event cursors and bounded retry. Model adapters in this item execute against in-process synthetic fixtures. Test that provider sends remain zero across normal runs, retries, policy denial and restore.
- Owners and editors can move cards, edit eligible drafts and request fixture work. Validate all workspace, resource, actor and role joins server-side. Keep review and release evidence under the product's human approval boundary. Recheck permissions, classification, cancellation and pinned inputs before a queued action. Imported material supplies content for review, with no authority to select tools or send data.
- The private demos and their supplied assets remain Local Only. Use their catalog references, recipe and supplied media only through the approved private asset path. Give the two synthetic rehearsals their own fixture workspaces and placeholder media. Private operator approval covers workspace, role, rights, origin and retention before private data is loaded. Use an authenticated editor session for hands-on editing.
- Preserve workspace isolation, existing capture/replay receipts, concept links, and earlier archives. Version new records and carry the status history, kit versions, template revisions, chat, trace and artifact references through verified export and restore. Restore into an isolated directory with fresh grants and sends disabled. Provide a documented rollback path with a pre-upgrade backup.
- Expected tripwires are local schema and migration changes, action permission and API additions, archive format changes, recovery verification and private editor preview authorization. Keep both existing hosted checks required. Each merge needs exact-head human approval under the current repo policy.

## Acceptance criteria

- [ ] **AC1 · Board.** In a mobile viewer session see all six columns and the concept and teaser cards. In an authenticated editor session move cards by drag-and-drop and by **Move to**, then reload and check status and history. Show a denied transition with its evidence requirement, stale move rejection, and workspace isolation. Show when a required teaser's synthetic Scheduled and Done evidence permits the parent transition.
- [ ] **AC2 · Kit and template.** From each concept open the same pinned kit, inspect its palette, typography and approved reference media, and edit and reload that concept's teaser fields. Verify that the other concept retains its values. Present named blocked fields and an explicit kit-version update. In the approved private dev review, both PepperHorn concepts expose the supplied production materials.
- [ ] **AC3 · Stream and handoff.** A synthetic concept streams a Codex proposal, reloads or reconnects mid-run, hands the selected revision and context to Claude, and accepts the result as a new revision. Check distinct provider and input IDs, previous revisions, ordered and deduplicated visible messages, and unchanged inputs after a rejected proposal. Repeat a request to prove idempotency.
- [ ] **AC4 · HappyWan job.** From an exact synthetic revision and shot brief, request a HappyWan fixture job and follow status to its linked result. A failure or cancellation remains in the run history and has a terminal state. Ineligible workspace, role, class and source requests produce zero adapter work and no provider traffic.
- [ ] **AC5 · Recovery and analysis.** Export visible chat and redacted run evidence. From a clean restore verify counts, digests, timeline order, source links, statuses, brand and template pins and revision ancestry. Confirm credentials and hidden fields are absent. Run migration and restore against existing Phase 1 data and archives. Compare encrypted backup and restored access policy.
- [ ] **AC6 · First hands-on build.** Start from a clean development checkout and run the full board → kit → text revision → handoff → video fixture → analysis history journey as an editor. Demonstrate the two private demos' board and kit views and the two synthetic concepts' model actions. Run both hosted suites and the corresponding focused browser and service tests.

## Open questions

Live subscription account, region, credentials, budget, allowed payloads and retention terms belong to the later provider-activation item.
