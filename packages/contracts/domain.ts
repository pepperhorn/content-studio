import { z } from 'zod'

export const MiB = 1024 * 1024
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
export const role = z.enum(['owner', 'editor', 'viewer', 'reviewer', 'publisher'])
export const classification = z.enum(['synthetic', 'cloud', 'local'])
export const operation = z.enum(['capture', 'search', 'read', 'triage', 'promote', 'board', 'download'])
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
const field = (max: number) =>
  z
    .string()
    .max(max)
    .refine(
      (s) =>
        s.isWellFormed() &&
        Buffer.byteLength(s) <= max &&
        !s.includes('\0') &&
        !/<\/?[a-z!][^<>]*>/i.test(s),
    )
const title = field(512)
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
    files: z.array(fileInfo).max(4).default([]),
  })
  .refine(
    (c) =>
      !!(c.title.trim() || c.text.trim() || c.url || c.files.length) &&
      c.files.reduce((sum, f) => sum + f.length, 0) <= 128 * MiB,
  )
export const search = z.strictObject({ q: title.default(''), dismissed: z.boolean().default(false) })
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
export type Receipt = {
  workspace: string
  actor: string
  captureId: string
  id: string
  digest: string
  status: 'received'
}
export type Item = Omit<Capture, 'captureId' | 'files'> &
  Triage & {
    id: string
    actor: string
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
