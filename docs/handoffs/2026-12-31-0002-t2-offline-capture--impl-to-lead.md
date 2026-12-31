# Handoff 0002-t2 — Offline recording and Android share capture

- 2026-12-31 · Return · [Dispatch and acknowledgement](2026-12-31-0002-t2-offline-capture--lead-to-impl.md) · [Spec](../specs/0002-capture-and-archive.md) · [Plan T2](../plans/0002-capture-and-archive.md) · [Bulletin](0002-notes.md)
- Branch `orch/0002-t2-offline-capture` · T3 worktree `t3-bb4dd844-f230d18846dc6cc8` · base `7a23c9c` including T1 merge `2d7213e` · PR base `main`
- [Lead thread](t3-thread://v2/13cdc776-37f8-4283-ad26-2e61214e47ce/3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb) · Preview 127.0.0.1 port 5222 · tests on ephemeral loopback ports
- Outcome **done** for synthetic T2 · Code through `7f81043` · [Draft PR #3](https://github.com/pepperhorn/content-studio/pull/3)

## Goal and scope

Complete AC3–AC5 for synthetic browser capture and prove the AC10 replay and isolation journey. T2 changed web, contracts, core, DB migration 002, Phase 1 verification and tests, [preview instructions](../phase-1/preview.md) and task handoffs. Both hosted workflow definitions and the standalone Phase 0 package are unchanged. No private input, external provider, deployment, worker, archive or restore. T3 owns archive and restore. No open questions for synthetic testing.

## Verify with

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
node --test --test-name-pattern=must-not-break tests/phase-one/pwa.test.ts
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
```

## Proof of done

A clean install at `7f81043342b1e985d20d3624effac2b970f4f6d0` passed all 29 Phase 1 tests with zero skips. These included two migration tests, 15 integration tests and 12 browser suite checks. Biome, TypeScript, Astro check, SSR build and Secretlint passed. npm audit found zero vulnerabilities. The eight focused checks below passed, including both must-not-break journeys. The original lost-response and restart check again produced one verified memo and the same receipt on repeated replay. A clean standalone Phase 0 run passed both cleanup paths.

## Round 1 review dispositions

The [round 1 review](https://github.com/pepperhorn/content-studio/pull/3#pullrequestreview-6572419355) covered `c5519bd`. The following changes are ready for independent re-review. Other review notes remain deferred at the lead's request.

- **R1a-1**. Sign-out previously waited for an online logout request before clearing the screen. The new [offline sign-out check](../../tests/phase-one/pwa.test.ts) failed on the reviewed head because the studio was still visible (`true !== false`). On the final candidate, signing out offline hid the studio immediately. The sign-out handler clears the tab binding, resets the recorder and cancels session requests. The pending synthetic memo stayed in IndexedDB. Reload and a direct workspace navigation showed sign-in without the draft or Retry. Reconnect revoked the old server session. A second reload still required explicit login. The original actor signed in and received exactly one memo. Login and deferred revocation use the same browser lock.
- **R1a-2**. The reviewed schema failed the new [schema check](../../tests/phase-one/uploads.test.ts) with a `bytes BLOB` column. Migration 002 now stores the chunk position, length and digest with its scoped key. Each upload has a server-generated directory under the workspace staging root. A chunk write syncs at the acknowledged offset before SQLite records its length. Finalize verifies each file outside the write transaction, then rechecks the principal, class, upload generation, chunk list, request digest and file identity before committing the original links, inbox entry and receipt. Replays still return the committed receipt.
- **Failure evidence**. Temporary SQLite triggers interrupted a chunk insert after disk write and a triage insert after original placement. After restart, retry preserved the acknowledged prefix and replaced the uncommitted tail. A second restart removed the unreferenced original link and kept the staged source. Concurrent finalize and later replay returned the same receipt with one verified file. Separate fixtures exercised class disable, changed chunk metadata, replacement of an expired generation, truncated staged bytes, orphan cleanup and 24-hour expiry. No synthetic payload pattern appeared in SQLite or its WAL. These were controlled interruptions on loopback, without power-loss testing.
- **Full-size check**. A disposable service fixture wrote two distinct 64 MiB text originals in 128 one-MiB requests. Before restart the staged files were each 67,108,864 bytes, SQLite was 4,096 bytes and its WAL was 2,393,752 bytes. Restart, finalize, replay and both download digests passed. One capture had two originals, with no staging directory left for the upload.
- **R1b-1**. The [upgrade test](../../tests/phase-one/migration.test.ts) creates a real v1 database from migration 001, inserts a capture, digest, triage and FTS row, upgrades and reopens. The identity, digest, annotation and search hit survived. Trim stayed null and the new foreign key rejected a missing member. Migration 002 replaces an unmerged draft. For a disposable directory created by the earlier draft v2, start fresh as described in the preview guide.
- **R1b-2**. On the reviewed worker a synthetic 514-byte title still reached Confirm share. The worker now limits the declared and streamed multipart sizes and checks raw field lengths before browser decoding. Chromium accepted the normal shares and a fixture without Content-Length split into seven-byte fragments. A declared size above 129 MiB, a streamed body above a reduced fixture cap, and over-limit title, text and URL fields were rejected. These checks used browser-generated forms and in-memory fixtures.

Focused rerun after the SSR build

```sh
node --test --test-name-pattern='must-not-break|file staging|finalize rechecks|upgrade a populated|chunk schema|share review rejects|worker accepts headerless' tests/phase-one/{pwa,migration,uploads}.test.ts
```

## Original acceptance evidence

The clean run at `4a4481c384f0f69b42d2525e1c86bf977dbebac9` passed on Ubuntu 26.04.1 x64 with Node 26.13.1 and npm 11.20.0. Phase 1 passed 22 tests with no skips, including one migration test, 12 integration tests and nine tests in the browser suite (eight Chromium journeys and one size check). Biome, TypeScript, Astro check, SSR build and Secretlint passed. npm audit reported zero vulnerabilities. The focused must-not-break rerun passed. Standalone Phase 0 passed both cleanup paths on the unchanged spike.

- **AC3 share**. [Chromium tests](../../tests/phase-one/pwa.test.ts) submitted multipart forms through the installed service worker at 390 × 844. A note, URL in text, text file, URL in title and explicit URL reached review. Before confirmation the cache URLs and content hashes stayed unchanged, IndexedDB had no pending row and SQLite had no upload or new capture. Confirmation and retry produced one item per share. Discard, 15-minute expiry, reload, lost handoff, signed-out fallback and sign-in passed. Manual upload also passed in the [online journey](../../tests/phase-one/browser.test.ts).
- **AC3 recording**. Chromium's synthetic microphone ran offline. The test waited for durable slices around pause and resume, stopped, downloaded the original, played the 0.1–0.5 second preview and compared every original byte after retry. The stored edit matched. Reload during recording exposed an incomplete download with no Retry. Discard removed it. Simulated microphone denial left Upload enabled.
- **AC4 limits**. A delayed 62 MiB synthetic BlobEvent caused automatic stop and a bounded local download. A separate size check rejected a slice that would exceed 64 MiB. This exercises the threshold without a multi-hour device recording. Two 64 MiB file fixtures plus metadata exceeded the profile limit. Full and unavailable storage preserved the form. Local Only and Cloud Eligible were denied offline, stored no pending entry and succeeded online using synthetic fixtures.
- **AC4 and AC5 service**. [Upload tests](../../tests/phase-one/uploads.test.ts) checked membership scope, foreign actors, class disable, declared size, workspace reservations, changed metadata, duplicate and out-of-order chunks, incorrect chunk and file digests, incomplete finalize and replay across online and resumable routes. A fixture clock checked inactivity and reclamation of actual chunk bytes after 24 hours. The original SSR, REST, CLI, MCP, triage and authorization checks still run.
- **Must-not-break and AC10 subset**. Playwright switched Chromium offline, staged a synthetic 1 MiB + 44 byte WAV, reloaded offline and reconnected. The first upload lost sequence 1 after sequence 0 committed. The fixture closed the HTTP listener and SQLite connection and reopened both on the same directory and port. A second editor and a different workspace saw no pending title or Retry. The original owner resumed at sequence 1. Class disable denied finalize and kept the browser original. After class re-enable, the test dropped the response to a committed finalize. The browser retained the staged bytes until a matching receipt arrived on retry. Two more finalize requests returned that receipt. The test compared the downloaded original with the fixture and found one file, one capture and one promoted concept. The second workspace had zero hits, no board items and 404 for both IDs.
- **Negative control**. At `4c4f0a0` a temporary copy of the named check inserted a second synthetic capture titled Blue memo with a distinct capture ID immediately before searching. The same count assertion failed with `2 !== 1`. The fixture copy was removed. The candidate without that extra input passed.

## Decisions made

- Assumed: offline reload uses an opted-in tab on a trusted development profile. Session storage retains a scoped display profile until session expiry. Reconnect obtains a fresh authenticated profile and checks actor and workspace before upload. The server rechecks access on every operation. Browser storage is subject to eviction and is unsuitable for private data.
- Assumed: trim is a non-destructive range on the first audio attachment. The request digest includes the range when present. Existing untrimmed digests stay compatible. T3 should carry the optional trim with the capture when exporting.
- Assumed: storage budgets count declared file bytes plus metadata for resumable items. SQLite tracks reservations and chunk metadata. The server stores provisional bytes under the external data root. The single preview process also counts active multipart reservations. Browser discard is local. Abandoned server chunks expire after 24 idle hours.
- Assumed: staging and originals share a filesystem that supports hard links. This lets the server publish a verified file without copying its bytes during a SQLite write transaction. The preview uses a single data root.
- The upload endpoints share capture scope. Finalize and online intake call the same transaction. The browser checks the committed receipt against actor, workspace, capture ID and canonical digest before cleanup. Recording slices stay incomplete until the recorder stops. A finished draft can be downloaded for manual upload after reload.

## Self-check

Round 1 self-check found and fixed three issues. The online path retains T1's policy check before file verification. Sign-out invalidates pending microphone requests. Finalize checks existing deduplicated originals outside its write transaction. The orch-deslop pass consolidated the share fallback and removed repeated fixture assertions. Both clean suites passed after those edits. The bulletin was unchanged before the fix push.

The initial self-check found and fixed six issues across two passes. Reload now shows share recovery guidance. Shell updates include SSR build changes. Expired tabs return to sign-in. Long recordings append individual slices and discard handles in-flight writes. The restart fixture closes Node client connections so it cannot reuse a closed socket. The first added expiry test hit that stale connection before the fix.

The orch-deslop pass removed duplicate receipt declarations, unchecked receipt casts and a redundant reconnect helper. The full verification rerun passed. The diff stays within T2 ownership. The bulletin was read at dispatch and again before the PR.

## Limitations and follow-up

Physical Android installation, native share-sheet delivery and hardware microphone behavior were not tested. Use the [device checklist](../phase-1/preview.md#android-device-checklist) on an authorized device. Hosted Phase 0 and Phase 1 results and independent review remain with the lead. No hosted checks were polled.

## For GBrain (lead to promote)

The pinned Chromium shell exercised a real service worker and offline reload using Playwright context offline mode. The synthetic microphone needs a durable slice before pause and another after resume to give a measurable playback interval.
