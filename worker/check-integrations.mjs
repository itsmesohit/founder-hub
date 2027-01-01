import { graphFor, removeIndex } from './graph.mjs'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mcpJob } from './integrations.mjs'
const dir = await mkdtemp(join(tmpdir(), 'fh-smoke-'))
const files = {
  'src/sum.js': 'export function sum(a,b){return a+b}',
  'test/sum.test.js': "import {sum} from '../src/sum.js';test('sum',()=>sum(1,2))",
}
const verify = async () => {}
try {
  const g = await graphFor({
    job: { params: { graph: 'local', symbol: 'sum' } },
    c: {},
    repo: { allowCodeGraph: true },
    dir,
    paths: Object.keys(files),
    read: async (p) => files[p],
    verify,
  })
  assert.match(g.context, /src\/sum/)
  assert.deepEqual(await g.affected(['src/sum.js']), ['test/sum.test.js'])
  console.log(g.label, 'verified affected test')
  await removeIndex(dir)
  const c = {
    business: 'smoke',
    agents: [{ name: 'worker', tools: ['mcp'] }],
    mcpServers: {
      local: {
        builtin: 'utilities',
        agents: ['worker'],
        tools: ['csv_to_json', 'format_json', 'compare_text', 'json_to_csv'],
      },
    },
    repositories: { web: { repo: 'demo/store', allowSharedGraph: true } },
    spanner: {
      instance: 'fh-test',
      project: 'fixture-project',
      region: 'regional-us-central1',
      repos: ['demo/store'],
      readers: ['group:readers@example.com'],
      writers: ['group:writers@example.com'],
    },
  }
  const vals = [
    { text: 'n,v\nx,2' },
    { text: '{"x":1}' },
    { before: 'a', after: 'b' },
    { text: '[{"n":"x","v":2}]' },
  ]
  for (const [i, tool] of c.mcpServers.local.tools.entries()) {
    const output = await mcpJob(
      {
        agent: 'worker',
        action: 'mcp',
        business: 'smoke',
        params: { server: 'local', tool, arguments: vals[i] },
      },
      c,
      verify
    )
    assert.ok(output.includes(['"2"', '"x"', '+b', 'x,2'][i]))
    console.log(tool, 'passed')
  }
  await writeFile(join(dir, 'worker.json'), JSON.stringify(c))
  console.log(
    execFileSync(process.execPath, [fileURLToPath(new URL('./spanner-plan.mjs', import.meta.url))], {
      cwd: dir,
      encoding: 'utf8',
    })
  )
  const vars = JSON.parse(await readFile(join(dir, 'spanner-smoke', 'terraform.tfvars.json')))
  const defs = await readFile(join(dir, 'spanner-smoke', 'variables.tf'), 'utf8')
  for (const name in vars) assert.ok(defs.includes('variable "' + name + '"'), name)
  assert.ok(
    (await readFile(join(dir, 'spanner-smoke', 'modules', 'spannercg', 'schemas', 'schema.spanner.sql')))
      .length > 1000
  )
  console.log('SpannerCG inputs and templates checked')
} finally {
  await rm(dir, { recursive: true, force: true })
}
