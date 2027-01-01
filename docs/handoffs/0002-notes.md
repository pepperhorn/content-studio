# Phase 1 implementation notes

The approved plan divides the work among T1, T2 and T3. Implement the tasks in order. Bind the application and automated preview to loopback. The [Phase 0 result](../phase-0.md) demonstrates the pinned runtime under a clean install with scripts disabled.

- T1 stores local originals in `packages/core/` within the approved file scope. Run the browser and local verify path on Ubuntu 26.04.1 as well as the Ubuntu 24.04 CI runner.
- T2 documents newly implemented upload operations in OpenAPI. Verify offline staging denial for Local Only and Cloud Eligible, duplicate and changed chunk handling, safe recording finalization, incomplete recording state and storage warnings.
- T3 documents export requests and job status in OpenAPI. Verify export-request parity across the four interfaces and deny queued work when the requesting member is removed or downgraded. Provision the pinned age CLI in setup and fail verification if the encrypt/restore check cannot run.

## T1 verified and merged

[PR #2](https://github.com/pepperhorn/content-studio/pull/2) landed at `2d7213e`. Both local verification suites passed before and after the merge. T1 binds each browser session to one workspace and keeps online uploads provisional only during the request. T2 must preserve that scope and add durable resumable staging under the approved offline policy. Record explicit browser and device results separately.

## T2 archive handoff

[PR #3](https://github.com/pepperhorn/content-studio/pull/3) passed both hosted checks at `b305ec3` and landed at `9a4c1a8`. Both local suites and the focused offline regressions passed before and after the merge. Carry the optional first-audio trim through snapshot and restore alongside the canonical capture data. The trim leaves the original bytes intact. The committed receipt gates browser cleanup. Pending browser drafts and resumable staging files are outside the committed archive. SQLite keeps upload metadata and staging lives under the external data root on the same filesystem as originals. Preserve the upgrade from a populated v1 directory in verification.

Browser verification used synthetic recordings and shares. Physical Android installation, native share delivery and microphone behavior still need a device test. The private demo uses the intake and restore gates in the approved spec.

## T3 verified and merged

[PR #4](https://github.com/pepperhorn/content-studio/pull/4) landed at `c133db9`. Both hosted checks, both local suites, and the focused lease and browser regressions passed. A separate loopback drill using a clean checkout and a local-only synthetic file recovered the same capture, original, concept and source link from the encrypted workspace pack and the encrypted SQLite backup with paired originals. Foreign keys and database integrity passed in both destinations. Operator credentials and memberships were absent from both restores.

The [recovery guide](../phase-1/recovery.md) covers the development drill. Private intake requires the operator's workspace, class, use and retention decision in the private ops repository. Live B2 and physical Android tests remain open.
