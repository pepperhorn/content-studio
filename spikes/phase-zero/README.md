# Phase 0 local runtime check

Run from this directory on Linux x64 with Node 26.13.1 and npm 11.20.0.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

The lockfile pins Astro 7.5.5, @astrojs/node 11.2.3, Drizzle ORM 0.45.4 and
better-sqlite3 13.2.0. Use the packaged SQLite binary on this platform.
A plain install can attempt a native rebuild. Other platforms are untested.

The test builds Astro in middleware mode with telemetry disabled. The harness
sets a synthetic subject before each request to one ephemeral loopback port.
It checks both workspaces, forged identity, empty denials and public assets.
The subject is test state. Never expose this listener to other clients.

One worker commits the first job and waits. The harness checks the result,
revokes membership and releases the worker to process the second job.
The worker has a ten-second limit. A second run throws while the worker waits.
Both runs check worker exit, HTTP and database closure, and removal of the
new temporary directory including SQLite sidecar files. The local build and
dependencies remain in ignored directories.

See the [runtime decision](../../docs/decisions/0001-local-runtime.md) and
[remaining phase 0 gates](../../docs/phase-0.md). This fixture uses no real
identities, provider connections or durable job leases.
