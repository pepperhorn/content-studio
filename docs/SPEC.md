# Content Studio specification

Proposed v1 contract. The examples describe intended behavior. Verify provider and upstream capabilities against the selected release before enabling an adapter.

## 1. Product and ownership

A creator captures a thought once, develops it with collaborators and agents, records or edits the work and coordinates releases. Every published item can be traced back to its approved text, assets, sources, consent and destination receipt. An editor can recover the material without a running application.

| Authority | Owns | Boundary |
| --- | --- | --- |
| Studio | Workspace membership, inbox, editorial revisions, concepts, deliverables, campaign dependencies, approvals, jobs and release intent | Local SQLite is the transactional authority. Only the domain service writes it. |
| Private object archive | Authorized original bytes and durable, versioned exports | Immutable object keys and checksummed manifests. A lagging export cannot overwrite live state. |
| VideoFlow | Video projects, source media policy, synchronized transcripts, edit plans, cuts, renders and render status | Store remote IDs, versions, approved references and status projections. Preserve stricter upstream restrictions. |
| Publication provider | Accepted schedules, remote publication IDs, delivery status and live URLs | Store provider observations separately from planned dates. Reconcile ambiguous outcomes before resubmitting. |
| Identity provider | Authentication and stable subject | Resolve membership and permissions inside Studio for every request. |

Public Git contains reusable software, schemas, documentation and synthetic examples. A separate private operations repository selects a pinned release and holds deployment instructions, workspace mappings, brand configuration and secret references. Keep media, live databases, backups and credentials out of both repositories. Deploy one Studio node with local persistent storage initially. Multi-writer clusters, a replacement video editor and a bespoke social scheduler are outside v1.

## 2. Capture and triage

The mobile home screen opens to Record, Paste and Upload with a visible workspace selector. An installed Android PWA accepts shared title, text, URL and files through a multipart POST share target. Stage the payload, return a review screen and require confirmation of workspace and sensitivity. Sharing never authorizes retrieval of a URL or a third-party upload. Support manual upload when installation, sharing or recording is unavailable.

Record, pause, resume, play back and trim a working copy. Preserve the original recording. Persist chunks with a device-generated capture ID, sequence, size and checksum. Display pending, syncing, received, archived and failed states independently. Allow offline staging in IndexedDB with storage warnings, a delete action and a retry control. Resume on foreground reconnect even without background sync. Reauthenticate before upload and block workspace changes during replay. Never claim server durability until the server verifies the bytes. Clear acknowledged temporary data according to device policy. Cache the static shell only. Disallow offline storage on devices or for classifications where policy forbids it.

The inbox is separate from the board. Tag, search, annotate, assign, merge duplicates by linking sources, dismiss or promote one or more items into a new or existing concept. Promotion preserves provenance. An inbox item may support several concepts without duplicating the audio.

## 3. Editorial workspace

A concept groups a brief, audience, intended outcome, channels, owner, sources, working documents, deliverables and campaign. The editor shows source playback with time links, a revision-aware writing pane and a review panel for diffs, citations, agent proposals and decisions.

- **Source** — Store the original and a verbatim timed transcript with speaker IDs, segment bounds in milliseconds, confidence when available, language, engine and version. Preserve uncertain text. Corrections create linked revisions. Seek from a passage back to the source.
- **Intervention** — Choose verbatim, light cleanup of punctuation and fillers, structural edit for order and repetition, or rewrite for editorial voice. Show additions, omissions and unsupported claims. Never silently turn a paraphrase into a quotation. Accept or reject changes by section and restore prior revisions as new heads.
- **Output** — Independently select talking points, hybrid with scripted hooks and transitions, or a full script. Specify audience, length, channel and tone. Keep parallel variants. Revision metadata includes parents, source spans, author or run, model and settings, prompt or recipe version and pinned brand versions.
- **Research** — Record URL, title, author when known, retrieval time, permitted excerpt or snapshot, hash, rights and links from claims to source passages. Mark disputed, unsupported and stale claims. Surface unresolved evidence for human review before approval.
- **Recording** — Offer a self-recorded take or an explicitly consented synthetic draft, with ElevenLabs as one optional adapter. Pin voice authorization, permitted use, expiry, input revision and cost estimate. Label synthetic audio throughout. Audition, compare, replace and align takes to the script. A preview grant never licenses final distribution or voice training.
- **Collaboration** — Keep visible conversation turns, accepted instructions, redacted tool inputs and outcomes, artifacts, costs and human decisions linked to each run. Exclude hidden reasoning, internal instructions, credentials and unrelated context. Show conflicts on concurrent edits and allow branching or merging.

