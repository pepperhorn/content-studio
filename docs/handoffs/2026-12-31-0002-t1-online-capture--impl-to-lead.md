# Handoff 0002-t1 — Online capture preview

- Date 2026-12-31 · Type return · Ledger 0002-t1
- [Dispatch and acknowledgement](2026-12-31-0002-t1-online-capture--lead-to-impl.md) · [Spec](../specs/0002-capture-and-archive.md) · [Plan T1](../plans/0002-capture-and-archive.md) · [Bulletin](0002-notes.md)
- Branch `orch/0002-t1-online-capture` · T3 worktree `t3-2970e68f-f6bb60eb3f26c0f8` · PR base `main` · [Draft PR #2](https://github.com/pepperhorn/content-studio/pull/2)
- Base `2627ff7748f2813968c0bd0f9fcc33b49b0d22df` · implementation through `fa05988` · loopback port 5221
- Lead thread `3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb` · Status closed for implementation
- Outcome **partial**. The batch addresses the selected findings. Hosted Phase 1 evidence and re-review of the new head are pending.

## Goal and scope

Deliver authenticated online intake, inbox triage and read-only concepts through one local service. Owned paths are the root npm and TypeScript files, Git ignores, Phase 1 script and workflow, web, core, DB, contracts, CLI, MCP, Phase 1 tests, [preview instructions](../phase-1/preview.md) and these task handoffs. Phase 0 is unchanged. No recording, offline staging, worker, export, external service, deployment, publication or private data. No open questions for T1.

## Verify with

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
node --test --test-name-pattern=must-not-break tests/phase-one/api.test.ts
```

## Proof of done for the review batch

The clean install and `npm run verify:phase1` passed with the code at `fa05988946ce246be3a03edd89108d8cb28cf789` on Ubuntu 26.04.1 x64, Node 26.13.1 and npm 11.20.0. All 13 tests passed, with no skips. The breakdown was one migration test, nine integration tests including the two-owner isolation check, and three Chromium journeys at 390 × 844. Biome, TypeScript, Astro check, SSR build and Secretlint passed. npm audit reported zero vulnerabilities.

Self-check and cleanup covered the complete batch against `7ca3873`, including the session exchange transaction, read and write permissions, inbox refresh ordering, class inheritance, byte limits and the handoff. No additional findings or assumptions. Phase 0 files remain unchanged.

## Round 1 dispositions

[Seat A](https://github.com/pepperhorn/content-studio/pull/2#pullrequestreview-6571630747) and [seat B](https://github.com/pepperhorn/content-studio/pull/2#pullrequestreview-6571668446) reviewed `7ca3873`. The lead requested the timing and draft fixes plus three defensive changes.

- **R1a-1 and R1b-1** share the hosted failure. Commit `cbfa76e` addresses the race. The delayed-response regression remains in the browser suite. The lead will check the new hosted run.
- **R1a-2**. Commit `53c57a8` preserves drafts and selection with the original revision. See the reproduction below.
- **R1a-7**. Login now revokes the session identified by the previous cookie in the same transaction as grant exchange. A tab clears its drafts, hides the old view and returns to sign-in on replacement. UI requests after profile load carry the existing X-CSRF value even on reads. A stale value stops the request with 401 before loading workspace data. Chromium verified two workspace logins in separate tabs and a same-workspace switch from Alice to Sam through the browser's shared REST client. The old session disappeared from the operator list. The old tab's board read returned 401 even without a tab notification. Sam saw no draft or selection.
- **R1b-2**. Promotion ranks Local Only above Cloud Eligible above Synthetic, including the existing concept. API checks covered each class alone, both allowed mixed source orders and a Cloud Eligible addition to a Local Only concept. Source order remained intact.
- **R1b-3**. The JSON reader checks the running byte count before retaining each chunk. An in-memory stream containing valid UTF-8 JSON at 1 MiB passed. The next byte raised 413 without consuming further chunks. The header check remains. No malformed HTTP framing was used.
- **Deferred by the lead**. R1a-3 through R1a-6 and R1b-4 cover text filtering, JPEG trailers, audit coverage, revoke feedback and more binary fixtures. R1a-8, R1a-9, R1b-5 and R1b-6 remain notes on additional tests, query size, locking and empty files.

## R1a-2 — Keep unsaved inbox edits

[Review finding](https://github.com/pepperhorn/content-studio/pull/2#pullrequestreview-6571630747) confirmed. At `cbfa76e791e52b8b2e806d421a5e25b418a7562e`, saving A refreshed the whole inbox from the server and replaced B's unsaved form. The new Chromium test failed after A's save with an empty annotation where it expected “Unsaved note”.

- The client now keeps the raw form values and original revision for each edited capture in memory. Selection is separate, so a selection alone does not pin an old revision. A successful save clears only the submitted draft. The earlier delayed-search test and loading behavior remain in place.
- The 390 × 844 browser check saved A and verified that B's annotation, tags, dismissal checkbox and selection survived both that refresh and a search that hid and then redisplayed B. REST confirmed only A changed. A subsequent server edit to B caused the stale draft to conflict. The draft remained visible and the server retained the newer edit.
- Signing out and switching to another editor in the same workspace cleared the draft and selection. A successful UI login or logout also signals other signed-in tabs on the same origin to return to sign-in. A second tab signing in to a different workspace removed the first tab's draft. No draft data travels on that channel. Full page reload also discards unsaved edits. R1a-7 adds server-side revocation in the final batch.
- Clean install and `npm run verify:phase1` passed on Ubuntu 26.04.1 x64, Node 26.13.1. All 10 tests passed with zero skips (1 migration, 7 integration including the two-owner isolation check, 2 browser). Biome, TypeScript, Astro check, SSR build and Secretlint passed. npm audit found zero vulnerabilities.
- Reproduce with `npm run build && node --test --test-name-pattern='saving one card' tests/phase-one/browser.test.ts`. The focused check passed on the fix. Self-check and cleanup covered draft lifetime, stale revisions, selection and shared browser setup. No new assumptions. R1a-1 still needs hosted verification on the new head.

## R1a-1 and R1b-1 — Hosted failure and local fix

The [Phase 1 browser check](https://github.com/pepperhorn/content-studio/actions/runs/52923403207/job/163848661119) at `7ca387349e300bdee81d61304d5cc531b3d109d3` failed at browser.test.ts line 76 after the migration and seven integration tests passed. The dismissed annotation differed from the submitted marker. Search left the previous count and editable card visible. Both searches matched one idea, so the test could type into the old card. The pending response then replaced that field before Save edits.

- **Reproduction**. Holding the search in Playwright until after typing, then releasing it before saving, reproduced the original assertion failure. Running the revised browser test against a clean build of `7ca3873` also failed at line 85. The old editor was visible while the request was held.
- **Fix**. Refresh clears old results and hides promotion immediately. Only the latest refresh renders the count, cards and promotion choices after search and board data arrive. The test holds the real loopback search, checks that stale controls are absent and releases the request without sleeps.
- **Local proof**. `node --test tests/phase-one/browser.test.ts` passed against the built candidate at 390 × 844. It checked the original annotation after reload and search, the edited annotation and tags after dismissal and reload, then the annotation after restoration. A separate two-item Chromium exercise saved distinct annotations, dismissed one item and reloaded. Each filter returned exactly one matching annotation in both UI and REST.
- **Verification**. On Ubuntu 26.04.1 x64 with Node 26.13.1, the clean install and `npm run verify:phase1` above passed. All nine tests ran, including the two-owner isolation check and the revised Chromium journey. Lint, type checks, SSR build and secret scan passed. npm audit found zero vulnerabilities.
- **Self-check**. Reviewed the refresh callers, write permissions and timing assertions, then ran the cleanup pass. No additional findings or assumptions. Only the client, browser test and this handoff changed.

## Original local proof

Local candidate `9ca702d6f196a48717ad6fd4da47748c21853c4f` on Ubuntu 26.04.1 x64, Node 26.13.1, npm 11.20.0. The full run passed in the worktree and the reviewed code passed from a clean copy of the staged Phase 1 paths without build output or installed modules. Nine tests passed, none skipped. Biome, tsc, Astro check, SSR build and Secretlint passed. npm audit found zero vulnerabilities. The standalone Phase 0 clean install and npm test passed from a temporary archive of the unchanged spike, including both cleanup paths.

- **AC1** passed. [Migration tests](../../tests/phase-one/migration.test.ts) ran the operator against two workspaces, reopened SQLite, checked schema version 1, WAL, 3000 ms busy timeout, foreign keys and integrity. [Access tests](../../tests/phase-one/access.test.ts) exercised REST, CLI and MCP as distinct actors, scoped grants, immediate revocation, expiry, member removal and downgrade, login reuse, ignored identity headers, origin and CSRF. No fixture login route exists. The built server also booted with the documented owner setup at 127.0.0.1:5221. CLI intake of “paper sail” returned 200 received and a search for “sail” returned 200 with one item.
- **AC2 and isolation** passed. [API tests](../../tests/phase-one/api.test.ts) compare both owner views for synthetic, local and cloud classes, including distinct object IDs for identical bytes across workspaces. The named check expects one received receipt on replay, own search count 1, foreign count 0 and no items. An observed 200 response for Alice and its identical retry follow below. Bob's matching search before his first write returned `{"count":0,"items":[]}`. After both writes each saw exactly one own shared hit and zero hits for the other's term. Foreign and missing captures and originals both gave 404 `{"error":"Not found"}` apart from independent request IDs. Wrong workspace gave 403. These were normal denials against the candidate. No broken implementation was constructed or run.
- **AC4 and online AC5** passed. Tests reject invalid sizes, digests, formats, UTF-8, markup and classes before any item appears. They verify authenticated attachment bytes, orphan cleanup, 409 for changed content or metadata, and 403 after class disable including replay. Existing local reads still work. Limits use boundary values and harmless declared oversize fixtures. No full-size load or crash soak was run.
- **AC6** passed. Tests check FTS5 after edit, dismissal and restoration, stale triage and concept revisions, repeat promotion, multiple concepts, shared original deduplication and Local Only inheritance. Audit and captured logs omit the synthetic marker.
- **Browser** passed. [Playwright journey](../../tests/phase-one/browser.test.ts) used Chrome Headless Shell 161.0.8219.4 revision 1260 at 390 × 844. Both owners signed in, pasted a note, selected a file and class, received a receipt, searched, promoted and reloaded the board. Alice also tagged, annotated, dismissed and restored her note. Wrong workspace sign-in failed. Downgrade denied writes. Revocation sent capture, search and promotion back to sign-in. Browser requests stayed on the test origin.
- **Hosted checks** on the original head reported one pass and the Phase 1 failure above. The local fix has no hosted result yet.

```json
{"workspace":"north-synthetic","actor":"alice","captureId":"memo","id":"9fc3a471-791c-4a1d-9a47-7fd858137129","digest":"6abf4734a83b3291d5574f788b34475bed406498b917ed2c94e7ebac66224e2b","status":"received"}
```

## Decisions made

- Assumed: one workspace per browser session. Switching signs out and requires another workspace's one-time file. This keeps the server-selected workspace and actor bound together.
- Assumed: online multipart uploads can reserve one 128 MiB slot each in memory, four per workspace. No provisional data survives a disconnect. T2 owns resumable staging. T1 syncs files and directories before committing receipt visibility and reclaims orphan files on startup under the write lock.
- Synthetic-only fixture setup issues ordinary grants in disposable directories. There is no web login bypass. Operator files live beside the data directory and the database stores digests. The local operator and filesystem are trusted. Keep the operator files separate from future backup packs.
- The pinned Astro dependency tree needed scoped overrides for SVGO's css-select and css-what to clear npm audit. Playwright installs the pinned shell explicitly with npm install scripts disabled.
- Format checks use container signatures and structural fields. Serving all bytes as attachments avoids server media decoding and inline playback. Remote actions remain absent.

## Self-check

Self-check: 5 found and fixed across two passes. Distinguished preflight from completed capture in audit, attributed denials to the authenticated workspace, separated grant delivery from app storage, exposed the strictest class on shared file descriptors and prevented edits during a pending form submission. The cleanup pass removed redundant casts and normalized TypeScript formatting. Rechecked the owned diff, evidence and PR prose. No out-of-scope changes.

## For GBrain (lead to promote)

The locked headless shell installed directly on Ubuntu 26.04.1 with existing libraries. Recheck system dependencies on a bare host. Keep the Phase 0 package outside root workspaces.
