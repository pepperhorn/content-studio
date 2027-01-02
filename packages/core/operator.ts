import { importKit } from './kit.ts'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { id, role, classification, operation, check } from '../contracts/domain.ts'
import type { Store } from '../db/index.ts'
import { audit, authorized, issue, revoke } from './access.ts'

const hour = 3600_000
const operatorLifetime = Math.floor(Number.MAX_SAFE_INTEGER / 2)
export const command = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('kit'),
    workspace: id,
    manifest: z.string().min(1),
    validateOnly: z.boolean(),
  }),
  z.strictObject({ action: z.literal('claim'), workspace: id, actor: id }),
  z.strictObject({
    action: z.literal('bootstrap'),
    workspace: id,
    actor: id,
    synthetic: z.boolean(),
  }),
  z.strictObject({
    action: z.literal('member'),
    workspace: id,
    actor: id,
    role: role.or(z.literal('remove')),
  }),
  z.strictObject({
    action: z.literal('policy'),
    workspace: id,
    classification,
    enabled: z.boolean(),
  }),
  z.strictObject({ action: z.literal('login'), workspace: id, actor: id }),
  z.strictObject({
    action: z.literal('service'),
    workspace: id,
    actor: id,
    scopes: z.array(operation).min(1),
    hours: z.int().min(1).max(24),
  }),
  z.strictObject({ action: z.literal('revoke'), workspace: id, id }),
  z.strictObject({ action: z.literal('list'), workspace: id }),
])
export function administer(store: Store, raw: unknown, key: string) {
  const c = command.parse(raw)
  const { workspace: w } = c
  const { db } = store
  if (c.action === 'kit') return importKit(store, w, c.manifest, c.validateOnly, key)
  if (c.action === 'claim')
    return store.atomic(() => {
      check(!db.get(sql`SELECT 1 FROM members WHERE workspace=${w}`), 403)
      db.run(sql`INSERT INTO members VALUES (${w},${c.actor},'owner')`)
      audit(store, w, c.actor, 'claim', 200)
      return issue(store, w, c.actor, 'operator', operatorLifetime)
    })
  if (c.action === 'bootstrap')
    return store.atomic(() => {
      db.run(sql`INSERT INTO workspaces VALUES (${w},${+c.synthetic})`)
      db.run(sql`INSERT INTO members VALUES (${w},${c.actor},'owner')`)
      for (const name of c.synthetic ? ['synthetic'] : ['local', 'cloud']) {
        db.run(sql`INSERT INTO policies VALUES (${w},${name},0)`)
      }
      audit(store, w, c.actor, 'bootstrap', 200)
      return issue(store, w, c.actor, 'operator', operatorLifetime)
    })
  return authorized(store, { kind: 'operator', value: key }, w, 'admin', (p) => {
    audit(store, w, p.actor, c.action, 200)
    switch (c.action) {
      case 'member': {
        check(c.actor !== p.actor, 403)
        if (c.role === 'remove') {
          db.run(sql`DELETE FROM members WHERE workspace=${w} AND actor=${c.actor}`)
          break
        }
        db.run(sql`INSERT INTO members VALUES (${w},${c.actor},${c.role})
          ON CONFLICT(workspace,actor) DO UPDATE SET role=excluded.role`)
        db.run(
          sql`DELETE FROM credentials WHERE workspace=${w} AND actor=${c.actor} AND kind='operator'`,
        )
        if (c.role === 'owner') return issue(store, w, c.actor, 'operator', operatorLifetime)
        break
      }
      case 'policy':
        check(
          db.run(sql`UPDATE policies SET enabled=${+c.enabled} WHERE workspace=${w}
          AND classification=${c.classification}`).changes === 1,
          403,
        )
        break
      case 'login':
        return issue(store, w, c.actor, 'login', 5 * 60_000)
      case 'service':
        return issue(store, w, c.actor, 'service', c.hours * hour, c.scopes)
      case 'revoke':
        check(c.id !== p.id)
        revoke(store, w, c.id)
        break
      case 'list':
        return {
          credentials: db.all<{
            id: string
            actor: string
            kind: string
            scopes: string
            expires: number
          }>(sql`SELECT id,actor,kind,scopes,expires FROM credentials WHERE workspace=${w}`),
          members: db.all(sql`SELECT actor,role FROM members WHERE workspace=${w}`),
          policies: db.all(sql`SELECT classification,enabled FROM policies WHERE workspace=${w}`),
        }
    }
    return { ok: true }
  })
}
