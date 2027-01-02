# Synthetic kit and recovery fixtures

| Directory | Producing revision | Local pack | SQLite user_version |
| --- | --- | --- | --- |
| phase1 | 1a09f037a67f9bec75efde3e2ab2b019cb6c398b | 1 | 3 |
| t1 | a0fa57e8ec7795cc8b8f8327ef93821a9d0db66d | 2 | 4 |

Each release captured a synthetic text original, promoted it to Sail and ran its snapshot worker and online backup. T1 also imported [the fixture kit](kit/kit.json). Media uses generated test patterns and silent PCM only.

Each digest directory contains the actual plaintext synthetic pack. Each `backup.db.gz` contains the decrypted, gzip-compressed database from that release's sanitized backup. Backup originals were decrypted and compared byte for byte with the pack objects. The [archive tests](../../../phase-one/archive.test.ts) reuse those identical bytes, seal the database and originals with a disposable recipient and exercise both restore paths. Keep live databases, identities and grants out of fixtures.
