# Handoff 0003 — Open concepts and read their sources

- **Date:** 2027-01-02
- **Type:** quick
- **Ledger:** 0003
- **Branch:** orch/0003-concept-sources
- **Worktree:** created by T3
- **Base commit:** 40f2ddf4a22bfa0cd0a6d3176ab98804896151a7
- **PR base:** main
- **Port:** 5230 for a disposable loopback preview. Automated tests use ephemeral loopback ports.
- **Lead thread:** 3c8f59af-73e9-4797-b2e6-7d4eeb6ff5fb
- **Bulletin:** `docs/handoffs/0003-notes.md`
- **Status:** closed

## Goal

A viewer can open a concept from the board, read its linked captures and follow their saved references on a phone. The current board lists source IDs. The [Phase 1 concept and provenance scope](../specs/0002-capture-and-archive.md#2-capture-triage-and-replay) and [Phase 1 closeout](0002-notes.md) describe the existing read-only board. Continue that journey in one UI change. Use the normal UI owner and standard review because Simple eligibility excludes UI.

## Files you own

- `apps/web/src/client.ts`, focused presentation modules under `apps/web/src/`, and the existing page styles or markup as needed.
- `tests/phase-one/browser.test.ts` and this item's handoffs.
- Use the existing workspace-scoped `GET board` and `GET captures/{id}` reads from the normal browser request helper. Keep the root preview route and the existing API route shapes. Changes to server contracts, permissions, the schema, credentials, CI, dependencies and deployment are outside this handoff. Keep all fixtures synthetic.

## Acceptance criteria

- [ ] A viewer can open each board entry using an accessible, labeled control. Its detail view shows the concept title and class and the linked captures in source order. On a phone, the viewer can go back to the board and open the other entry.
- [ ] Show each capture's title, note and saved reference URL. Make HTTP(S) references in the note usable, including a source-folder URL on its own line. Preserve the note's line breaks. Use text DOM APIs and verified link schemes. A reference opens only on the user's action.
- [ ] A selected concept has a reloadable URL on the existing root. Keep workspace binding, existing sign-out behavior and browser navigation. Handle an unavailable concept or source with an understandable state and a route back to the board.
- [ ] Exercise the viewer journey on the running synthetic mobile preview. Verify that two concepts open independently with their own notes and references, back and reload work, and a session in another workspace sees none of those source records.

## Verify with

```sh
(cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test)
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

The targeted check opens a synthetic concept as a viewer, opens the linked capture details, and sees that capture's catalog URL and source-folder URL. On the base, selecting a concept cannot show these details. Describe the base assertion and the candidate replay. Record exactly which commands and viewport were exercised.

## Receiver ack

I will make board concepts open on a reloadable root URL and show their ordered capture notes and HTTP(S) references through the existing workspace reads. I will preserve session and draft behavior, exercise viewer navigation and isolation on the synthetic mobile preview, and return the verified branch as a draft PR.
