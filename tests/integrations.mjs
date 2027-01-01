import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, mcpJob, sharedGraph } from '../worker/integrations.mjs'
import { variables } from '../worker/spanner-plan.mjs'
import { research } from '../worker/research.mjs'
import { readBlood, renderBlood } from '../worker/blood.mjs'
import { validateMap, rank } from '../worker/maintain.mjs'
import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile, readFile, rm, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
const verify = async () => {}
const policy = {
  business: 'team',
  agents: [{ name: 'dev', tools: ['research', 'mcp'] }],
  mcpServers: {
    utilities: {
      builtin: 'utilities',
      tools: ['format_json'],
      agents: ['dev'],
      secrets: { SECRET: 'hidden' },
    },
  },
}
test('MCP grants require role, company, server and tool. Catalog excludes programs and secret references.', async () => {
  assert.deepEqual(catalog(policy), [{ server: 'utilities', agents: ['dev'], tools: ['format_json'] }])
  const job = {
    business: 'team',
    agent: 'dev',
    action: 'mcp',
    params: { server: 'utilities', tool: 'format_json', arguments: { text: 'hello' } },
  }
  for (const edit of [
    { business: 'other' },
    { agent: 'other' },
    { params: { ...job.params, tool: 'send' } },
    { params: { ...job.params, server: 'constructor' } },
  ]) {
    await assert.rejects(
      mcpJob({ ...job, ...edit }, policy, verify, () => assert.fail()),
      /Allow this MCP/
    )
  }
  const data = await mcpJob(job, policy, verify, async (spec, tool, d) => {
    assert.equal(spec.command, process.execPath)
    assert.equal(tool, 'format_json')
    return d
  })
  assert.deepEqual(data, job.params.arguments)
})
test('SpannerCG uses only the scoped explore tool. Plans protect data and separate read and write identities.', async () => {
  const repo = { repo: 'org/store', allowSharedGraph: true }
  const c = {
    business: 'a',
    repositories: { web: repo },
    spanner: {
      agents: ['dev'],
      repos: ['org/store'],
      instance: 'graph-test',
      project: 'store-test',
      region: 'regional-us-central1',
      readers: ['group:dev@example.org'],
      writers: ['group:publisher@example.org'],
    },
  }
  const v = variables(c)
  assert.equal(v.deletion_protection, true)
  assert.equal(v.grant_writer_database_admin, false)
  assert.equal(v.create_instance, false)
  await sharedGraph(c, repo, 'dev', 'checkout', verify, async (s, tool, d) => {
    assert.equal(tool, 'spannercg_explore')
    assert.equal(s.env.SPANNERCG_SPANNER_INSTANCE, 'graph-test')
    assert.deepEqual(d, { repo: repo.repo, query: 'checkout', maxFiles: 3 })
  })
  await assert.rejects(sharedGraph(c, { ...repo, allowSharedGraph: false }, 'dev', 'checkout', verify))
  await assert.rejects(sharedGraph(c, repo, 'other', 'checkout', verify))
  c.spanner.writers = c.spanner.readers
  assert.throws(() => variables(c))
})
test('Blood receives bounded HTML and no network, Chromium retries failed allowed pages only', async () => {
  const image = 'sha256:' + 'b'.repeat(64)
  const execute = async (args, html) => {
    if (args[0] === 'info') return 'rootless'
    if (args[0] === 'run') {
      assert.ok(args.includes('--network=none') && args.includes('--read-only') && !args.includes('-v'))
      assert.match(args.at(-1), /--no-js/)
      assert.equal(html.toString(), '<p>ok</p>')
      return 'ok'
    }
  }
  const out = await readBlood(
    'https://example.test/page',
    image,
    async (url, opts) => {
      assert.equal(opts.redirect, 'error')
      assert.equal(opts.credentials, 'omit')
      return new Response('<p>ok</p>', { headers: { 'content-type': 'text/html' } })
    },
    (id, html) => renderBlood(id, html, execute)
  )
  assert.equal(out, 'ok')
  process.env.FH_KEY_SEARCH = 'test'
  const request = async () =>
    Response.json({
      web: {
        results: ['https://safe.test/one', 'https://safe.test/two', 'https://other.test/private'].map(
          (url) => ({ url })
        ),
      },
    })
  const read = async (pages) => {
    assert.deepEqual(
      pages.map((x) => x.url),
      ['https://safe.test/two']
    )
    pages[0].extract = 'fallback'
  }
  const blood = async (url) => {
    if (url.endsWith('one')) return 'first'
    throw Error()
  }
  const r = await research(
    { business: 'team', agent: 'dev', action: 'research', params: { query: 'known', limit: 3 } },
    { ...policy, bloodImage: image, researchOrigins: ['https://safe.test'] },
    { verify, request, read, blood }
  )
  assert.match(r.report, /Blood Browser/)
  assert.match(r.report, /Chromium/)
  assert.match(r.report, /Search snippet only/)
})
test('Repository bootstrap never overwrites. Strict validation rejects unfinished entries, missing coverage and stale paths.', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'fh-map-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const run = (...args) => execFileSync(process.execPath, args, { cwd, stdio: 'pipe', encoding: 'utf8' })
  execFileSync('git', ['init', '-q'], { cwd })
  await writeFile(join(cwd, 'cart.js'), 'export const n=1')
  await writeFile(join(cwd, 'cart.test.js'), '// test')
  execFileSync('git', ['add', '.'], { cwd })
  const kit = join(cwd, 'kit')
  await import('node:fs/promises').then((fs) => fs.mkdir(kit))
  await copyFile(resolve('worker/maintenance.json'), join(kit, 'maintenance.json'))
  await copyFile(resolve('worker/maintain.mjs'), join(kit, 'maintain.mjs'))
  run('kit/maintain.mjs', 'init')
  await rm(kit, { recursive: true })
  const map = JSON.parse(await readFile(join(cwd, 'PROJECT.json'), 'utf8'))
  assert.throws(() => run('maintain.mjs', 'init'))
  assert.match(run('maintain.mjs', 'check'), /verified/)
  assert.throws(() => run('maintain.mjs', 'check', '--strict'))
  assert.match(run('maintain.mjs', 'find', 'cart'), /cart.js/)
  const complete = JSON.stringify(map).replaceAll('REVIEW_ME', 'Approved')
  await writeFile(join(cwd, 'PROJECT.json'), complete)
  assert.match(run('maintain.mjs', 'check', '--strict'), /verified/)
  await writeFile(join(cwd, 'new.ts'), 'export {}')
  assert.throws(() => run('maintain.mjs', 'check'), /Unmapped/)
  assert.throws(() => validateMap(map, ['AGENTS.md', 'PROJECT.json']), /missing/)
  const [area] = map.areas
  assert.equal(
    rank(
      [
        { ...area, id: 'other' },
        { ...area, id: 'payments' },
      ],
      'payments'
    )[0].id,
    'payments'
  )
})
