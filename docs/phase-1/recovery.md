# Local archive and recovery drill

Start with the [synthetic preview](preview.md). Use only disposable fixture data until an operator records the authorized development workspace, operator, purpose, classes, retention and restore evidence in private operations. The first private intake is online on loopback, with local-only references or approved media. Keep credentials, backups, keys and all working directories outside Git. No external sends are configured.

## Before upgrading

Opening a store runs migrations. Before pointing **any** new command, web process or worker at an existing directory, stop writes and use the previous release to take an encrypted backup of the database and originals. Use the [backup commands below](#back-up-the-database-and-originals) and verify a fresh restore with that same release. Check the source links and original hashes. Retain that untouched encrypted backup and its separately held identity. Rehearse the upgrade on a separate copy. For rollback, stop the new processes and restore the untouched backup into a fresh directory with the previous release. Recheck the contents before claiming access. Changes after the backup need separate reconciliation.

## Set up age on Linux x64

The local check and Ubuntu CI use [the official age v1.3.1 release](https://github.com/FiloSottile/age/releases/tag/v1.3.1). The [installer](../../scripts/phase-one/age.sh) checks the Linux amd64 tarball against the pinned SHA-256 from the release, extracts age and age-keygen under `$HOME/.cache/content-studio/v1.3.1` and checks the version. Missing tools, a digest mismatch or a failed round trip fail verification. Remove a damaged cached tarball before retrying.

In the preview shell, with DATA still set, create a disposable key pair for this drill. Use operator-managed files for an approved workspace. Retain the identity separately from the worker and store. The worker only needs the public recipient file.

```sh
umask 077
age_bin=$(sh scripts/phase-one/age.sh)
export PATH="$age_bin:$PATH"
DRILL=$(mktemp -d)
age-keygen -o "$DRILL/identity" 2>/dev/null
age-keygen -y "$DRILL/identity" > "$DRILL/recipient"
```

For an encrypted drill start the worker with the recipient instead of the preview's plaintext synthetic worker. Stop the previous worker first. Use the same DATA as the running web preview.

```sh
node apps/worker/start.ts "$DATA" "$DRILL/recipient"
```

A worker without a recipient can only write synthetic packs. Keep those in disposable fixtures. A private workspace requires a recipient even when empty. Use the same pinned tools in every shell.

## Verify and restore a workspace

Request a snapshot from Inbox or the CLI. Look up the job with job_get and record the successful sequence and digest separately. Stop the worker with Ctrl+C when done. Replace DIGEST below with that digest. Use the absolute external paths in the commands. For a plaintext synthetic pack omit the final identity argument from both commands.

```sh
PACK="$DATA/archives/north/DIGEST"
node packages/cli/verify.ts "$PACK" "$DRILL/identity"
node packages/cli/recovery.ts restore-pack "$PACK" "$DRILL/from-pack" "$DRILL/identity"
```

The verifier needs installed Node dependencies and, for encrypted files, age. It opens no database and needs no running server. Keep the directory name, the SHA-256 of the decrypted UTF-8 manifest. Compare it with the trusted job digest. Checksums alone cannot establish the source of a pack. Versions 1 and 2 use manifest.json and objects/&lt;sha256&gt;, each with an added .age suffix when encrypted. The manifest lists prior digests in sequence order, the immediate predecessor, workspace, creation time in Unix milliseconds, rights and recovery use. Each capture includes its original text, URL, ordered object IDs, optional first-audio trim in seconds and triage. Concepts list source IDs and promotion receipts retain actor and revision. Embedded data inherits the enclosing class. Audit entries carry no content or credentials. The verifier checks schema, lineage structure, references, linked classes, lengths, formats and digests. It rejects unsupported versions, deletion fields and incomplete projections. It does not require the earlier packs.

Local pack version 2 adds workspace kit versions, importing actors, recipes, rights and asset links. SQLite schema 4 stores those links against the original objects. The verifier accepts Phase 1 packs (version 1) and the restore command also accepts Phase 1 backups (SQLite schema 3). Restore checks the original schema and reference graph, inactive access state and object hashes before opening the staged backup for migration. Pack recovery verifies the recorded format before inserting the records. Neither path needs intake enabled. Check kit versions, rights, asset counts and original digests alongside captures and concepts.

SQLite commits the next sequence, digest, job success and archived flags together. The highest committed sequence is current. The worker renews a 60-second lease before each write. Another worker can reclaim an expired attempt. Three attempts exhaust the job. An interrupted export leaves the prior committed pack current. Ignore uncommitted directories even if they have a manifest. With all processes stopped, inspect leftover .snapshot-, .backup- and .recovery- directories before removing abandoned scratch data. Never remove a referenced pack. Keep previous packs separately when moving a recovered instance.

The preview has no remote configuration. The [B2 S3-compatible](https://www.backblaze.com/docs/cloud-storage-s3-compatible-api) adapter requires an explicitly enabled workspace, one dedicated private bucket, archive authorization and an injected bucket-scoped client. Tests supply only an in-memory double. Remote copies exclude audit, local content and dependent records. The remote manifest uses Phase 1 fields only. Kit records and assets contribute only omission counts with reasons `kits` and `kit-assets`. A Local Only link also excludes shared bytes and dependent captures and concepts. The worker rechecks current classes before every write. A filtered copy is unsuitable for full recovery.

## Back up the database and originals

Use a trusted private data volume with room for a temporary SQLite copy and a new encrypted backup. The source can remain online. The SQLite online backup API copies a consistent database into private scratch under DATA. The copy drops pending uploads, members, credentials and queued jobs and disables classes. Each immutable object referenced by the copy is verified and encrypted separately. The database is encrypted last. Only the completed directory is renamed into place. Do not copy the open database file by itself. Browser drafts and provisional server files are outside both recovery paths.

```sh
node packages/cli/recovery.ts backup "$DATA" "$DRILL/backup" "$DRILL/recipient"
node packages/cli/recovery.ts restore-backup "$DRILL/backup" "$DRILL/from-db" "$DRILL/identity"
```

## Check the restored instance

Both restores require a new destination. They stage privately, verify SQLite integrity, foreign keys and original references and rebuild search before exposing the directory. No membership, active grants or external client come from the source. The local operator must explicitly assign the first owner in each restored workspace. Only a workspace without members can be claimed. Repeat with the other restored directory, using a fresh browser profile for each check.

```sh
RESTORED="$DRILL/from-pack"
OWNER=$(node packages/cli/operator.ts "$RESTORED" '{"action":"claim","workspace":"north","actor":"restorer"}' | grant_path)
node packages/cli/operator.ts "$RESTORED" '{"action":"login","workspace":"north","actor":"restorer"}' "$OWNER"
npm start -- "$RESTORED"
```

Stop the original web process before reusing port 5223. Sign in with the new login file. Check inbox and dismissed counts, search, tags, trim, original downloads and concept sources against the source. Confirm isolation with a second workspace. Leave intake classes off until separately approved. Keep the verified source and key material available until the comparison succeeds. Remove only the dedicated disposable directories after stopping the drill. Physical Android evidence remains a [separate check](preview.md#android-device-checklist).
