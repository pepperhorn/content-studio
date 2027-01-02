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
import { kitRecord, validFormat } from '../contracts/editorial.ts'
import { sha } from './access.ts'

const digest = fileInfo.shape.digest
const time = z.int().nonnegative()
const revision = z.int().positive()
const phaseOne = z.strictObject({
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
    z.strictObject({
      reason: z.enum(['restricted', 'audit', 'kits', 'kit-assets']),
      count: z.int().positive(),
    }),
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
const schema = z.discriminatedUnion('version', [
  phaseOne,
  phaseOne.extend({ version: z.literal(2), kits: z.array(kitRecord) }),
])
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
  if (m.version === 2) {
    keyed(m.kits, (k) => k.version)
    for (const kit of m.kits) {
      check(kit.workspace === m.workspace && (kit.classification === 'synthetic') === m.synthetic)
      for (const asset of kit.assets) {
        const o = objects.get(asset.object)
        check(o && validFormat(asset.kind, o.format))
        check((asset.classification === 'synthetic') === m.synthetic)
        const classes = linked.get(o.id) ?? []
        classes.push(kit.classification, asset.classification)
        linked.set(o.id, classes)
      }
    }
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
  if (m.version === 2 && m.kits.length) {
    omissions.push({ reason: 'kits', count: m.kits.length })
    omissions.push({ reason: 'kit-assets', count: m.kits.reduce((n, k) => n + k.assets.length, 0) })
  }
  // Allowlist even nested fields. A future local extension must not enter B2 by default.
  return validate({
    version: 1,
    workspace: m.workspace,
    synthetic: false,
    created: m.created,
    rights: m.rights,
    allowedUse: m.allowedUse,
    sequence: 1,
    previous: null,
    lineage: [],
    captures: captures.map(
      ({
        id,
        actor,
        captureId,
        classification,
        title,
        text,
        url,
        trim,
        received,
        digest,
        objects,
        triage,
      }) => ({
        id,
        actor,
        captureId,
        classification,
        title,
        text,
        url,
        received,
        digest,
        objects,
        trim: trim && { start: trim.start, end: trim.end },
        triage: {
          tags: triage.tags,
          annotation: triage.annotation,
          dismissed: triage.dismissed,
          revision: triage.revision,
        },
      }),
    ),
    objects: objects.map(({ id, classification, path, digest, format, length }) => ({
      id,
      classification,
      path,
      digest,
      format,
      length,
    })),
    concepts: concepts.map(({ id, title, classification, revision, sources }) => ({
      id,
      title,
      classification,
      revision,
      sources,
    })),
    promotions: promotions.map(
      ({ actor, requestId, digest, concept, revision, classification }) => ({
        actor,
        requestId,
        digest,
        concept,
        revision,
        classification,
      }),
    ),
    audit: [],
    omissions,
  })
}
