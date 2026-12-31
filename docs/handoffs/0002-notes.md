# Phase 1 implementation notes

The approved plan divides the work among T1, T2 and T3. Implement the tasks in order. Bind the application and automated preview to loopback. The [Phase 0 result](../phase-0.md) demonstrates the pinned runtime under a clean install with scripts disabled.

- T1 stores local originals in `packages/core/` within the approved file scope. Run the browser and local verify path on Ubuntu 26.04.1 as well as the Ubuntu 24.04 CI runner.
- T2 documents newly implemented upload operations in OpenAPI. Verify offline staging denial for Local Only and Cloud Eligible, duplicate and changed chunk handling, safe recording finalization, incomplete recording state and storage warnings.
- T3 documents export requests and job status in OpenAPI. Verify export-request parity across the four interfaces and deny queued work when the requesting member is removed or downgraded. Provision the pinned age CLI in setup and fail verification if the encrypt/restore check cannot run.

## T1 verified and merged

[PR #2](https://github.com/pepperhorn/content-studio/pull/2) landed at `2d7213e`. Both local verification suites passed before and after the merge. T1 binds each browser session to one workspace and keeps online uploads provisional only during the request. T2 must preserve that scope and add durable resumable staging under the approved offline policy. Record explicit browser and device results separately.
