# Content Studio implementation plan

Planning handoff for T3 Code. Read [the specification](SPEC.md) first. No repository creation, license choice, deployment, production access, media transfer, provider spend or publication is part of this handoff.

## Repository decisions for the next session

Suggested names are provisional. Confirm ownership, name availability, visibility and license in T3 Code before creating or publishing repositories.

| Proposed repository | Intended contents | Exclusions |
| --- | --- | --- |
| content-studio, public | Reusable app and worker, domain services, adapter contracts, migration and OpenAPI schemas, CLI, MCP, documentation, generic deployment examples, synthetic fixtures | Real identities, project history, infrastructure details, live account IDs, private branding, operational prompts and data |
| content-studio-ops, private | Pinned application version, deployment overlays, workspace and role mappings, configuration templates, approved brand source documents, adapter capability records, retention policy, backup and recovery runbooks | Secret values, tokens, raw media, production databases, real job logs and archive objects |

Keep private configuration outside the public Git history from the first commit. Use secret-manager references and distinct private storage per workspace. Never fork production data into tests. Public contributor guidance should require synthetic fixtures, a single authorization path, upstream policy enforcement, contract tests and explicit approval for live changes. Choose a license separately after review.

Suggested public layout:

```text
apps/web/                  Astro SSR routes, PWA and editor
apps/worker/               durable job execution and reconciliation
packages/core/             domain, policy and use cases
packages/db/               Drizzle schema, migrations and query layer
packages/contracts/        REST, OpenAPI, events and archive schemas
packages/adapters/         storage, identity, providers and destinations
packages/cli/               command client
packages/mcp/               tools and outbound bridge
tests/fixtures/             synthetic media, events and provider doubles
docs/                       specification, decisions, runbooks and tests
```

## Delivery sequence

Each phase ends with an independently testable demonstration. Ship behind disabled-by-default integration switches. Advance only after the listed checks pass. Prefer completing the first end-to-end editorial loop before broadening provider coverage.

### 0. Verify the constraints

- Check Astro 7, Node SSR adapter, Drizzle, SQLite driver, WAL and FTS5 compatibility in a disposable spike. Pin compatible versions and document gaps before substituting components.
- Inventory the pinned VideoFlow version and its documented REST schemas, scoped authentication and policy responses. Record which Postiz, CMS and newsletter operations are actually supported. Use sanitized contract fixtures. No live upgrade.
- Define the workspace access matrix, sensitivity classes, content rights, allowable remote destinations, cost limits, retention, backup targets and recovery objectives privately. Keep remote transfers disabled until these are set.

**Exit** — a synthetic local smoke test renders an authenticated SSR page, writes and searches an isolated record, runs a worker and rejects an untrusted identity. The capability matrix identifies unknowns and manual fallbacks.

### 1. Build a secure capture and archive slice

- Bootstrap reproducible setup, lint, typecheck, migrations, integration tests, CI, dependency checks and secret scanning. Implement one service path for UI, REST, CLI and MCP. Add workspace checks, role grants, scoped tokens, audit, outbox, queue leases and a fake provider.
- Build text and audio capture, resumable uploads, inbox triage, concept promotion and the board. Stream to a local object store first. Add private B2 through the same contract for permitted content.
- Build an Android installable share target and offline staging. Add manifest generation, a verifier, restore tooling and a consistent database backup procedure.

**Exit** — capture a synthetic memo offline, restart, reconnect and replay twice. Obtain one verified original, one inbox record and one promoted concept. A second workspace sees no record or search hit. Restore the snapshot into a clean instance with no provider calls.

### 2. Deliver the first editorial loop

- Add timed transcription, speaker labels, playback seek, immutable revisions, comparisons, citations, research evidence, visible run records and proposal review.
- Implement intervention levels independently of script formats. Add self-recorded takes, channel defaults and a campaign with related deliverables. Introduce budget reservations and explicit external-send approval before enabling any provider.
- Export a manual newsletter package with assets, metadata and a release checklist.

**Exit** — demonstrate a memo becoming a reviewed script, recorded take, newsletter draft and social copy. Verify that a revised quotation can be traced to the original time span. Restore an earlier version without losing edits. A denied transfer leaves the provider call count at zero.

**First useful release** — phases 0–2 support capture through editorial handoff without requiring a video editor, voice clone or live publisher.

### 3. Add brand and agent controls

