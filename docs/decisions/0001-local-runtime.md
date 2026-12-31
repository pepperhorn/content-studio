# ADR 0001 — Verify the local runtime before connecting services

- **Status** — Proposed
- **Date** — 2026-12-31
- **Work item** — 0001

## Context

The [specification](../SPEC.md) assigns transactional authority to one Studio node. The [first milestone](../IMPLEMENTATION.md) needs evidence that the web process and a separate worker can use the same on-disk database without leaking text between workspaces.

## Decision

Test a production Astro 7 server build with the Node adapter, Drizzle and a disposable SQLite file. Enable foreign keys and a bounded busy timeout on each connection. Verify WAL on disk. Keep workspace membership checks in the domain service and constrain search results before returning any text. Recheck the initiating actor's access when the worker runs.

Use two synthetic workspaces with distinct principals and searchable markers. Inject identity through a test harness controlled by the server. A client-supplied name, workspace ID or forwarded header cannot establish identity. The harness must remain isolated from public traffic.

## Alternatives considered

An in-memory database would miss file locking and process boundaries. A real identity provider would require private configuration and would make the test depend on another service. Defer both live authentication and remote storage.

## Consequences

Passing the smoke test establishes local compatibility only. Production proxy validation, durable leases, recovery, revocation across all interfaces and permission to transfer content require separate evidence. Keep every external integration disabled. Record versions, results and outstanding gates in the [phase 0 checklist](../phase-0.md).
