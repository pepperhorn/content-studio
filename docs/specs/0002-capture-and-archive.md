# 0002 — Secure capture and archive

- **Status:** draft
- **Ledger:** 0002
- **Author:** lead · **Date:** 2026-12-31
- **Autonomy:** gated

## Problem

The runtime spike proves local compatibility. A creator still needs one path from an offline note, shared file or recording to a reviewed workspace inbox, a concept and a recoverable archive. Phase 1 must reach the point where an operator can test intake for a private product demo.

## Goals

- Build the capture, triage and archive slice in [Phase 1](../IMPLEMENTATION.md#1-build-a-secure-capture-and-archive-slice) using the runtime verified by [Phase 0](../phase-0.md).
- Support two isolated fixture workspaces in continuous integration and a private development test using approved source references and media.
- Keep the original and capture provenance intact through upload retries, promotion, archival and restore.

## Non-goals

Editorial generation, photo and chart rendering, external publication, paid providers and production identity or deployment changes belong outside this item. A teaser is ready for a Phase 1 intake test when its sources can be captured, promoted, exported and restored in development. A finished teaser or a publication receipt belongs to a later phase. Keep real candidate titles, references and assets in private operations and storage.

## Behavior

**AC1. Secure local service.** Use Astro SSR, Node and Drizzle over an on-disk SQLite database with migrations, WAL, foreign keys and FTS5. UI actions, versioned REST, local CLI and local MCP expose the capture, search and promotion operations through one typed service with equivalent validation, authorization and errors. The app resolves a server-owned actor and explicit workspace membership on each request. A fixture login can exist only in the isolated synthetic test mode. The private development test uses an operator-issued session tied to a real workspace member on a loopback or otherwise approved private HTTPS origin. Client identity headers cannot supply an actor. Use revocable, expiring credentials for local service principals. Check role, workspace and resource scope at execution time, including for the worker. Log actions and denials without credentials or private payloads.

**AC2. Capture and offline replay.** The mobile capture screen shows the active workspace and supports paste, upload and audio recording with pause, resume, playback, non-destructive trim and manual fallback. An installed Android PWA accepts a multipart share of title, text, URL or a supported file and stages it for confirmation. Treat URLs as references without fetching them. Cache only the static shell and keep pending capture data in IndexedDB only where policy allows it. Stage the chosen workspace and sensitivity. Replay after foreground reconnect only with a valid session and the same workspace. Use a device capture ID, bounded ordered checksummed chunks and a verified final digest. Show pending, syncing, received, archived and failed states, with retry and discard. An interrupted upload resumes, an identical replay returns the original receipt, and the same key with changed content fails. Do not acknowledge the original until its bytes verify. Preserve the original when creating working copies.

**AC3. Inbox, concept and isolation.** A creator can search, tag, annotate and dismiss items in the inbox, promote a capture to a new or existing concept and find the concept on the board. Promotion preserves provenance and replay does not duplicate the concept or original. Cross-workspace lookups, search and snippets, object reads, events, archive records and worker actions reveal no foreign content or metadata. Append an audit event and durable outbox entry with the change. Use bounded worker leases with fencing and a fake provider to test expiry, replay and revoked access.

**AC4. Portable archive and recovery.** Stage originals in a local object store, then write a versioned manifest and open-format records. The manifest binds workspace, concept, object paths, sizes, types, checksums and policy. Commit the manifest after validating all referenced objects. Use a separate configured private B2 bucket per eligible workspace. Keep B2 behind the same store contract and disabled by default. Research links and media with unclear rights remain local and are omitted when export policy cannot be enforced. Use contract doubles in CI. Define the authorized dev B2 smoke as an opt-in step for eligible data and a separately scoped grant. Restore validates schema, paths, object content, lineage and any tombstones before making the restored records available. Restore into a clean namespace with sends off. Document a consistent SQLite backup and restore procedure and prove a backup can be opened independently.

**AC5. Demonstration.** From a clean checkout, build and run the app with synthetic fixtures. Stage a synthetic memo offline, restart, reconnect and replay twice. Verify one original, one inbox record and one promoted concept. Verify the other workspace cannot see the item or a search hit. Restore into a clean instance with zero provider calls. Cover this sequence with browser and integration tests. Exercise the Android share-target request in automated coverage, and provide a short real-device smoke checklist that identifies what still needs to be tested on the phone. Document how to open the local preview, seed the test workspaces, exercise the same intake with private references and clear its data.

## Constraints

Use the pinned Phase 0 runtime and keep the existing check passing. Phase 1 requires new application files, local schemas and migrations, authentication and authorization code, test tooling, and CI that exercises the new path. Use a supported Chromium environment for offline evidence and cite [Chrome's share-target requirements](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target). Use loopback by default for local runs. Live authentication and new deployments need a separate decision. Upstream and publishing integrations are disabled. Public Git and its CI use synthetic content only.

## Open questions

None for the development intake test. Live destinations, rights clearance for a rendered preview and the editorial production kit are outside this item's acceptance.
