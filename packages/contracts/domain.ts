import { z } from 'zod'

export const MiB = 1024 * 1024
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
export const role = z.enum(['owner', 'editor', 'viewer', 'reviewer', 'publisher'])
export const classification = z.enum(['synthetic', 'cloud', 'local'])
export const operation = z.enum([
  'capture',
  'search',
  'read',
  'triage',
  'promote',
  'board',
  'download',
  'snapshot',
  'job',
])
export const snapshot = z.strictObject({ requestId: id })
export const job = z.strictObject({
  id,
  state: z.enum(['queued', 'running', 'succeeded', 'failed']),
  attempts: z.int().min(0).max(3),
  sequence: z.int().positive().nullable(),
  digest: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
})
export type Operation = z.infer<typeof operation>
export type Class = z.infer<typeof classification>
export type Role = z.infer<typeof role>
export const formats = ['text', 'jpeg', 'png', 'wav', 'mp3', 'ogg', 'mp4', 'webm', 'pdf'] as const
export const fileInfo = z.strictObject({
  format: z.enum(formats),
  length: z
    .int()
    .positive()
    .max(64 * MiB),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
})
export const uploadKey = z.strictObject({ captureId: id, digest: fileInfo.shape.digest })
export const chunkKey = uploadKey.extend({
  file: z.int().min(0).max(3),
  sequence: z.int().min(0).max(63),
  chunkDigest: fileInfo.shape.digest,
})
export type UploadKey = z.infer<typeof uploadKey>
export type ChunkKey = z.infer<typeof chunkKey>
export const trim = z
  .strictObject({ start: z.number().nonnegative(), end: z.number().positive() })
  .refine((t) => t.start < t.end)
const field = (max: number) =>
  z
    .string()
    .max(max)
    .refine(
      (s) =>
        s.isWellFormed() &&
        new TextEncoder().encode(s).length <= max &&
        !s.includes('\0') &&
        !/<\/?[a-z!][^<>]*>/i.test(s),
    )
export const title = field(512)
const note = field(65536)
export const capture = z
  .strictObject({
    captureId: id,
    classification,
    title: title.default(''),
    text: note.default(''),
    url: field(4096)
      .refine((s) => !s || (/^https?:\/\//i.test(s) && URL.canParse(s)))
      .default(''),
    trim: trim.optional(),
    files: z.array(fileInfo).max(4).default([]),
  })
  .refine(
    (c) =>
      (!c.trim || ['webm', 'ogg', 'mp4', 'wav', 'mp3'].includes(c.files[0]?.format)) &&
      !!(c.title.trim() || c.text.trim() || c.url || c.files.length) &&
      c.files.reduce((sum, f) => sum + f.length, 0) <= 128 * MiB,
  )
export const search = z.strictObject({
  q: title.default(''),
  dismissed: z.boolean().default(false),
})
export const triage = z.strictObject({
  revision: z.int().positive(),
  tags: z.array(field(128)).max(32),
  annotation: note,
  dismissed: z.boolean(),
})
export const promote = z.strictObject({
  requestId: id,
  sources: z
    .array(id)
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length),
  target: z.union([
    z.strictObject({ title: title.refine((s) => !!s.trim()) }),
    z.strictObject({ conceptId: id, revision: z.int().positive() }),
  ]),
})
export type Capture = z.infer<typeof capture>
export type Triage = z.infer<typeof triage>
export type Promotion = z.infer<typeof promote>
export const receipt = uploadKey.extend({
  workspace: id,
  actor: id,
  id,
  status: z.literal('received'),
})
export type Receipt = z.infer<typeof receipt>
export const uploadStatus = z.union([
  receipt,
  z.object({
    status: z.literal('pending'),
    digest: fileInfo.shape.digest,
    next: z.array(z.int().min(0).max(64)).max(4),
  }),
])
export type UploadStatus = z.infer<typeof uploadStatus>
export type Item = Omit<Capture, 'captureId' | 'files'> &
  Triage & {
    id: string
    actor: string
    archived: boolean
    files: (Capture['files'][number] & { id: string; classification: Class })[]
  }
export type Concept = {
  id: string
  title: string
  classification: Class
  revision: number
  sources: string[]
}

export class Fault extends Error {
  status: number
  constructor(status: number) {
    super(
      (
        {
          400: 'Invalid input',
          401: 'Sign in required',
          403: 'Access denied',
          404: 'Not found',
          409: 'Conflict',
          413: 'Too large',
          429: 'Try again later',
        } as Record<number, string>
      )[status] ?? 'Request failed',
    )
    this.status = status
  }
}
export function check(condition: unknown, status = 400): asserts condition {
  if (!condition) throw new Fault(status)
}

// Preserve T1 digests for captures without an edit.
export function canonical(input: Capture) {
  const { title, text, url, classification, files, trim } = input
  return JSON.stringify([
    title,
    text,
    url,
    classification,
    files.map((f) => [f.format, f.length, f.digest]),
    ...(trim ? [[trim.start, trim.end]] : []),
  ])
}
