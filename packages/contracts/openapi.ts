import { z } from 'zod'
import {
  receipt,
  snapshot,
  job,
  uploadStatus,
  uploadKey,
  chunkKey,
  trim,
  capture,
  classification,
  fileInfo,
  id,
  role,
  promote,
  triage,
} from './domain.ts'

const prefix = '/v1/workspaces/{workspace}/'
const revision = z.int().positive()
const item = triage.extend({
  trim: trim.optional(),
  archived: z.boolean(),
  id,
  actor: id,
  classification,
  title: z.string(),
  text: z.string(),
  url: z.string(),
  files: z.array(fileInfo.extend({ id, classification })),
})
const concept = z.object({ id, revision, classification, title: z.string(), sources: z.array(id) })
const json = (schema: z.ZodType) => ({
  'application/json': { schema: z.toJSONSchema(schema, { io: 'input' }) },
})
const parameter = (name: string, location = 'path', schema: z.ZodType = id) => ({
  name,
  in: location,
  required: location === 'path',
  schema: z.toJSONSchema(schema),
})
const session = { session: [] }
const csrf = { session: [], csrf: [] }
function endpoint(scope: string, response: z.ZodType, body?: z.ZodType) {
  const write = body || scope === 'logout'
  const security =
    scope === 'login'
      ? []
      : scope === 'logout'
        ? [csrf]
        : scope === 'profile'
          ? [session]
          : [write ? csrf : session, { service: [] }]
  const parameters = [parameter('workspace')]
  if (['read', 'triage', 'download', 'job'].includes(scope)) parameters.push(parameter('id'))
  if (scope === 'search')
    parameters.push(
      parameter('q', 'query', z.string()),
      parameter('dismissed', 'query', z.boolean()),
    )
  const content = body ? json(body) : undefined
  if (scope === 'capture' && content)
    Object.assign(content, {
      'multipart/form-data': {
        schema: {
          type: 'object',
          required: ['metadata'],
          properties: {
            metadata: {
              type: 'string',
              description: 'JSON capture body with ordered file descriptors',
            },
            file: { type: 'array', maxItems: 4, items: { type: 'string', format: 'binary' } },
          },
        },
      },
    })
  return {
    operationId: scope,
    parameters,
    security,
    ...(content ? { requestBody: { required: true, content } } : {}),
    responses: {
      [scope === 'snapshot' ? '202' : '200']: {
        description: 'Success',
        content:
          scope === 'download'
            ? { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } }
            : json(response),
      },
      default: {
        description:
          '400 input, 401 identity, 403 access, 404 missing, 409 conflict, 413 size, 429 busy or 500 server failure',
        content: json(z.object({ error: z.string(), requestId: z.string() })),
      },
    },
  }
}
export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Content Studio',
    version: '1.0.0',
    description:
      'Operation IDs are service scopes except login, logout and profile. beginUpload, uploadChunk and finalizeUpload use capture scope and synthetic classification only. Browser writes require same origin. Login needs X-Studio: login. A successful login replaces the prior cookie session. X-CSRF from profile is required on cookie writes and checked when supplied on reads. A stale value returns 401.',
  },
  components: {
    securitySchemes: {
      session: { type: 'apiKey', in: 'cookie', name: 'studio_session' },
      csrf: { type: 'apiKey', in: 'header', name: 'X-CSRF' },
      service: { type: 'http', scheme: 'bearer' },
    },
  },
  paths: {
    [prefix + 'login']: {
      post: endpoint('login', z.object({ id, expires: z.int() }), z.object({ grant: z.string() })),
    },
    [prefix + 'profile']: {
      get: endpoint(
        'profile',
        z.object({
          actor: id,
          workspace: id,
          role,
          expires: z.int(),
          classes: z.array(classification),
          csrf: z.string(),
        }),
      ),
    },
    [prefix + 'logout']: { post: endpoint('logout', z.object({ ok: z.boolean() })) },
    [prefix + 'uploads']: {
      post: {
        ...endpoint('beginUpload', uploadStatus, capture),
        description:
          'Reserve declared sizes or resume. next lists the next zero-based sequence for each file. Staging expires after 24 hours idle.',
      },
    },
    [prefix + 'chunks']: {
      post: {
        ...endpoint('uploadChunk', z.object({ next: z.int() }), z.string()),
        description:
          'Send ordered 1 MiB chunks except the last remainder. digest identifies the request and chunkDigest is SHA-256 of this body.',
        parameters: [
          parameter('workspace'),
          ...Object.entries(chunkKey.shape).map(([name, schema]) => ({
            ...parameter(name, 'query', schema),
            required: true,
          })),
        ],
        requestBody: {
          required: true,
          content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
        },
      },
    },
    [prefix + 'finalize']: { post: endpoint('finalizeUpload', receipt, uploadKey) },
    [prefix + 'captures']: { post: endpoint('capture', receipt, capture) },
    [prefix + 'captures/{id}']: {
      get: endpoint('read', item),
      patch: endpoint('triage', item, triage),
    },
    [prefix + 'originals/{id}']: { get: endpoint('download', z.string()) },
    [prefix + 'search']: {
      get: endpoint('search', z.object({ count: z.int(), items: z.array(item) })),
    },
    [prefix + 'promotions']: { post: endpoint('promote', z.object({ id, revision }), promote) },
    [prefix + 'snapshots']: {
      post: {
        ...endpoint('snapshot', job, snapshot),
        description:
          'Owner or editor. Queue a local workspace snapshot. Reuse requestId to retrieve the same job.',
      },
    },
    [prefix + 'jobs/{id}']: { get: endpoint('job', job) },
    [prefix + 'board']: { get: endpoint('board', z.array(concept)) },
  },
}
