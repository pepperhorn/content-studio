# Capture preview

Use synthetic examples on a trusted, single-user development machine. Keep the browser and server on 127.0.0.1. Recording and offline capture use browser APIs. The local worker archives committed captures. External sends and publishing stay off. [AC2 and AC9](../specs/0002-capture-and-archive.md) still gate private intake.

## Clean setup and verification

Use Linux x64, Node 26.13.1 and npm 11.20.0 with curl, tar and sha256sum. From the repository root run

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:phase1
```

Verification provisions [age v1.3.1](https://github.com/FiloSottile/age/releases/tag/v1.3.1) under the user cache and requires a real encrypted round trip. See [backup and restore](recovery.md) for the installer, file layout and recovery drill.

On Ubuntu 26.04.1 the host already had the system libraries. Verification runs `playwright install chromium --only-shell` from the locked Playwright 1.66.1 package. It downloaded Chrome Headless Shell 161.0.8219.4 (revision 1260) into the user's Playwright cache. Ubuntu 24.04 CI runs `npx --no-install playwright install --with-deps chromium --only-shell` first to provision system libraries. The browser check fails if Chromium cannot launch. The audit and initial downloads need network access. Browser tests allow requests only to the ephemeral test origin.

The script also runs Biome, TypeScript, Astro check and SSR build, migration and operator tests, npm audit, Secretlint over the Phase 1 files, API and client tests, and a 390 × 844 Chromium journey. Test databases, grants and originals use disposable directories. The independent [Phase 0 checks](../phase-0.md) still run in their own package.

Before upgrading an existing directory, [back up and test a restore with the previous release](recovery.md#before-upgrading). Connecting applies migrations immediately.

## Start two workspaces

Run once in a new directory. Keep the value of `DATA` and the owner file paths for future operator commands. The commands print file paths and IDs. The sibling grants directory contains sensitive operator and client files, excluded from the application store. Keep it private, outside Git and backups of the store.

```sh
umask 077
DATA="$(mktemp -d)/studio"
studio_operator() { node packages/cli/operator.ts "$DATA" "$@"; }
grant_path() { node -p 'JSON.parse(require("node:fs").readFileSync(0,"utf8")).file'; }
NORTH=$(studio_operator '{"action":"bootstrap","workspace":"north","actor":"alice","synthetic":true}' | grant_path)
SOUTH=$(studio_operator '{"action":"bootstrap","workspace":"south","actor":"bob","synthetic":true}' | grant_path)
studio_operator '{"action":"policy","workspace":"north","classification":"synthetic","enabled":true}' "$NORTH"
studio_operator '{"action":"policy","workspace":"south","classification":"synthetic","enabled":true}' "$SOUTH"
studio_operator '{"action":"login","workspace":"north","actor":"alice"}' "$NORTH"
studio_operator '{"action":"login","workspace":"south","actor":"bob"}' "$SOUTH"
age_bin=$(sh scripts/phase-one/age.sh)
export PATH="$age_bin:$PATH"
node apps/worker/start.ts "$DATA" &
worker_pid=$!
npm start -- "$DATA"
```

Keep both processes on this data root. Port 5223 has a different browser origin from T2 on 5222. Finish pending drafts on their original origin before switching. Migration 003 adds the snapshot queue and history on first open.

Open [the preview](http://127.0.0.1:5223). Enter `north`, choose Alice's **login** file and sign in within five minutes. Paste a note, optionally add a file, choose Synthetic and save. Wait for Received and the capture ID. A failed online submission stays in the form for retry with the same ID until discard or navigation. Reloading loses an unsaved form. In Inbox, search for a word, edit tags or annotations and save. Check Dismissed only to restore dismissed items. Select one or more ideas and promote to a new or existing concept. Reload Concepts to check source IDs. Switch or sign out, then open `south` with Bob's login file. His inbox and board start empty.

Signing in again in the same browser profile replaces the previous session. Other signed-in tabs return to sign-in. Unsaved inbox edits survive searches and saves on other cards in the same tab. They disappear on reload, sign-out or session replacement. A conflicting edit leaves your draft visible and preserves the newer saved revision.

In Inbox, choose Request snapshot and keep the job ID. Check status until succeeded, then check for Archived on included ideas. The request needs an active owner or editor session through completion. After a terminal failure, check access, class policy, disk space, original files and the worker recipient before making a new request. See [recovery](recovery.md) for the offline check.

Stop the web process with Ctrl+C and the worker with `kill "$worker_pid"`. Restart with the same absolute data path. Use a fresh login file after logout or expiry. Delete consumed login files. For a disposable demo remove the dedicated temporary directory and its contents after stopping the server.

## Validate and import the synthetic production kit

Use the repository root and the same shell definitions as setup. Run these commands with the local owner file for `north` and Synthetic intake enabled. The preview can stay running. Only synthetic files are authorized for this drill.

```sh
studio_operator '{"action":"kit","workspace":"north","manifest":"tests/fixtures/phase-one/editorial/kit/kit.json","validateOnly":true}' "$NORTH"
studio_operator '{"action":"kit","workspace":"north","manifest":"tests/fixtures/phase-one/editorial/kit/kit.json","validateOnly":false}' "$NORTH"
```

Both commands report `fixture-v1`, the validation flag and five files. Validation writes only an audit event. Import commits the recipe, rights and workspace object links together. Reusing a version fails, even in validation mode. To rehearse another version, copy the entire [fixture directory](../../tests/fixtures/phase-one/editorial/kit) to a disposable location, change the version and point both commands to that manifest.

Use the [manifest](../../tests/fixtures/phase-one/editorial/kit/kit.json) as the field reference. Shot indices run from 1 to 8, durations use milliseconds and safe margins are fractions of frame dimensions. Required entries name production assets. Use a regular UTF-8 manifest and regular files in its directory, each up to 64 MiB. Asset formats, lengths and SHA-256 digests must match the manifest. Use descriptive credits and rights sources without local paths. The test video is for review only. The two silent WAVs, photo test pattern and part file have synthetic production permission. Clearance and expiry (Unix milliseconds or null) are recorded independently of permitted use. Importing an expired or revoked record preserves its history and grants no download. Kit-only files are unavailable through the capture endpoint.

## Recording and offline retry

Sign in online and wait for the shell to install before disconnecting. Only the static screen, scripts, manifest and icons enter Cache Storage. On a trusted development browser check **Allow synthetic storage** for the displayed actor and workspace. Each sign-in starts with storage off. Keep that tab open to reload offline during the session. If the tab or session is lost, sign in online again as the same person in the same workspace to find pending items. No browser record authorizes a request.

Switch or sign out immediately hides pending items and clears unsaved screen state even offline. A local marker blocks automatic reopening. The next connected load or reconnect revokes the old session. Until then the server may still hold a valid session. Restoring the queue requires an explicit login as the original actor in the original workspace. Signing out preserves queued data on the trusted device.

Choose Synthetic and press Record. Allow microphone access, pause, resume and stop. Play the original or enter both trim times in seconds and press Preview trim. Saving keeps the original intact and attaches the working range to the first audio file. Recordings stop at 62 MiB to leave room for the final slice. A slice that would cross 64 MiB is dropped. Download the original before leaving the tab if local storage is unavailable. Upload also works without a microphone or installation.

With storage enabled, recording checkpoints are incomplete until Stop finishes. After an interruption you can download the available bytes or discard them. An interrupted container may be unplayable. A finished but unsent recording can be downloaded and selected through Upload after reload. Press Save to inbox to queue the capture. While offline, check for Pending and reload the same tab. Reconnect and press Retry in the foreground. Syncing changes to Received only after a matching committed receipt. Failed preserves the original. Retry also recovers a lost receipt. Discard local copy removes only the browser copy. It cannot undo a completed capture. Received does not imply archived.

The 128 MiB profile budget includes metadata and every actor's pending files. Browsers may evict data or deny storage earlier. Use a separate trusted browser profile for each operator. Local Only and Cloud Eligible stay online only. The preview uses synthetic test bytes even for those policy checks.

## Android device checklist

Physical Android installation, the native share sheet and a hardware microphone remain untested. Automated Chromium tests submit actual multipart forms through the service worker. They do not install a native share target.

1. Use Chrome on an authorized device with access to the loopback preview on that device. Keep the server bound to 127.0.0.1. A different device origin requires separate operator approval. Open the preview, choose Install app in Chrome, launch it and sign in.
2. Use Android Share with synthetic text, a link and a supported file. Select Content Studio. Check the review, displayed workspace, title, text, reference and file names. Choose a class and Confirm share once. Verify one inbox item. Repeat with Discard. See [Chrome's share-target guide](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target).
3. Unconfirmed shares stay in memory for at most 15 minutes. A reload or worker shutdown can lose them sooner. If signed out, sign in and share again. If the share sheet or device cannot deliver the content, use Paste or Upload.
4. Repeat the recording and offline retry steps above using synthetic input. Record the Android and Chrome versions and outcomes separately from desktop automation.

## Local administration

The bootstrap command creates the first owner's operator file. Only the local operator command uses it. The database holds digests. Every class starts disabled. Synthetic workspaces allow only synthetic intake. The policy tests use synthetic bytes in separate workspaces configured for local and cloud classes. Disabling a class denies new intake and receipt replay. Authorized readers retain local access to existing items. The preview has no B2 client. Disabling any class used by a capture, kit or linked object blocks new and queued snapshots.

```sh
studio_operator '{"action":"member","workspace":"north","actor":"sam","role":"editor"}' "$NORTH"
studio_operator '{"action":"list","workspace":"north"}' "$NORTH"
SERVICE=$(studio_operator '{"action":"service","workspace":"north","actor":"sam","hours":1,"scopes":["capture","search","promote","snapshot","job"]}' "$NORTH" | grant_path)
```

Owners can set a different member's role to owner, editor, viewer, reviewer or publisher. Use remove to drop membership and credentials. Assigning owner generates a new operator file. Owners and editors may write. The other roles can only read. A service grant requires current membership and each requested scope, and lasts 1–24 hours. Rotate by issuing another grant and revoking the old ID. Use `list` for IDs, members and class policy. Revoke a session, login or service grant with `studio_operator '{"action":"revoke","workspace":"north","id":"ID_FROM_LIST"}' "$NORTH"`. Remove the obsolete file too. Session cookies expire after eight hours. There is no HTTP fixture login.

## REST, CLI and MCP

[OpenAPI 3.1](http://127.0.0.1:5223/v1/openapi.json) describes the running service. Under `/v1/workspaces/{workspace}`, exchange a login grant with POST login, same Origin and X-Studio set to login. GET profile returns the X-CSRF value for same-origin cookie writes including POST logout. The UI also sends X-CSRF on reads after loading the profile. A stale value returns 401 so a tab can detect that its session changed. Service clients send a Bearer grant instead. Upload operations share the capture scope. Other operation IDs below are their scopes.

| Operation | Route | Result |
| --- | --- | --- |
| capture | POST captures | workspace, actor, captureId, server id, digest and received status |
| beginUpload | POST uploads | committed receipt or digest and next sequence per file |
| uploadChunk | POST chunks | next sequence for this file |
| finalizeUpload | POST finalize | committed capture receipt |
| search | GET search?q=word&dismissed=false | count and items from that triage state |
| read | GET captures/{id} | capture, original descriptors and triage revision |
| triage | PATCH captures/{id} | updated item after replacing tags, annotation and dismissed with current revision |
| download | GET originals/{id} | authenticated binary attachment |
| promote | POST promotions | concept id and revision |
| board | GET board | concepts with source IDs and strictest linked class |
| snapshot | POST snapshots | 202 with job ID, state, attempts and nullable sequence and digest |
| job | GET jobs/{id} | same fields, with sequence and manifest digest after success |

Use JSON and a Content-Length. For files send multipart/form-data with a JSON string field named metadata and ordered file parts named file. Each descriptor in metadata.files contains format, length in bytes and lowercase SHA-256 digest. The server checks bytes and format signatures without decoding media. Text, JPEG, PNG, WAV, MP3, Ogg, MP4, WebM and PDF use lowercase format names. All files download as opaque attachments. URLs remain text. The caps are four files, 64 MiB each, 128 MiB total, 512 bytes for title, 64 KiB for text and 4 KiB for URL. Online multipart requests reserve 128 MiB each from the same 512 MiB workspace budget as resumable staging. Incomplete online requests leave no persistent staging. Startup removes unreferenced originals under the database write lock.

CLI and MCP share five commands. Pass the service file path and loopback port. The CLI takes one JSON argument object on standard input and returns status and result. Optional bytes is an ordered array of base64 strings matching input.files. Start the stdio MCP server with `node packages/mcp/server.ts "$SERVICE" 5223` and use tools/list and tools/call with the same names and arguments.

```sh
studio_call() { node packages/cli/studio.ts "$SERVICE" 5223 "$1"; }
echo '{"workspace":"north","input":{"captureId":"memo","classification":"synthetic","text":"paper sail"}}' | studio_call capture_create
echo '{"workspace":"north","input":{"q":"sail"}}' | studio_call workspace_search
echo '{"workspace":"north","input":{"requestId":"idea","sources":["SERVER_ID"],"target":{"title":"Sail"}}}' | studio_call concept_promote
echo '{"workspace":"north","input":{"requestId":"archive1"}}' | studio_call archive_export
echo '{"workspace":"north","input":{"id":"JOB_ID"}}' | studio_call job_get
```

Replace SERVER_ID with the capture id and JOB_ID with the snapshot job id. Reuse a snapshot requestId for the same job. Readers can inspect jobs in their workspace. Capture reads and search include archived independently of the original received receipt. To extend a concept, supply conceptId and revision in target instead of title. Identical captureId or requestId retries by the same workspace and actor return the original result. Changed input and stale revisions return 409. Errors include error and requestId. Status 400 means invalid input, 401 requires authentication, 403 denies access, 404 covers missing and foreign IDs, 413 indicates size and 429 indicates upload capacity.

## Resumable protocol

POST the same JSON capture metadata to uploads for Synthetic only. Optional trim contains start and end in seconds. A pending result has the request digest and an ordered next array. For each file send chunks in order from its next sequence, starting at zero. Use application/octet-stream, 1 MiB except for the final remainder. Query fields are captureId, digest, file (zero-based), sequence and chunkDigest (lowercase SHA-256 of the chunk). Identical repeats are harmless. Send captureId and digest as JSON to finalize. An identical begin or finalize after commit returns the same receipt. Changed metadata or conflicting chunk reuse returns 409.

SQLite tracks reservations, capture metadata, chunk lengths and digests. The server writes each acknowledged chunk into its file under `staging/<workspace>/<upload UUID>/` inside the external data directory. Keep staging and originals on the same filesystem. The server verifies the completed files outside the write transaction, rechecks access and the upload version, then hard-links verified bytes into originals before committing. Startup and periodic cleanup remove abandoned staging directories. A retry replaces any unacknowledged tail after an interrupted write. Unfinished uploads expire after 24 hours idle. Start with uploads again to resume or recreate an expired reservation. Retry from the same browser account and workspace. Class policy, membership and the current session or service scope are checked again on each step. The browser keeps pending data until the matching receipt or an explicit discard.

Migration 002 upgrades the merged v1 preview. If you ran the earlier unmerged T2 draft with SQLite chunk storage, start with a fresh disposable directory. Its draft v2 schema is incompatible with this revision.
