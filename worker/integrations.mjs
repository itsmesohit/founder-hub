// Only an operator can choose the program. Jobs supply data to one authorized tool.
import {contract} from './contracts.mjs'
import {createHash} from 'node:crypto'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
const base = fileURLToPath(new URL('.', import.meta.url))
export class IntegrationError extends Error {}
const must = (v, m) => {
  if (!v) throw new IntegrationError(m)
}
const name = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/
const toolName = /^[A-Za-z0-9_.-]{1,100}$/
export function catalog(policy) {
  const results = []
  for (const [server, s] of Object.entries(policy.mcpServers || {})) {
    if (!name.test(server) || !s || !Array.isArray(s.agents) || !Array.isArray(s.tools)) continue
    const agents = policy.agents
      .filter((a) => a.tools.includes('mcp') && s.agents.includes(a.name))
      .map((a) => a.name)
    const tools = s.tools.filter((t) => typeof t === 'string' && toolName.test(t)).slice(0, 40)
    if (agents.length && tools.length) results.push({ server, agents, tools })
  }
  return results.slice(0, 24)
}
function settings(s) {
  if (s.builtin === 'utilities') return { command: process.execPath, args: [join(base, 'utilities.mjs')] }
  must(
    typeof s.command === 'string' &&
      isAbsolute(s.command) &&
      Array.isArray(s.args) &&
      s.args.every((x) => typeof x === 'string') &&
      isAbsolute(s.cwd),
    'Configure an absolute MCP program, folder and fixed arguments locally.'
  )
  const env = {}
  for (const [dest, source] of Object.entries(s.secrets || {})) {
    must(
      /^[A-Z][A-Z0-9_]+$/.test(dest) && /^FH_KEY_MCP_[A-Z0-9_]+$/.test(source) && process.env[source],
      'Check the MCP secret references on the device.'
    )
    env[dest] = process.env[source]
  }
  return { command: s.command, args: s.args, cwd: s.cwd, env, reviews:s.reviews }
}
export function reviewTool(spec,entry){
 if(spec.command===process.execPath&&spec.args?.[0]===join(base,'utilities.mjs'))return
 const meta=spec.reviews?.[entry.name]
 const actual=createHash('sha256').update(JSON.stringify(entry.inputSchema)).digest('hex')
 must(meta?.version&&meta?.origin&&meta?.license&&meta?.jobs?.includes('mcp')&&meta?.testsPassed===true&&meta?.checksum===actual,'Review this MCP tool and its exact input schema before use.')
}
export async function exchange(spec, tool, data, verify) {
  const dir = await mkdtemp(join(tmpdir(), 'fh-mcp-'))
  let client, transport
  try {
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
    const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js')
    client = new Client({ name: 'founder-hub', version: '6.0.0' }, { capabilities: {} })
    transport = new StdioClientTransport({
      cwd: dir,
      ...spec,
      env: { HOME: dir, TMPDIR: dir, ...spec.env },
      stderr: 'ignore',
    })
    await verify()
    await client.connect(transport, { timeout: 15000 })
    const all = [],
      seen = new Set()
    let cursor
    do {
      must(!seen.has(cursor) && seen.size < 10, 'MCP tool page limit reached.')
      seen.add(cursor)
      const res = await client.listTools({ cursor }, { timeout: 15000 })
      all.push(...res.tools)
      cursor = res.nextCursor
      must(all.length <= 500 && (!cursor || res.tools.length > 0), 'MCP tool list exceeded its limit.')
    } while (cursor)
    if (!tool) return all.map((t) => ({ name: t.name, inputSchema: t.inputSchema }))
    must(all.filter((t) => t.name === tool).length === 1, 'The server does not offer this exact tool.')
    await verify()
    reviewTool(spec,all.find(t=>t.name===tool))
    const r = await client.callTool({ name: tool, arguments: data }, undefined, { timeout: 60000 })
    must(!r.isError, 'The MCP tool reported an error. Inspect the server before retrying.')
    const body = r.structuredContent
      ? JSON.stringify(r.structuredContent)
      : r.content
          .filter((v) => v.type === 'text')
          .map((v) => v.text)
          .join('\n')
    must(body, 'The MCP tool returned no text or structured data. Check the server before retrying.')
    return body.length > 15000 ? body.slice(0, 14950) + '\n[Output truncated]' : body
  } catch (e) {
    if (e instanceof IntegrationError) throw e
    throw new IntegrationError(
      'MCP connection or request failed. Check authorization, installation and server activity before retrying.'
    )
  } finally {
    await client?.close().catch(() => {})
    await transport?.close().catch(() => {})
    await rm(dir, { recursive: true, force: true })
  }
}
export async function mcpJob(job, c, verify, call = exchange) {
  const { server, tool, arguments: data } = job.params
  must(
    job.action === 'mcp' &&
      job.business === c.business &&
      catalog(c).some(
        (entry) =>
          entry.server === server && entry.agents.includes(job.agent) && entry.tools.includes(tool)
      ),
    'Allow this MCP server and tool for this business and role locally.'
  )
  must(
    data && typeof data === 'object' && !Array.isArray(data) && JSON.stringify(data).length <= 12000,
    'Use a JSON object for MCP arguments.'
  )
  const config=c.mcpServers[server]
  must(config.enabled!==false,'MCP connector disabled.')
  if(config.builtin==='utilities')return call(settings(config),tool,data,verify)
  const accept=await contract({...config,manifest:config.contracts?.[tool]},tool,data)
  await verify()
  const result=await call(settings(config), tool, data, verify)
  return JSON.stringify(accept(JSON.parse(result)))
}
export async function sharedGraph(c, repo, agent, query, verify, call = exchange) {
  const s = c.spanner
  must(
    s?.agents?.includes(agent) &&
      s.repos?.includes(repo.repo) &&
      repo.allowSharedGraph === true &&
      /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(s.project) &&
      /^[a-z][a-z0-9-]{1,62}[a-z0-9]$/.test(s.instance),
    'Enable this role and whole repository for a dedicated SpannerCG instance.'
  )
  const env = {
    SPANNERCG_SPANNER_BACKEND: 'cloud',
    SPANNERCG_SPANNER_PROJECT: s.project,
    SPANNERCG_SPANNER_INSTANCE: s.instance,
    CODEGRAPH_TELEMETRY: '0',
    GOOGLE_CLOUD_PROJECT: s.project,
  }
  if (s.credentialsPath) {
    must(isAbsolute(s.credentialsPath), 'Use an absolute local ADC path.')
    env.GOOGLE_APPLICATION_CREDENTIALS = s.credentialsPath
  }
  return call(
    {
      command: process.execPath,
      args: [
        join(base, 'node_modules/@google-cloud/spannercg/dist/bin/codegraph.js'),
        'serve',
        '--mcp',
        '--no-watch',
      ],
      env,reviews:s.reviews,
    },
    'spannercg_explore',
    { query, repo: repo.repo, maxFiles: 3 },
    verify
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const c = JSON.parse(await readFile('worker.json', 'utf8'))
  const server = process.argv[2]
  if (!server) console.log(JSON.stringify(catalog(c), null, 2))
  else {
    must(name.test(server) && Object.hasOwn(c.mcpServers, server), 'Unknown server.')
    console.log(
      JSON.stringify(await exchange(settings(c.mcpServers[server]), null, null, async () => {}), null, 2)
    )
  }
}
