import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { capture, id, promote, search, snapshot } from './domain.ts'

export const commands = {
  capture_create: z.strictObject({
    workspace: id,
    input: capture,
    bytes: z.array(z.base64()).max(4).default([]),
  }),
  workspace_search: z.strictObject({ workspace: id, input: search }),
  archive_export: z.strictObject({ workspace: id, input: snapshot }),
  job_get: z.strictObject({ workspace: id, input: z.strictObject({ id }) }),
  concept_promote: z.strictObject({ workspace: id, input: promote }),
}
export async function call(name: string, args: unknown) {
  const [grantFile, port = '5223'] = process.argv.slice(2)
  const base = 'http://127.0.0.1:' + z.int().min(1).max(65535).parse(Number(port)) + '/v1/workspaces/'
  const headers = new Headers({ Authorization: 'Bearer ' + readFileSync(grantFile, 'utf8') })
  let path: string, body: string | FormData | undefined
  switch (name) {
    case 'capture_create': {
      const { workspace, input, bytes } = commands.capture_create.parse(args)
      path = workspace + '/captures'
      body = new FormData()
      body.append('metadata', JSON.stringify(input))
      for (const part of bytes) body.append('file', new Blob([Buffer.from(part, 'base64')]), 'original')
      break
    }
    case 'workspace_search': {
      const { workspace, input } = commands.workspace_search.parse(args)
      path =
        workspace + '/search?' + new URLSearchParams({ q: input.q, dismissed: String(input.dismissed) })
      break
    }
    case 'job_get': {
      const { workspace, input } = commands.job_get.parse(args)
      path = workspace + '/jobs/' + input.id
      break
    }
    case 'archive_export': {
      const { workspace, input } = commands.archive_export.parse(args)
      path = workspace + '/snapshots'
      headers.set('content-type', 'application/json')
      body = JSON.stringify(input)
      break
    }
    case 'concept_promote': {
      const { workspace, input } = commands.concept_promote.parse(args)
      path = workspace + '/promotions'
      headers.set('content-type', 'application/json')
      body = JSON.stringify(input)
      break
    }
    default:
      throw new Error('Unknown tool')
  }
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body,
    redirect: 'error',
  })
  return { status: response.status, result: await response.json() }
}