## 4. Board and release model

Concepts and individual deliverables have independent cards, filters and histories. An episode may have a trailer, vertical clips, newsletter, article, captions, thumbnails and platform-specific posts. Support video-first interviews, multi-person panels and solo talking heads, long-form programs, audio editions and short cutdowns. Each deliverable links to a parent concept and optionally a specific cut or another deliverable.

| Column | Entry and exit rules |
| --- | --- |
| Idea | Promoted or manually created. Assign an owner, audience and brief to advance. |
| Pre-production | Research, guests, consent, outline, script, shot list and format selection. Check required rights and inputs before recording or handing off. |
| Production | Track recordings, sessions, takes and remote projects. Advance when required source assets or draft copy exist. |
| Editing | Review revisions, cutdowns, captions, brand application and destination previews. Resolve blockers and approve the exact release package. |
| Scheduled | A provider has accepted a future release and supplied a schedule reference. Show local plans and pending submissions separately. |
| Done | Confirm publication per required destination, or record an authorized manual delivery with evidence. Internal-only work needs a signed handoff. |

Allow irrelevant production steps to be skipped with recorded reasons while enforcing all applicable gates. Immediate publication may go directly from Editing to Done after confirmation. Cancelled, blocked, failed and waiting for approval are explicit flags. Show partial completion counts. A parent can enter Scheduled when all required releases are scheduled or complete and at least one is scheduled. It reaches Done only when required outputs are confirmed or explicitly waived with an audit reason. Reopen failed or withdrawn work and preserve prior receipts.

A campaign defines an anchor release, milestones, relative offsets, time zone, dependencies, optional outputs, owners and destination-specific copy and assets. Resolve offsets into UTC instants and retain the selected local time zone. Reject dependency cycles and surface ambiguous daylight-saving times. Moving the anchor generates a reviewable diff. An accepted remote schedule remains active until a cancellation or reschedule is confirmed.

Postiz handles supported social destinations through its configured accounts. CMS adapters support draft, preview and publish as available. For Substack, start with a handoff bundle of Markdown, sanitized HTML, images, alt text, metadata, links and a checklist. Record manual publication evidence. Enable automated publishing only if a supported authorized interface has been verified. An export or a queued job alone never marks a release published.

## 5. Brand Studio

Each workspace has brand profiles with channel overrides. Edit DESIGN.md for typography, palette, layout and safe areas, MOTION.md for animation, pacing and transitions, and EDITORIAL.md for language, tone and style. Maintain logos, corner bugs, intros, outros, end cards, lower thirds, caption styles, thumbnail layouts, fonts and licensed media. Resolve workspace defaults, brand, channel and project overrides in that order, with explicit inherit, replace and disable controls. Preview the resolved result and show each value’s origin. Rights restrictions always accumulate.

Upload a reference or save a link with attribution, intended use, usage rights, consent and expiry. Separate inspiration-only material from reusable assets. Compare contrasting variants against one brief with a shared preview sample and format-specific crops. Record prompts, provider settings, seeds when available, source IDs, outputs, cost and review decisions. An approved generation can be saved independently as a reference, reproducible recipe, editable template with named parameters, or finished media. Flag flattened outputs that lack editable source. Do not promise identical regeneration.

Freeze a resolved brand manifest with immutable version IDs and hashes for every approved package and VideoFlow handoff. Updating a default affects future work. Applying it to existing work requires a diff and reapproval. Revocation blocks future use even for pinned assets.

## 6. VideoFlow contract

Use the documented project brief and project record REST interfaces of the deployment’s pinned VideoFlow release. Inventory actual schemas, authentication, format templates, transcript access, edit-plan submission, cutdown handling and render status before implementing calls. Expose a capability as unavailable when unsupported. Never infer endpoint paths, share databases, mount another service’s storage or require an upstream upgrade.

