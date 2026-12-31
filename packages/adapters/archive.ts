import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { check } from '../contracts/domain.ts'

export type ArchiveStore = {
  put(workspace: string, key: string, bytes: Buffer): Promise<void>
}
export function localArchive(root: string): ArchiveStore {
  return {
    async put(workspace, key, bytes) {
      const path = join(root, workspace, key)
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
      writeFileSync(path, bytes, { flag: 'wx', flush: true, mode: 0o600 })
    },
  }
}

// The operator supplies a bucket-scoped B2 S3 client. No environment-based
// credentials, endpoint or default transport exists in the preview.
export type B2 = {
  workspace: string
  privateBucket: string
  enabled: boolean
  allowArchive: boolean
  putObject: (request: { Bucket: string; Key: string; Body: Buffer }) => Promise<void>
}
export function b2Archive(config: B2): ArchiveStore {
  return {
    async put(workspace, key, bytes) {
      check(
        config.enabled &&
          config.allowArchive &&
          config.workspace === workspace &&
          config.privateBucket,
        403,
      )
      await config.putObject({ Bucket: config.privateBucket, Key: key, Body: bytes })
    },
  }
}
