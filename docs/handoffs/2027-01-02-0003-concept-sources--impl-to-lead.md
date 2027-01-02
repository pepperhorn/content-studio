# Handoff 0003 — Read concept sources on mobile

- **Date:** 2027-01-02
- **Type:** return
- **Item:** 0003 · [Dispatch](2027-01-02-0003-concept-sources--lead-to-impl.md) · [Phase 1 AC6](../specs/0002-capture-and-archive.md#2-capture-triage-and-replay)
- **Branch:** `orch/0003-concept-sources` targeting `main`
- **Worktree:** `/home/t3box/.t3/worktrees/content-studio/t3-ca9c8966-cc362703fbc5b94e`
- **Base:** `50b423b` (dispatch commit)
- **PR:** [Draft #5](https://github.com/pepperhorn/content-studio/pull/5)
- **Status:** closed

## Goal and scope

Open a concept from the read-only board, read its linked captures in order and return to the board. This change covers the web client, DOM and source presentation helpers, root page, mobile browser tests and 0003 handoffs. It uses the current workspace request helper. Server contracts, permissions, storage, deployment and private data stay outside this item.

## Return

- **Outcome:** done
- **Commits:** `8213c2f` through `2be9ee8815` plus this handoff.
- **Self-check:** 2 found and fixed. At `9487b63`, the focused tests reproduced a closing parenthesis in a URL and an owner returning to Capture on browser Forward after switching to Inbox. Both regressions pass on the final code. The second pass and the review round self-check found no further issues.
- **Cleanup:** Removed an unnecessary branch in tab rendering and skipped focus lookup on ordinary board loads. In the review round I reused the HTTP(S) check and board link locator. Both suites passed before and after cleanup.

## Review round 1

I reproduced [R1a-1 through R1a-3](https://github.com/pepperhorn/content-studio/pull/5#pullrequestreview-6588525501) on `37c7d811af4077be8939f4af5bdc7fb88664b40b` with only the mobile tests changed. All three focused tests failed there and passed on `2be9ee8815`. The preview used synthetic workspaces and Chromium at 390 × 844. I inspected link targets without opening them.

- **R1a-1 (blocker) — addressed for re-review.** The old matcher only recognized a parenthesis immediately before the URL. It kept the trailing `)`, `]` and `”` in three targets, lost a bracketed IPv6 link and merged three adjacent links. The [note test](../../tests/phase-one/browser.test.ts#L400) now checks all nine targets and the exact multiline text. The scanner pairs delimiters inside each URL, stops at an unmatched closing delimiter or quote and leaves sentence punctuation in the note. The standalone source folder and catalog links still pass.
- **R1a-2 (cleanup) — addressed.** Direct entry lacked the board entry’s focus target. The viewer’s focus assertion failed after pressing Enter on Back to concepts. The existing `returnTo` field now carries the selected ID when returning from a direct URL. The matching link receives focus.
- **R1a-3 (cleanup) — addressed.** The Concepts tab replaced the detail entry with a duplicate board. Browser Forward stayed on the board. Both controls now use the same history handler. Forward restores the original URL and the “North star” source.
- **R1a-4 (note) — deferred at the lead’s request.** Login still opens the default tab. The viewer’s signed-out direct visit and second-workspace checks passed.

I used these commands for the failing and passing replays.

```sh
npm run build
node --test --test-name-pattern='mobile viewer|concept navigation|note links' tests/phase-one/browser.test.ts
```

## Proof of done

The [mobile tests](../../tests/phase-one/browser.test.ts#L258) used Chromium at 390 × 844 on an ephemeral loopback port with synthetic fixtures and Node 26.13.1.

- **Base failure.** Built the unchanged app at `50b423b` after the acknowledgement, with only the new test added. The viewer saw “Paper boat” on the board. The assertion for exactly one link with that name failed with `0 !== 1`. No source detail was reachable.
- **Board and order — pass at 2be9ee8815.** A viewer pressed Enter on “Paper boat” and saw its title, Synthetic class, “Sail sketches” and “Untitled” in promotion order. Browser Back restored focus to the link. After Forward and reload, Back to concepts let the viewer open “Open sea” with only its own note and tide link.
- **References — pass.** The note retained its line breaks. The standalone folder URL with a query, an inline HTTP map URL in parentheses and the saved catalog URL all had the expected link targets. No horizontal overflow or off-origin request occurred. The runner blocks and reports any off-origin request.
- **Navigation and recovery — pass.** Direct entry and reload restored the selection. The [owner test](../../tests/phase-one/browser.test.ts#L347) delayed and failed one source while the other loaded. It verified the unavailable message, Back and Forward through Inbox and the unchanged capture draft. An empty board response on direct entry showed an unavailable concept. Back to concepts reopened the board and a retry showed the previously unavailable source.
- **Session and workspace — pass.** Reopening the URL after sign-out left the board hidden and empty. A second workspace had zero ideas, an empty board and none of the first workspace’s notes or titles.
- **Verification — pass.** Phase 0 passed both cleanup paths. Phase 1 passed lint, typecheck, build, audit, secret scan, 3 migration tests, 27 service tests and 16 browser/PWA tests.

## Verify with

The original base comparison used the first two commands with the viewer test present. The last command covered both original journeys.

```sh
npm run build
node --test --test-name-pattern='mobile viewer' tests/phase-one/browser.test.ts
node --test --test-name-pattern='mobile viewer|concept navigation' tests/phase-one/browser.test.ts
```

I ran these checks before and after cleanup.

```sh
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

## Decisions made

- Assumed: Use `/?workspace=…&concept=…` and same-document history to preserve drafts. The selected ID must match a board record before any capture read. A direct visit can return to the board even without prior history.
- Assumed: Open HTTP(S) references in a separate tab without an opener or referrer so the viewer keeps the concept open. Keep surrounding punctuation in the note.
- Assumed: A comma or semicolon directly before another HTTP(S) URL separates two references. Keep commas and semicolons inside other URL paths or queries. Treat trailing sentence punctuation as prose.
- Create the source cards in board order before each read completes. A delayed response can only update its own card. Changing tabs detaches old cards and supersedes any pending board render.

## Open questions and follow-ups

The 0003 bulletin was absent at dispatch, before opening the PR and throughout the fix round. No open questions or out-of-scope findings. Hosted checks and standard review remain for the lead. Verification used the synthetic browser preview only. No device, private gateway or external reference was accessed.

**For GBrain (lead to promote):** None.
