import { z } from 'zod'
import {
  canonical,
  capture,
  check,
  classification,
  fileInfo,
  id,
  title,
  triage,
  trim,
  type Class,
} from '../contracts/domain.ts'
import { sha } from './access.ts'

const digest = fileInfo.shape.digest
const time = z.int().nonnegative()
const revision = z.int().positive()
const schema = z.strictObject({
  version: z.literal(1),
  workspace: id,
  synthetic: z.boolean(),
  sequence: revision,
  created: time,
  previous: digest.nullable(),
  lineage: z.array(digest),
  rights: z.literal('unassessed'),
  allowedUse: z.literal('recovery'),
  omissions: z.array(
    z.strictObject({ reason: z.enum(['restricted', 'audit']), count: z.int().positive() }),
  ),
  captures: z.array(
    z.strictObject({
      id,
      actor: id,
      captureId: id,
      classification,
      title,
      text: z.string(),
      url: z.string(),
      trim: trim.nullable(),
      received: time,
      digest,
      objects: z.array(id).max(4),
      triage,
    }),
  ),
  objects: z.array(fileInfo.extend({ id, classification, path: z.string() })),
  concepts: z.array(
    z.strictObject({ id, title, classification, revision, sources: z.array(id).min(1) }),
  ),
  promotions: z.array(
    z.strictObject({ actor: id, requestId: id, digest, concept: id, revision, classification }),
  ),
  audit: z.array(
    z.strictObject({
      actor: id,
      operation: id,
      time,
      outcome: z.int().min(100).max(599),
      classification,
    }),
  ),
})
export type Manifest = z.infer<typeof schema>
function keyed<T>(rows: T[], key: (row: T) => string) {
  const map = new Map(rows.map((row) => [key(row), row]))
  check(map.size === rows.length)
  return map
}
function strictest(classes: Class[]): Class {
  check(classes.length)
  return classes.includes('local') ? 'local' : classes.includes('cloud') ? 'cloud' : 'synthetic'
}
export function validate(raw: unknown) {
  const m = schema.parse(raw)
  check(m.lineage.length === m.sequence - 1 && (m.lineage.at(-1) ?? null) === m.previous)
  check(new Set(m.lineage).size === m.lineage.length)
  const captures = keyed(m.captures, (c) => c.id)
  keyed(m.captures, (c) => c.actor + ':' + c.captureId)
  const objects = keyed(m.objects, (o) => o.id)
  keyed(m.objects, (o) => o.digest)
  const linked = new Map<string, Class[]>()
  for (const c of m.captures) {
    check((c.classification === 'synthetic') === m.synthetic)
    const files = c.objects.map((key) => {
      const o = objects.get(key)
      check(o)
      const classes = linked.get(key) ?? []
      classes.push(c.classification)
      linked.set(key, classes)
      return { format: o.format, digest: o.digest, length: o.length }
    })
    const input = capture.parse({
      captureId: c.captureId,
      classification: c.classification,
      title: c.title,
      text: c.text,
      url: c.url,
      trim: c.trim ?? undefined,
      files,
    })
    check(sha(canonical(input)) === c.digest)
  }
  for (const o of m.objects) {
    check(
      o.path === 'objects/' + o.digest && o.classification === strictest(linked.get(o.id) ?? []),
    )
  }
  const concepts = keyed(m.concepts, (c) => c.id)
  for (const c of m.concepts) {
    check(c.title.trim() && new Set(c.sources).size === c.sources.length)
    check(
      c.classification ===
        strictest(
          c.sources.map((key) => {
            const source = captures.get(key)
            check(source)
            return source.classification
          }),
        ),
    )
  }
  keyed(m.promotions, (p) => p.actor + ':' + p.requestId)
  keyed(m.promotions, (p) => p.concept + ':' + p.revision)
  check(m.promotions.length === m.concepts.reduce((n, c) => n + c.revision, 0))
  for (const p of m.promotions) {
    const c = concepts.get(p.concept)
    check(c && c.classification === p.classification && p.revision <= c.revision)
  }
  for (const row of m.audit) check(row.classification === (m.synthetic ? 'synthetic' : 'local'))
  return m
}

// Rebuild a closed graph. A cloud capture can reference an object shared with a
// local capture, so filtering the capture's own classification alone is insufficient.
export function cloudProjection(m: Manifest) {
  check(!m.synthetic)
  const eligible = new Set(m.objects.filter((o) => o.classification === 'cloud').map((o) => o.id))
  const captures = m.captures.filter(
    (c) => c.classification === 'cloud' && c.objects.every((id) => eligible.has(id)),
  )
  const ids = new Set(captures.map((c) => c.id))
  const files = new Set(captures.flatMap((c) => c.objects))
  const objects = m.objects.filter((o) => files.has(o.id))
  const concepts = m.concepts.filter(
    (c) => c.classification === 'cloud' && c.sources.every((id) => ids.has(id)),
  )
  const included = new Set(concepts.map((c) => c.id))
  const promotions = m.promotions.filter((p) => included.has(p.concept))
  const count =
    m.captures.length +
    m.objects.length +
    m.concepts.length +
    m.promotions.length -
    captures.length -
    objects.length -
    concepts.length -
    promotions.length
  const omissions = []
  if (count) omissions.push({ reason: 'restricted', count })
  if (m.audit.length) omissions.push({ reason: 'audit', count: m.audit.length })
  // Never send the local manifest history or unclassified audit metadata.
  return validate({
    ...m,
    sequence: 1,
    previous: null,
    lineage: [],
    captures,
    objects,
    concepts,
    promotions,
    audit: [],
    omissions,
  })
}
