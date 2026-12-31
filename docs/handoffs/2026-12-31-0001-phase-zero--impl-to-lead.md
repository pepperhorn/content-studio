# Handoff 0001 — Phase 0 local runtime results

- Date: 2026-12-31 · Type: return · Status: closed
- [Dispatch and receiver ack](2026-12-31-0001-phase-zero--lead-to-impl.md) · [Spec](../specs/0001-phase-zero.md) · [Plan, T1](../plans/0001-phase-zero.md) · [Runtime decision](../decisions/0001-local-runtime.md)
- Branch: `orch/0001-phase-zero` · Worktree: created by T3 · [Draft PR #1](https://github.com/pepperhorn/content-studio/pull/1)
- Base: `main` at `ecf03eaf403880e48eb8b5f3c0b12784982c2c8e` · Ack and implementation: `8bcb7e0` through `85026a3`
- Outcome: done
- Self-check: 1 found and fixed. The loopback listener held the last subject while the worker ran. It now consumes the subject once as each request starts.

## Goal and scope

Reproduce the [preliminary spike](../phase-0.md) and verify all five T1 checks. Changes cover [spikes/phase-zero](../../spikes/phase-zero/), the dispatch acknowledgement and this return. The archive used two actors for two jobs and revoked one before the worker started. The packaged test uses one actor, one persistent worker and a committed revocation between jobs. It adds exact result checks, the full HTTP matrix, a shared membership check, SQLite assertions and failure cleanup.

## Verify with

Tested `85026a363f9cef898160cbd68685fc0b5b132d39` from a clean Git archive on Linux x64, Node 26.13.1 and npm 11.20.0. The lockfile matches the preliminary archive. A clean install added 210 packages. Astro 7.5.5 built the SSR handler with @astrojs/node 11.2.3. Drizzle ORM 0.45.4 used better-sqlite3 13.2.0.

```sh
cd spikes/phase-zero
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

## Proof of done

1. **HTTP passed.** The [built page](../../spikes/phase-zero/src/pages/index.astro) returned 200 with exactly one paragraph for each owner, `shared amber` for one/a and `shared violet` for two/b. Both foreign requests returned 403. Anonymous requests returned 401 with and without `x-user`. Both conflicting headers also returned 401. A POST to workspace `a` claimed subject `one` through its URL, cookie and JSON body. It returned 401 anonymously and 403 for subject `two`. All eight denials had empty bodies. No headers contained a marker.
2. **Search passed.** The [service](../../spikes/phase-zero/service.mjs) wrote both records. FTS5 matched both for `shared` before SQL scoping. Each owner got exactly its own row and each foreign search returned null. The build emitted no public client files.
3. **SQLite passed.** Both connections to the temporary file reported WAL, foreign keys on and a 1,000 ms busy timeout. Drizzle surfaced `SQLITE_CONSTRAINT_FOREIGNKEY` for membership in a missing workspace.
4. **Revocation passed.** Both rows started queued for one/a. The [worker](../../spikes/phase-zero/worker.mjs) committed job 1 as succeeded with output `processed`. The [harness](../../spikes/phase-zero/test.mjs) saw job 2 still queued, revoked membership and confirmed the commit. Search returned null before the worker resumed. Job 1 stayed unchanged. Job 2 ended in `denied` with null output. The worker exited 0 within ten seconds.
5. **Cleanup passed.** A second run threw a specific error after job 1 while the worker waited. Both runs verified worker exit 0, a closed listener, closed SQLite handles and removal of only the newly created fixture directory. The harness reported `success cleanup verified` and `controlled failure cleanup verified`.

## GitHub Actions amendment

The [scope amendment](https://github.com/pepperhorn/content-studio/blob/69312e9de686f4edef2d8c705d206563145e0501/docs/handoffs/0001-notes.md) adds the [Phase 0 workflow](../../.github/workflows/phase-zero.yml). Its only job, `Phase 0 build and test`, covers pull requests to `main`, including drafts, and pushes to `main`. It reads the spike's Node pin, grants read-only access to contents and disables checkout credential persistence and setup-node’s automatic cache.

I matched the full commit IDs against the official [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) and [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) release tags with `git ls-remote`.

`actionlint .github/workflows/phase-zero.yml` passed with actionlint 1.7.12. Local YAML assertions checked both triggers, permissions, job name, runner, working directory, checkout settings, Node version and commands. All five T1 checks passed on a clean export of `b2059b22cd99f2280d76b1bc58280131a30283d8` with the same runtime. The spike files are unchanged. The CI self-check found no further issues. The lead will verify the hosted run and configure the required check.

## Regression checks

Ran `node test.mjs` in separate disposable copies of the tested build. Each change below produced the expected exit 1. The unchanged candidate passed the same assertions.

- Removing the workspace predicate from search returned violet alongside amber and failed exact row equality.
- Forcing `allowed = true` in `processJob` left job 2 succeeded with output instead of denied with null output.
- Adding amber to `dist/client/leak.js` failed the client scan.
- Delaying job 1 by 30 seconds triggered the ten-second kill. The exit check saw `SIGKILL` and the temporary parent directory was empty afterward.

## Decisions made

- Assumed: use a ten-second worker deadline and a one-second SQLite busy timeout — T1 requires finite bounds and the preliminary connection waited one second.
- Assumed: use GitHub's `ubuntu-24.04` x64 runner with a ten-minute job limit — this keeps the runner release stable and bounds install and build time.
- The worker signals only after commit. An explicit stop message lets it close SQLite on the controlled failure path. Waiting for IPC close after disconnect hung in an early local run, so the harness checks process exit.
- The harness sets the subject for one sequential request at a time. The listener binds only to an ephemeral port on 127.0.0.1.

## Open questions and follow-ups

None for T1. Other platforms, production identity, durable leases, private policy and provider capabilities remain outside this test. See the [phase 0 checklist](../phase-0.md).

For GBrain (lead to promote): the packaged SQLite binary worked with the documented install flags on this platform.
