import { z } from 'zod'
import { classification, fileInfo, id, title } from './domain.ts'

const label = title.refine((s) => !!s.trim())
const margin = z.number().min(0).lt(1)
const unique = (ids: string[]) => new Set(ids).size === ids.length
const recipe = z.strictObject({
  fields: z
    .array(
      z.strictObject({
        name: id,
        type: z.enum(['text', 'url', 'price', 'references', 'photo', 'parts', 'shots']),
      }),
    )
    .min(1)
    .refine((fields) => unique(fields.map((f) => f.name))),
  shots: z
    .array(
      z.strictObject({
        index: z.int().min(1).max(8),
        durationMs: z.int().positive(),
        framing: label,
      }),
    )
    .length(8)
    .refine((shots) => shots.every((s, i) => s.index === i + 1)),
  safeArea: z
    .strictObject({ left: margin, right: margin, top: margin, bottom: margin })
    .refine((a) => a.left + a.right < 1 && a.top + a.bottom < 1),
  palette: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).min(1),
  typography: z.strictObject({ heading: label, body: label }),
  required: z.array(id).refine(unique),
})
const rights = z.strictObject({
  source: label,
  attribution: label,
  rightsSource: label,
  permittedUse: z.enum(['review', 'production']),
  clearance: z.enum(['approved', 'pending', 'revoked']),
  expires: z.int().nonnegative().nullable(),
})
const asset = z.strictObject({
  id,
  classification,
  kind: z.enum(['reference-video', 'sting', 'backing-track', 'photo', 'part']),
  rights,
})
const kit = z.strictObject({ workspace: id, version: id, classification, recipe })

type Asset = z.infer<typeof asset>
export function validFormat(kind: Asset['kind'], format: z.infer<typeof fileInfo>['format']) {
  switch (kind) {
    case 'reference-video':
      return ['webm', 'mp4'].includes(format)
    case 'sting':
    case 'backing-track':
      return ['wav', 'mp3', 'ogg'].includes(format)
    case 'photo':
      return ['jpeg', 'png'].includes(format)
    case 'part':
      return true
  }
}

function validReferences({
  assets,
  recipe: plan,
}: {
  assets: Asset[]
  recipe: z.infer<typeof recipe>
}) {
  const byId = new Map(assets.map((a) => [a.id, a]))
  return (
    byId.size === assets.length &&
    ['reference-video', 'sting', 'backing-track'].every((kind) =>
      assets.some((a) => a.kind === kind),
    ) &&
    assets.every((a) => a.kind !== 'reference-video' || a.rights.permittedUse === 'review') &&
    plan.required.every((key) => byId.get(key)?.rights.permittedUse === 'production')
  )
}

// A file name is a sibling of the operator manifest. Persist only the workspace object ID.
export const kitInput = kit
  .extend({
    assets: z.array(
      asset.extend({
        file: z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/),
        ...fileInfo.shape,
      }),
    ),
  })
  .refine(validReferences)

export const kitRecord = kit
  .extend({
    actor: id,
    imported: z.int().nonnegative(),
    assets: z.array(asset.extend({ object: id })),
  })
  .refine(validReferences)
export type Kit = z.infer<typeof kitRecord>
