# WIP Ledger

> Single writer: the **lead**, on the main branch only. Implementers report status through their return handoff.
> Status: proposed · specced · planned · dispatched · in-review · changes-requested · ready · merged · closed · blocked · parked
> Waiting on: `child <clientRequestId>` · `review <clientRequestId>` · `ci` · `human: <why>` · `deps: <blockers and waits>` · `lead: <next action>`. Set it on every status change. Use `clientRequestId` in cells and log the full `taskId` and `childThreadId`. A row needs the lead when it starts with `lead`, or when it's empty and Status is dispatched, in-review, changes-requested, ready, or merged. The lead's Stop hook won't let the lead end its turn while any row needs it.
> Autonomy: `gated` · `item` · `e2e`, the level the human set for the item. Empty means `gated`, and quick items are always `gated`. See `LEAD.md`, Autonomy.
> GBrain: the Log line that closes a row ends with `GBrain: <slugs>`, `GBrain: none` (nothing worth keeping) or `GBrain: pending` (unreachable, still to write back).
> Type: normal items have a spec and plan. Quick items have the title prefix `[quick]` (no spec or plan, a short handoff). PRs adopted by `orch-sweep` have the prefix `[pr]`.

Next ID: 0003

## Active

| K | Title | Status | Waiting on | Autonomy | Owner (provider/model) | Branch | PR | Worktree | T3 request | Spec | Plan | Latest handoff | Updated |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|


| 0002 | Phase 1 secure capture and archive | proposed | review 0002-specreview-r1 | gated | lead | | | | | docs/specs/0002-capture-and-archive.md | | | 2026-12-31 |

## Done / closed

| K | Title | PR | Merged | Notes |
|---|---|---|---|---|
| 0001 | Phase 0 local runtime spike | https://github.com/pepperhorn/content-studio/pull/1 | 2026-12-31 | PR #1 https://github.com/pepperhorn/content-studio/pull/1 merged at f814ee25b869389356b2e603fb413127a7768933. Required hosted Phase 0 build and test passed. Candidate merged into f545b60 and main f814ee2 both passed cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test. No worktrees kept. This verifies the local runtime, with no live deployment verification. |

## Suggestions

> Lead-curated ideas: next steps, improvements, code efficiencies, stack changes, risks. Each needs evidence (file:line, a measurement, or a link). Status: `new` · `accepted → NNNN` · `declined: <why>` · `done`. Keep declined rows so they aren't suggested again. Track PRs by number in the PR column of Active or Done rows, or by head branch `orch/K-…` matching an Active key `K` or its bare item ID `NNNN`.

| S | Kind | Suggestion | Evidence | Effort (S/M/L) | Value | Source | Status |
|---|---|---|---|---|---|---|---|

Last health scan: never

## Cleanup

> Real but rare findings that reviews deferred, one row each. ID: `<PR>/<finding>`, e.g. `42/R1a-2`. Deferred: how many cleanup runs didn't reach it. Status: `open` · `fixed` · `no longer applies` · `accepted risk`. See `LEAD.md`, Ledger rules.

| ID | Module | Finding | Evidence | PR | Date | Deferred | Status |
|---|---|---|---|---|---|---|---|