- Implement the three brand documents, inheritance, asset and reference library, variant comparison, recipe and editable-template storage, rights expiry and pinned manifests.
- Complete REST, CLI and MCP parity, stream replay, cancellable jobs, cost reports and approval inbox. Add optional identity adapters and a revocable outbound bridge after local policy tests pass.
- Add opt-in voice preview with a fake first, then an authorized ElevenLabs adapter. Keep training and final commercial use outside a draft grant.

**Exit** — generate two synthetic variants, promote one to a recipe and reusable asset and change the channel defaults. The old package retains its approved version. A revoked reference, expired voice consent, changed destination or stale approval blocks execution. A service token cannot approve a job.

### 4. Integrate VideoFlow incrementally

- Start with read-only project association and permitted metadata. Implement brief previews, approved project handoff, transcript references, format selection, edit-plan proposals, render tracking and cutdown mapping in capability order.
- Test recorded contracts against fakes, then a separately authorized staging instance with synthetic non-sensitive footage. Keep the live version pinned and all write capabilities off by default.

**Exit** — a synthetic panel produces a long-form deliverable and two short cutdown references. Simulate remote revision drift, missing capabilities and a lost response. No duplicate project is created. For child-restricted, local-only, no-view and unknown-policy fixtures, assert zero forbidden reads, previews, cloud copies and provider sends.

### 5. Coordinate and reconcile publication

- Add campaign dependency validation, time-zone-aware release previews, immutable approval packages and per-destination receipts. Start in dry-run mode. Add Postiz and CMS adapters with verified event handling or bounded polling.
- Support cancellation, rescheduling, partial failures and manual evidence for Substack. Activate any future automatic newsletter integration only after validating its supported interface and permissions.

**Exit** — move an anchor across a daylight-saving change, preview the adjusted releases and approve the revision. Simulate timeout after remote acceptance, duplicate events and one failed destination. Reconciliation produces one submission per intended release. The parent stays open until all required outputs have evidence.

### 6. Harden and pilot

- Exercise restore, retention and deletion, token rotation, lost-device handling, migration rollback, disk pressure, worker crashes and remote outage recovery. Monitor queue age, blocked jobs, archive lag, restore health, provider failures and reserved versus actual spend without exposing content.
- Pilot one workspace with synthetic content first. Progress to approved real capture, then read-only integrations, then one narrowly authorized write at a time. Confirm policy and recovery independently before adding each workspace.

**Exit** — operator signs off on restore evidence, audit completeness, measured recovery time, device behavior, isolation tests and the exact live capabilities enabled. Any unresolved safety or duplicate-send failure blocks rollout.

## Automated acceptance matrix

| Test | Required assertion |
| --- | --- |
| Authorization parity | The same actor receives equivalent denials through UI, REST, MCP, CLI and delayed execution, including after revocation. |
| Isolation | Foreign IDs cannot reveal records, snippets, counts, blobs, jobs, events, signed links or export metadata. |
| Input handling | Malicious markup, redirect to an internal host, oversized media and a source asking an agent to publish are rejected or isolated. |
| Concurrency | Simultaneous edits produce an explicit conflict. Two workers cannot spend the same reservation or advance a stale lease. |
| Archive integrity | A missing blob, unsafe path, bad checksum or interrupted export never becomes a valid current snapshot. Restore respects tombstones. |
| Editorial provenance | All intervention and script combinations preserve the original, speaker and time links, citations, revisions and reviewed decisions. |
| Media policy | A more restrictive upstream decision invalidates queued work and blocks derivatives, remote gateways and exports where required. |
| Publication | A schedule, export, queued job or unsigned callback cannot mark an item Done. Replayed receipts are harmless. |
| Privacy | Synthetic secret markers and restricted content never appear in logs, tool traces, provider payloads or unauthorized manifests. |
| Portability | A reader can reconstruct approved text, supporting evidence and permitted assets from a manifest without Studio or direct database access. |

## Recovery and release discipline

Before a migration, verify a consistent backup and record the current app version and queue position. Prefer additive migrations and a documented compatibility window. For rollback, disable outgoing actions, pause workers, preserve evidence, revert compatible code or restore a verified snapshot into isolation, then reconcile all remote receipts and unsettled charges before replay. Never roll back another service as part of Studio recovery.

For the first implementation change, limit scope to the phase 0 spike, a synthetic two-workspace fixture, the initial decision record and reproducible commands. Maintain a running checklist of completed tests, observed limitations and remaining manual gates. None of the acceptance tests above has been executed as part of this planning work.
