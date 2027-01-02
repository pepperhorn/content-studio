import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { check, Fault, type Operation, type Role, type Class } from '../contracts/domain.ts'
import type { Store } from '../db/index.ts'

export const sha = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')
export type Credential = { kind: 'session' | 'service' | 'login' | 'operator'; value: string }
export type Principal = {
  workspace: string
  actor: string
  role: Role
  id: string
  scopes: string
  expires: number
}
export function issue(
  store: Store,
  workspace: string,
  actor: string,
  kind: Credential['kind'],
  ttl: number,
  scopes: Operation[] = [],
) {
  const id = randomUUID()
  const value = randomBytes(32).toString('base64url')
  const expires = store.now() + ttl
  store.db.run(sql`INSERT INTO credentials VALUES
    (${workspace},${actor},${id},${sha(value)},${kind},${JSON.stringify(scopes)},${expires})`)
  return { id, value, expires }
}
export function audit(
  store: Store,
  workspace: string,
  actor: string,
  operation: string,
  status: number,
) {
  store.db.run(
    sql`INSERT INTO audit VALUES (${workspace},${actor},${operation},${store.now()},${status})`,
  )
}
function permit(p: Principal, kind: Credential['kind'], scope: Operation) {
  check(kind === 'session' || (kind === 'service' && JSON.parse(p.scopes).includes(scope)), 403)
  if (['capture', 'triage', 'promote', 'snapshot'].includes(scope))
    check(['owner', 'editor'].includes(p.role), 403)
}
export function requireSnapshot(
  store: Store,
  workspace: string,
  actor: string,
  credential: string,
) {
  const p = store.db.get<Principal & { kind: Credential['kind'] }>(sql`SELECT c.workspace,c.actor,c.id,c.expires,c.scopes,c.kind,m.role
    FROM credentials c JOIN members m USING(workspace,actor)
    WHERE c.workspace=${workspace} AND c.actor=${actor} AND c.id=${credential}`)
  check(p && p.expires > store.now(), 403)
  permit(p, p.kind, 'snapshot')
  snapshotPolicy(store, workspace)
}
export function snapshotPolicy(store: Store, workspace: string) {
  for (const row of store.db.all<{ classification: Class }>(
    sql`SELECT classification FROM captures WHERE workspace=${workspace}
      UNION SELECT classification FROM kits WHERE workspace=${workspace}
      UNION SELECT classification FROM kit_assets WHERE workspace=${workspace}
      UNION SELECT classification FROM classified_objects WHERE workspace=${workspace}`,
  ))
    requireIntake(store, workspace, row.classification)
}
export function authorized<T>(
  store: Store,
  credential: Credential,
  workspace: string,
  op: Operation | 'preflight' | 'exchange' | 'logout' | 'profile' | 'admin' | 'kit' | 'validate-kit',
  work: (p: Principal) => T,
) {
  let actor = 'anonymous',
    auditWorkspace = 'unresolved'
  try {
    return store.atomic(() => {
      const p =
        store.db.get<Principal>(sql`SELECT c.workspace,c.actor,c.id,c.expires,c.scopes,m.role
        FROM credentials c JOIN members m USING(workspace,actor)
        WHERE c.digest=${sha(credential.value)} AND c.kind=${credential.kind}`)
      check(p, 401)
      actor = p.actor
      auditWorkspace = p.workspace
      check(p.expires > store.now(), 401)
      check(p.workspace === workspace, 403)
      if (op === 'exchange') check(credential.kind === 'login', 403)
      else if (op === 'admin' || op === 'kit' || op === 'validate-kit')
        check(credential.kind === 'operator' && p.role === 'owner', 403)
      else if (op === 'logout' || op === 'profile') check(credential.kind === 'session', 403)
      else {
        const scope = op === 'preflight' ? 'capture' : op
        permit(p, credential.kind, scope)
      }
      const result = work(p)
      audit(store, workspace, actor, op, op === 'snapshot' ? 202 : 200)
      return result
    })
  } catch (error) {
    audit(store, auditWorkspace, actor, op, error instanceof Fault ? error.status : 500)
    throw error
  }
}
export function requireIntake(store: Store, workspace: string, classification: Class) {
  check(
    store.db.get(sql`SELECT 1 FROM policies WHERE workspace=${workspace}
    AND classification=${classification} AND enabled=1`),
    403,
  )
}
export function revoke(store: Store, workspace: string, id: string) {
  store.db.run(sql`DELETE FROM credentials WHERE workspace=${workspace} AND id=${id}`)
}
export function exchange(store: Store, workspace: string, value: string, previousSession?: string) {
  return authorized(store, { kind: 'login', value }, workspace, 'exchange', (p) => {
    revoke(store, workspace, p.id)
    if (previousSession) {
      store.db.run(sql`DELETE FROM credentials
        WHERE kind='session' AND digest=${sha(previousSession)}`)
    }
    return issue(store, workspace, p.actor, 'session', 8 * 3600_000)
  })
}
