// Local, text-only utilities server. No file or network tools.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import Papa from 'papaparse'
import { createPatch } from 'diff'
const server = new McpServer({ name: 'founder-utilities', version: '1.0.0' })
const text = z.string().min(1).max(12000)
function tool(name, schema, fn) {
  server.registerTool(name, { inputSchema: schema }, async (data) => {
    try {
      return { content: [{ type: 'text', text: fn(data) }] }
    } catch {
      return { isError: true, content: [{ type: 'text', text: 'Invalid utility input' }] }
    }
  })
}
tool('format_json', { text }, (v) => JSON.stringify(JSON.parse(v.text), null, 2))
tool('csv_to_json', { text }, (v) => {
  const r = Papa.parse(v.text, { header: true, skipEmptyLines: true })
  if (r.errors.length) throw Error()
  return JSON.stringify(r.data, null, 2)
})
tool('json_to_csv', { text }, (v) => {
  const rows = JSON.parse(v.text)
  if (!Array.isArray(rows) || !rows.length || rows.some((r) => !r || typeof r !== 'object')) throw Error()
  return Papa.unparse(rows, { escapeFormulae: true })
})
tool(
  'compare_text',
  { before: text, after: text },
  (v) =>
    createPatch('change', v.before, v.after, undefined, undefined, { timeout: 1200 }) ||
    'Diff limit exceeded'
)
await server.connect(new StdioServerTransport())