## Log
<!-- One line per status change, newest first: YYYY-MM-DD NNNN old→new — note. Closing: YYYY-MM-DD NNNN merged→closed — note. GBrain: <slugs> | none | pending -->
2026-12-31 0002 — User asked to continue Phase 1 until the next private demo is ready to test. Spec draft 19c3c1be5d4c9b84dcad4cb23e57eab88892afa5 blob aec5d00b17eb22971417b6d126befd7ee9765285. Independent spec review Anthropic Claude Sonnet 5.6 task node:delegated-task:command%3Amcp%3Af73682c7-6940-45cd-9333-1b19e19b83fb%3Adelegate-task%3A0002-specreview-r1 thread thread:delegated-task:command%3Amcp%3Af73682c7-6940-45cd-9333-1b19e19b83fb%3Adelegate-task%3A0002-specreview-r1.
2026-12-31 0001 ready→closed — PR #1 https://github.com/pepperhorn/content-studio/pull/1 merged at f814ee25b869389356b2e603fb413127a7768933. Required hosted Phase 0 build and test passed. Candidate merged into f545b60 and main f814ee2 both passed cd spikes/phase-zero && npm ci --ignore-scripts --no-audit --no-fund && npm test. No worktrees kept. This verifies the local runtime, with no live deployment verification. GBrain: projects/content-studio/outcomes/0001-phase-zero
2026-12-31 0001 in-review→ready — Hosted Phase 0 build and test passed. Gate outcome human, low risk, 292 lines, targeted tests, protected CI and dependencies, merge deploys. Approval and exact checks/local verify policy requested for the current revision.
2026-12-31 0001 — review: round=2 seat=a coverage=delta, thread thread:delegated-task:command%3Amcp%3A0e5286fd-d67f-4b57-ad40-a3895cd54c7d%3Adelegate-task%3A0001-review-r2-a, Anthropic, sha=6444724455d59de35114addab44def5dd1f59f8c, https://github.com/pepperhorn/content-studio/pull/1#pullrequestreview-6570554381
2026-12-31 0001 dispatched→in-review — PR head 6444724455d59de35114addab44def5dd1f59f8c, 292 lines, one seat, CI passed. Two recorded assumptions. High tier delta review task node:delegated-task:command%3Amcp%3A0e5286fd-d67f-4b57-ad40-a3895cd54c7d%3Adelegate-task%3A0001-review-r2-a, thread thread:delegated-task:command%3Amcp%3A0e5286fd-d67f-4b57-ad40-a3895cd54c7d%3Adelegate-task%3A0001-review-r2-a, claude-sonnet-5-6 Anthropic. Worktree /home/t3box/.t3/worktrees/content-studio/t3-79cec9cd-323564ba7755a003, starting branch t3/0001-review-phase-0-ci-revision.
2026-12-31 0001 — PR #1 CI revision 6444724455d59de35114addab44def5dd1f59f8c adds only workflow and return evidence. Phase 0 build and test passed on GitHub Actions: https://github.com/pepperhorn/content-studio/actions/runs/52906120065/job/163792228966. Prior approval applied to b2059b22cd99f2280d76b1bc58280131a30283d8 only.
2026-12-31 0001 blocked→dispatched — Human authorized CI with Build ci. Bulletin 69312e9. Existing implementer resumed for PR #1. Task node:delegated-task:command%3Amcp%3A0e5286fd-d67f-4b57-ad40-a3895cd54c7d%3Athread-send%3A0001-impl-ci-r1 thread thread:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-impl-r1, OpenAI gpt-6.3-astra. Prior head b2059b22cd99f2280d76b1bc58280131a30283d8.
2026-12-31 0001 in-review→blocked — Draft PR approved at b2059b22cd99f2280d76b1bc58280131a30283d8. Independent clean npm ci and npm test passed on Linux x64. Gate recorded human, low risk, 263 lines, targeted tests, protected dependency files and deployment on merge. No checks reported and REQUIRED_CHECKS stays unconfirmed as requested. VERIFY_CMD still TODO. Public asset note: the build emitted no public files. Keep the approved draft and implementation worktree.
2026-12-31 0001 — review: round=1 seat=a coverage=full, thread thread:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-review-r1-a, Anthropic, sha=b2059b22cd99f2280d76b1bc58280131a30283d8, https://github.com/pepperhorn/content-studio/pull/1#pullrequestreview-6570094194
2026-12-31 0001 dispatched→in-review — PR head b2059b22cd99f2280d76b1bc58280131a30283d8, one assumption. Gate counts 263 lines and one seat. Input /home/t3box/.cache/project-tmp/content-studio/tmp.YmXE3jGrnX/pr-1-gate.json. High tier review task node:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-review-r1-a, thread thread:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-review-r1-a, claude-sonnet-5-6 Anthropic. Worktree /home/t3box/.t3/worktrees/content-studio/t3-f7632c0c-668324bd22f3a7ca, starting branch t3/0001-independent-review-of-phase-0-draft.
2026-12-31 0001 — Draft PR returned at b2059b22cd99f2280d76b1bc58280131a30283d8. Code tested on 85026a363f9cef898160cbd68685fc0b5b132d39. Only return handoff added at PR head. Five checks passed on Linux x64, one assumption on timeouts.
2026-12-31 0001 planned→dispatched — Implementation task node:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-impl-r1 thread thread:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-impl-r1, gpt-6.3-astra OpenAI high. Worktree /home/t3box/.t3/worktrees/content-studio/t3-1d1d3772-924636a61c3ac98a, starting branch t3/0001-implement-phase-0-compatibility.
2026-12-31 0001 — Plan review r3-b Alibaba Qwen4 Max APPROVED on e43e94e4ef8aa725a177d8468b174fe1be1dd57c, blob a7b7ac94ad7cef6626ca1d77f68013eeb7ccc650. No remaining findings. Both seats approved. Worktree /home/t3box/.t3/worktrees/content-studio/t3-44a1453e-05fe81fa0f8c25a1 on t3/0001-confirm-revised-phase-0-plan.
2026-12-31 0001 — Plan review r3-a Anthropic Sonnet 5.6 APPROVED on e43e94e4ef8aa725a177d8468b174fe1be1dd57c, blob a7b7ac94ad7cef6626ca1d77f68013eeb7ccc650. R2a-1 through R2a-3 resolved. Include preliminary archive path in the dispatch brief. Worktree /home/t3box/.t3/worktrees/content-studio/t3-0fb9e276-f7ecc592b40b3ef3 on t3/0001-confirm-revised-drizzle-acceptance.
2026-12-31 0001 — Plan commit e43e94e4ef8aa725a177d8468b174fe1be1dd57c, blob a7b7ac94ad7cef6626ca1d77f68013eeb7ccc650. Seat a Anthropic claude-sonnet-5-6 task node:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-planreview-r3-a thread thread:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-planreview-r3-a. Seat b Alibaba qwen4-max task node:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-planreview-r3-b thread thread:delegated-task:command%3Amcp%3Ab2da381d-a4d6-4fb1-a3a4-07d0664f2fd3%3Adelegate-task%3A0001-planreview-r3-b.
2026-12-31 0001 — Plan review r2-b Alibaba Qwen4 Max APPROVED on 849eb5a612e2f941a9932c8093196dc28da5f63e and blob 1dc6a20264c8ed8093110a521a2ffb84a838749f. Independently reproduced the preliminary archive. Update base metadata and distinguish preliminary proof from T1. Worktree /home/t3box/.t3/worktrees/content-studio/t3-3571671b-ee4967106048b044 on t3/0001-independent-revised-plan-review.
2026-12-31 0001 — Plan review r2-a Anthropic Sonnet 5.6 REVISE on 849eb5a612e2f941a9932c8093196dc28da5f63e and blob 1dc6a20264c8ed8093110a521a2ffb84a838749f. Original blockers resolved. R2a-1 restore the explicit Drizzle requirement. R2a-2 assert HTTP 200 content for each authorized fixture. R2a-3 record versions and cleanup. Worktree /home/t3box/.t3/worktrees/content-studio/t3-3fc37c6f-a237afa4c74c0ded on t3/0001-revised-plan-review.
2026-12-31 0001 — Revised plan commit 849eb5a612e2f941a9932c8093196dc28da5f63e, blob 1dc6a20264c8ed8093110a521a2ffb84a838749f. Seat a Anthropic claude-sonnet-5-6 task node:delegated-task:command%3Amcp%3A36c305ac-1446-4308-948f-ec06799be7fe%3Adelegate-task%3A0001-planreview-r2-a thread thread:delegated-task:command%3Amcp%3A36c305ac-1446-4308-948f-ec06799be7fe%3Adelegate-task%3A0001-planreview-r2-a. Seat b Alibaba qwen4-max task node:delegated-task:command%3Amcp%3A36c305ac-1446-4308-948f-ec06799be7fe%3Adelegate-task%3A0001-planreview-r2-b thread thread:delegated-task:command%3Amcp%3A36c305ac-1446-4308-948f-ec06799be7fe%3Adelegate-task%3A0001-planreview-r2-b.
2026-12-31 0001 — Plan review r1-b Alibaba Qwen4 Max APPROVED on 5bec94494a475e02239329c4d0713e0d6a4137a3, blob c110a1e3b44e2bd1cf891765afb99157887bccc4. Timeout, worker sequence, template and loopback addressed in eec414b. State npm test builds SSR and give the starting artifact path in the dispatch handoff. Worktree /home/t3box/.t3/worktrees/content-studio/t3-0795e0d3-3f229afb27a3015e on t3/0001-independent-phase-0-plan-review.
2026-12-31 0001 — Plan review r1-a Anthropic Sonnet 5.6 REVISE on 5bec94494a475e02239329c4d0713e0d6a4137a3 and blob c110a1e3b44e2bd1cf891765afb99157887bccc4. R1a-1 gate-readable templates, R1a-2 loopback and server fixture identity, R1a-3 ordered worker revocation checks. Tighten isolation, cleanup and SQLite verification. Worktree /home/t3box/.t3/worktrees/content-studio/t3-3de0e0c9-f4d8a3b698846477 on t3/0001-phase-0-plan-review.
2026-12-31 0001 — Plan commit 5bec94494a475e02239329c4d0713e0d6a4137a3, blob c110a1e3b44e2bd1cf891765afb99157887bccc4. Seat a Anthropic claude-sonnet-5-6 task node:delegated-task:command%3Amcp%3A34b40ad8-5656-41de-8c9d-7fbfd0199edf%3Adelegate-task%3A0001-planreview-r1-a thread thread:delegated-task:command%3Amcp%3A34b40ad8-5656-41de-8c9d-7fbfd0199edf%3Adelegate-task%3A0001-planreview-r1-a. Seat b Alibaba qwen4-max task node:delegated-task:command%3Amcp%3A34b40ad8-5656-41de-8c9d-7fbfd0199edf%3Adelegate-task%3A0001-planreview-r1-b thread thread:delegated-task:command%3Amcp%3A34b40ad8-5656-41de-8c9d-7fbfd0199edf%3Adelegate-task%3A0001-planreview-r1-b.
