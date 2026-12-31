# Phase 0 verification

See the [runtime decision](decisions/0001-local-runtime.md) and [delivery gates](IMPLEMENTATION.md). Use disposable synthetic records only.

## Local checks

- [x] Node 26.13.1 built-in SQLite 3.54.1 opened a temporary disk database, reported WAL and foreign keys enabled, and returned one matching FTS5 row. The Drizzle driver passed the same checks.
- [x] Install exact dependencies from a lockfile and build Astro SSR.
- [x] Render an authorized result through the built Node handler. Missing identity and a conflicting client header returned 401. A foreign workspace returned 403. Denials had empty bodies.
- [x] Write and search two workspaces. Verify that a foreign query reveals no matching text, identifiers or counts.
- [x] Process a queued local action in another process. Verify denial after membership revocation.
- [x] Repeat from an empty directory and document cleanup.

## Reproduce the disposable test

The reproducer is packaged in `spikes/phase-zero`. Run the commands inside that directory using Node 26.13.1 and npm 11.20.0 on Linux x64. The [required GitHub Actions check](https://github.com/pepperhorn/content-studio/actions/runs/52906120065/job/163792228966) passed on [PR #1](https://github.com/pepperhorn/content-studio/pull/1). Local verification passed on the merge candidate and again on `main` at `f814ee2`.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

Tested Astro 7.5.5, @astrojs/node 11.2.3, Drizzle ORM 0.45.4 and better-sqlite3 13.2.0. Plain npm ci attempted a native rebuild and failed because make was absent. The command above uses the packaged binary on this platform. Other platforms remain untested.

The harness injects synthetic subjects into the built middleware on loopback. Both authorized responses contained only the expected marker. The separate worker completed one job before membership was revoked and denied the next job. The test verifies temporary database, server and worker cleanup after both success and a controlled failure.

This checks fixture identity and a local state transition only. Production authentication, migrations, durable leases and provider contracts remain unverified.

## Capability matrix

No release pins or sanitized upstream contracts accompanied the spec. Unknown capabilities stay disabled. These are verification tasks, not assertions about provider support.

| Integration | Evidence needed before use | Safe fallback |
| --- | --- | --- |
| VideoFlow | Pinned release, documented brief and record schemas, scoped auth, policy denials, permitted formats, transcripts, edit plans, cutdowns, render status and correlation lookup | Keep a local brief. Require manual reconciliation for uncertain submissions. Block restricted and unknown media. |
| Postiz | Version, account scopes, supported destinations, scheduling, cancellation, receipt verification and lookup after timeouts | Keep a draft. Require independent delivery evidence. |
| CMS | Selected product and version, draft, preview and publish permissions, remote revisions and receipts | Retain reviewed copy locally. |
| Newsletter | Supported authorized interface and publication evidence | Prepare a manual package in phase 2. Export alone never completes delivery. |

## Private operator gates

- [ ] Record workspace roles, classifications, rights, permitted destinations and cost limits privately.
- [ ] Set retention, backup destinations, recovery point and recovery time objectives. Exercise a verified restore before using real data.
- [ ] Review sanitized release-specific contracts and denial fixtures. Keep provider spending, transfers, deployment and publication disabled throughout the spike.
