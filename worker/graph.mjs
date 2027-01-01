import { fileURLToPath } from 'node:url'
import { join, dirname, sep } from 'node:path'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { IntegrationError, sharedGraph } from './integrations.mjs'
const script = fileURLToPath(
  new URL('./node_modules/@colbymchenry/codegraph/npm-shim.js', import.meta.url)
)
const fail = (m) => {
  throw new IntegrationError(m)
}
export async function graphFor({ job, c, repo, dir, paths, read, verify }) {
  const { graph, symbol } = job.params
  if (!graph) return null
  if (typeof symbol !== 'string' || !symbol.trim() || symbol.length > 300 || symbol.includes('\0'))
    fail('Specify a symbol or file to explore.')
  if (graph === 'spanner') {
    const context = await sharedGraph(c, repo, job.agent, symbol, verify)
    return { context, label: 'SpannerCG · shared snapshot, verify against the checkout' }
  }
  if (graph !== 'local' || repo.allowCodeGraph !== true)
    fail('Enable local CodeGraph for this repository on the device.')
  // A fresh index of permitted text files from this base only. No .git, dotfiles, links or repository config.
  const cwd = join(dir, 'index'),
    home = join(dir, 'graph-home')
  await mkdir(cwd, { mode: 0o700 })
  await mkdir(home, { mode: 0o700 })
  async function run(...args) {
    await verify()
    try {
      const { stdout } = await promisify(execFile)(process.execPath, [script, ...args], {
        cwd,
        encoding: 'utf8',
        timeout: 90000,
        maxBuffer: 2000000,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: home, TMP: home, USERPROFILE: home, HOME: home, CODEGRAPH_TELEMETRY: '0', CI: '1', NO_COLOR: '1' },
      })
      return stdout
    } catch {
      fail('CodeGraph failed. Check the pinned package, available memory and permitted source paths.')
    }
  }
  let total = 0,
    count = 0
  if (paths.length > 10000) fail('Reduce the local graph to 10,000 files or fewer.')
  for (const p of paths) {
    let content
    try {
      content = await read(p)
    } catch {
      continue
    }
    if ((total += Buffer.byteLength(content)) > 64000000) fail('Reduce CodeGraph inputs to 64 MB.')
    const dest = join(cwd, p)
    if (!dest.startsWith(cwd + sep)) fail('Unexpected graph path.')
    await mkdir(dirname(dest), { recursive: true, mode: 0o700 })
    await writeFile(dest, content, { mode: 0o600, flag: 'wx' })
    count++
  }
  if (!count) fail('No permitted source text to index.')
  await run('init', '--yes', '--local-only')
  const context = (await run('explore', '--max-files', '3', '--', symbol)).slice(0, 15000)
  const affected = async (files) => {
    const known = files.filter((f) => paths.includes(f))
    if (!known.length) return []
    try {
      const data = JSON.parse(await run('affected', '--json', '--', ...known))
      return data.affectedTests.filter((p) => paths.includes(p)).slice(0, 10000)
    } catch {
      fail('CodeGraph could not determine affected tests. Check the local installation.')
    }
  }
  return { label: 'Local CodeGraph · ' + count + ' indexed inputs', context, affected }
}
export async function removeIndex(dir) {
  for (const folder of ['index', 'graph-home'])
    await rm(join(dir, folder), { recursive: true, force: true })
}