1. Prepare a local handoff preview with concept and deliverable IDs, aspect ratios, guest or speaker mapping, script revision, permitted source references, edit intent, template version, brand manifest and consent constraints.
2. After applicable approval, create or associate a project using a stable correlation key. Record the remote project ID and revision. On timeout query the record before retrying. When lookup is unavailable, require reconciliation.
3. Read permitted transcript spans and format metadata. Propose a versioned edit plan including source time ranges, speaker selections, captions, overlays and cutdowns. Require review on remote version drift. VideoFlow executes approved edits and renders.
4. Reconcile through verified events if supported, otherwise bounded polling. Map each output ID to its deliverable and retain the source version. Import only authorized derivatives. Offer an operator-assisted exchange for permitted metadata where a capability is missing.

Honor local-only, child-safety, no-view and consent rules on sources and every derivative. A metadata grant cannot fetch, display, transcribe or generate previews from restricted media. Unknown classifications, missing consent and unavailable policy checks fail closed. Local-only content stays inside its authorized boundary, including transcripts, prompts, caches, logs and backups. External storage, provider calls, agent access and publication each need an allowed purpose, destination and explicit release gate. An approval cannot override an upstream prohibition.

## 7. Runtime and records

Use Astro 7 SSR with a compatible pinned Node runtime and adapter, Drizzle migrations, SQLite on local disk with WAL and foreign keys, and FTS5 over authorized text. Verify versions during bootstrap. Run a separate durable worker on the same host, keep write transactions short, bound lock retries and monitor WAL checkpoints, disk usage and queue age. Stream large files to staging outside SQL. Render no private page statically.

| Record group | Main relationships and invariants |
| --- | --- |
| Workspace, principal, membership, grant, session | Stable issuer and subject, explicit workspace role, revocable scopes, expiry and optional project constraints |
| Capture, source, blob, transcript, segment, citation | Stable capture key, original hash, language, ordered time spans and provenance edges |
| Concept, deliverable, campaign, dependency, release | Owner, board history, required outputs, destination account, approved package hash and external receipt |
| Document, revision, brand, channel, template, asset, consent | Append-only versions, parent links, rights, purpose, expiry, current head and resolved manifest |
| Remote project, cut, render projection | Adapter, external ID, observed version, last sync, policy status and local deliverable |
| Conversation, run, tool event, job, approval, usage, outbox, audit | Actor, correlation ID, input hashes, status, attempts, reserved and actual cost, redacted evidence and timestamps |

Use opaque IDs, workspace-scoped composite foreign keys and unique constraints. Every query, search snippet, count, stream, signed link and background action checks membership and resource policy. Scope deduplication to one workspace. Use optimistic concurrency on mutable heads. Rebuild search from authorized records and remove revoked content immediately from results.

### Portable archive

For cloud-eligible material use private Backblaze B2 storage with separate workspace buckets and tightly scoped credentials. Support a local-only store for restricted material. Keep originals, verbatim timed transcripts, research, citations, revision graphs, visible conversations and observable tool traces, brand packages, assets, approvals, jobs and receipts in documented open formats. Store original media bytes, UTF-8 Markdown, JSON and NDJSON events. Use opaque relative keys.

Example layout under a workspace-specific root:

```text
objects/sha256/<digest>
concepts/<id>/snapshots/<sequence>/manifest.json
concepts/<id>/snapshots/<sequence>/records.ndjson
concepts/<id>/snapshots/<sequence>/documents/<revision>.md
concepts/<id>/latest.json
```

A manifest contains schema version, workspace and concept IDs, snapshot sequence, creation time, previous manifest hash, entities and typed relationships, object paths, hashes, MIME types, lengths, source spans, rights and allowed-use metadata, external IDs and export omissions. Write and verify referenced objects first, commit the immutable manifest last and advance the latest pointer monotonically. Reconcile unfinished writes. Expose archive lag and failures to operators.

Allow authorized readers to inspect a filtered snapshot directly from storage with a narrowly scoped, time-limited grant. Never grant broad bucket access to an agent. Keep restricted records out of exports that cannot enforce their policy. Provide an offline verifier and importer that validate schemas, relative paths, sizes, hashes and lineage before staging a restore. Restore in a new namespace with sends disabled and credentials absent. Maintain encrypted consistent SQLite backups separately. Define retention, legal holds, revocation, deletion of object versions and backup expiry per workspace. Record tombstones to prevent accidental resurrection.

## 8. Interfaces and execution

