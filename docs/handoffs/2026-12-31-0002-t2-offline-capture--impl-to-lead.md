# Handoff 0002-t2 — Offline recording and Android share capture

- 2026-12-31 · Return · [Dispatch and acknowledgement](2026-12-31-0002-t2-offline-capture--lead-to-impl.md) · [Spec](../specs/0002-capture-and-archive.md) · [Plan T2](../plans/0002-capture-and-archive.md) · [Bulletin](0002-notes.md)
- Branch `orch/0002-t2-offline-capture` · T3 worktree `t3-bb4dd844-f230d18846dc6cc8` · base `7a23c9c` including T1 merge `2d7213e` · PR base `main`
- [Lead thread](t3-thread://v2/13cdc776-37f8-4283-ad26-2e61214e47ce/3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb) · Preview 127.0.0.1 port 5222 · tests on ephemeral loopback ports
- Outcome **done** for synthetic T2 · Commits `925275a` through `4a4481c` · Draft PR to open after the handoff commit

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
- Assumed: storage budgets count declared file bytes plus metadata for resumable items. SQLite holds provisional chunks under the workspace lock. The single preview process also counts active multipart reservations. Browser discard is local. Abandoned server chunks expire after 24 idle hours.
- The upload endpoints share capture scope. Finalize and online intake call the same transaction. The browser checks the committed receipt against actor, workspace, capture ID and canonical digest before cleanup. Recording slices stay incomplete until the recorder stops. A finished draft can be downloaded for manual upload after reload.

## Self-check

Self-check: 6 found and fixed across two passes. Reload now shows share recovery guidance. Shell updates include SSR build changes. Expired tabs return to sign-in. Long recordings append individual slices and discard handles in-flight writes. The restart fixture closes Node client connections so it cannot reuse a closed socket. The first added expiry test hit that stale connection before the fix.

The orch-deslop pass removed duplicate receipt declarations, unchecked receipt casts and a redundant reconnect helper. The full verification rerun passed. The diff stays within T2 ownership. The bulletin was read at dispatch and again before the PR.

## Limitations and follow-up

Physical Android installation, native share-sheet delivery and hardware microphone behavior were not tested. Use the [device checklist](../phase-1/preview.md#android-device-checklist) on an authorized device. Hosted Phase 0 and Phase 1 results and independent review remain with the lead. No hosted checks were polled.

## For GBrain (lead to promote)

The pinned Chromium shell exercised a real service worker and offline reload using Playwright context offline mode. The synthetic microphone needs a durable slice before pause and another after resume to give a measurable playback interval.
