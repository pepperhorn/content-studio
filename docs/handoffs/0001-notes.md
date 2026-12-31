# Phase 0 implementation notes

## GitHub Actions requested on 2026-12-31

Extend PR #1 with a workflow for the existing phase 0 verification. The user chose to build CI before merging. This note extends the dispatch handoff's scope to `.github/workflows/phase-zero.yml`. Leave the approved spike and its dependency pins intact.

- Run a single named check, `Phase 0 build and test`, for pull requests targeting `main` (including drafts) and pushes to `main`. Use GitHub's Linux x64 runner and the spike's pinned Node version.
- Run the documented clean install with scripts disabled, then `npm test` in `spikes/phase-zero`. Use read-only contents permission and disable checkout credential persistence. Pin maintained first-party actions to verified release SHAs.
- Keep deployment, external service access and repository secret configuration outside the workflow.
- Validate the workflow and run the documented local command. Push the branch to PR #1 and report the new head, local proof and CI check name. Keep the PR in draft. The lead will check CI, configure the observed check name, and arrange a fresh review.