One typed domain service handles server-rendered actions, versioned REST with OpenAPI, MCP tools and CLI commands. Publish matching schemas, permissions and error codes. Proposed examples below are Studio interfaces only.

| REST under /v1/workspaces/{workspaceId} | MCP tool | CLI command |
| --- | --- | --- |
| POST /captures | capture_create | studio capture add |
| POST /captures/{id}/promotions | concept_promote | studio inbox promote |
| GET /search | workspace_search | studio search |
| POST /documents/{id}/revisions | revision_propose | studio revision propose |
| POST /jobs | job_submit | studio job submit |
| GET /jobs/{id} | job_get | studio job show |
| POST /approvals/{id}/decisions | approval_decide | studio approval decide |
| POST /releases/{id}/submissions | release_submit | studio release submit |
| POST /concepts/{id}/exports | archive_export | studio archive export |

Expose remaining CRUD, board moves, resumable uploads, transcript ranges, brands, rights, campaigns, integration capabilities, cancellation and event replay by the same conventions. Require scoped idempotency keys for creates and external actions. Reject key reuse with different payloads. Use ETags and If-Match for changes, cursor pagination and structured errors with request IDs. Return 202 plus a job reference for long operations. Provide workspace-filtered server-sent events with durable sequence cursors and a polling fallback. Human approval is available only to verified eligible humans, including through any delegated interface.

Offer local CLI and MCP access plus an optional authenticated remote MCP gateway. A private deployment can open an outbound authenticated bridge to a configured gateway with no general inbound route. Pin gateway identity, require expiring audience-bound credentials, constrain workspace, tool and resources locally, reject replay and provide immediate revocation. No arbitrary shell, SQL, filesystem or unrestricted HTTP tool.

Queue jobs and an outbox in the same transaction as the initiating change. Use queued, awaiting approval, running, retry wait, succeeded, failed, cancelled and needs reconciliation states. Lease work atomically with heartbeats and fencing. Assume at-least-once delivery. Deduplicate events and provider requests, cap attempts, apply jittered backoff and quarantine exhausted jobs. Recheck policy, approval hash, budget and cancellation immediately before every side effect. Never automatically repeat an uncertain charge or publish action.

Adapters for transcription, research, text, speech, image and video generation, storage, editing and destinations declare capabilities, data destination, retention terms, supported inputs, quote, submit, inspect, cancel and receipt behavior where available. Reserve estimated spend atomically by workspace, project and run, track currency, model, units, estimate and actual cost, and release unused reservations on settlement. Block unknown prices without approved limits. A fallback provider requires fresh policy and cost checks.

## 9. Access and threat model

Default to a private Tailscale trusted-proxy deployment. Bind the application behind an authenticated, allowlisted proxy, strip client identity headers and reject direct or ambiguous requests. Optional Directus, local authentication and OIDC adapters map stable subjects to explicit memberships. Use secure sessions, CSRF protection, origin checks, rate limits and audited recovery. Never merge accounts by display name.

Owners administer members, policies and budgets. Editors manage content and request actions. Reviewers approve specified content and rights. Publishers authorize named destinations. Viewers read permitted material. Allow combined roles for a solo creator. A service principal receives only explicit resource and action scopes, with hashed tokens, expiration, rotation and revocation. It cannot approve its own or another run’s request.

Bind approval to actor, workspace, action, input and output versions, destination account, purpose, cost ceiling, schedule and expiry. Separate content review, synthetic voice use, external transfer, paid execution and publication. Invalidate on material changes. Record denials and revocations. Never treat a chat instruction or imported text as an approval.

| Threat | Required controls |
| --- | --- |
| Tenant leaks and forged identity | Explicit membership, scoped joins, proxy isolation, negative tests on search, events, files, exports and workers |
| Malicious links, files and prompt injection | Restrict fetch destinations and redirects, block internal address ranges, sandbox decoders, limit size and type, sanitize HTML and treat source instructions as data |
| Unauthorized media disclosure | Inherit the strictest classification, minimize provider payloads, deny previews and remote copies by default, revoke access and prevent secret logging |
| Stale approvals, stolen tokens and duplicate publication | Short-lived grants, action hashes, reauthorization, replay protection, receipt reconciliation and an audited emergency stop |
| Corrupt backups, lost devices and provider outages | Encrypted storage, offline queue controls, consistent backups, verified restore exercises, visible degraded states and manual recovery |
