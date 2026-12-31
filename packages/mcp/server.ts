import { createInterface } from 'node:readline'
import { z } from 'zod'
import { commands, call } from '../contracts/client.ts'

const tools = Object.entries(commands).map(([name, schema]) => ({
  name,
  inputSchema: z.toJSONSchema(schema, { io: 'input' }),
}))
const request = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string(),
  params: z.unknown().optional(),
})
async function handle(line: string) {
  const { id, method, params } = request.parse(JSON.parse(line))
  if (id === undefined) return
  const response = { jsonrpc: '2.0', id }
  switch (method) {
    case 'initialize':
      return {
        ...response,
        result: {
          protocolVersion: '2025-11-25',
          capabilities: { tools: {} },
          serverInfo: { name: 'studio', version: '1.0.0' },
        },
      }
    case 'ping':
      return { ...response, result: {} }
    case 'tools/list':
      return { ...response, result: { tools } }
    case 'tools/call': {
      try {
        const tool = z.object({ name: z.string(), arguments: z.unknown() }).parse(params)
        const result = await call(tool.name, tool.arguments)
        return {
          ...response,
          result: {
            isError: result.status !== 200,
            content: [{ type: 'text', text: JSON.stringify(result) }],
          },
        }
      } catch {
        return { ...response, error: { code: -32602, message: 'Tool call failed' } }
      }
    }
    default:
      return { ...response, error: { code: -32601, message: 'Method not found' } }
  }
}
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const message = await handle(line)
    if (message) console.log(JSON.stringify(message))
  } catch {
    console.log(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }),
    )
  }
}
