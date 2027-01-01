// Dependency-free map reader. No config, command or test from a project is ever executed here.
import { execFileSync } from 'node:child_process'
import { lstat, readFile, writeFile, realpath, copyFile, unlink } from 'node:fs/promises'
import { constants } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const required = ['AGENTS.md', 'PROJECT.json']
const isCode = (p) =>
  /\.(?:[mc]?[tj]sx?|py|java|kt|kts|go|rs|swift|dart|vue|svelte|rb|cs|cpp|c|h|php|scala|sql|css|scss|html|sh|tf|graphql|proto)$/i.test(
    p
  ) || /(^|\/)Dockerfile(\.|$)/.test(p)
const testFile = (p) =>
  /(^|\/)(__tests__|tests?|specs?)\/|(^|[./_-])(test|spec)[._-]|(Test|Tests)\.[a-z]+$/.test(p)
const check = (ok, m) => {
  if (!ok) throw Error(m)
}
const nonempty = (v) => typeof v === 'string' && v.trim().length > 0
const safe = (p) =>
  nonempty(p) &&
  p.length <= 280 &&
  !/[\\\x00-\x1f]/.test(p) &&
  p
    .split('/')
    .every(
      (s) => s && s !== '.' && s !== '..' && !/^(\.git|\.env|secrets?|credentials?)(\.|$)/i.test(s)
    ) &&
  !/\.(key|pem|p12|pfx|keystore)$/i.test(p)
const words = (s) => s.toLowerCase().match(/[\p{L}\d_-]{3,}/gu) || []
export function rank(areas, query) {
  const needle = query.trim().toLowerCase()
  const terms = new Set(words(query))
  const score = (a) => {
    const names = new Set(words([a.id, a.goal, a.entry, ...a.files, ...a.tests].join(' ')))
    if (needle && a.entry.toLowerCase() === needle) return 1000
    if (needle && [...a.files, ...a.tests].some((p) => p.toLowerCase() === needle)) return 500
    return [...terms].reduce(
      (n, t) => n + (names.has(t) ? 3 : a.id.includes(t) || a.goal.toLowerCase().includes(t) ? 1 : 0),
      0
    )
  }
  return areas
    .map((a) => ({ a, n: score(a) }))
    .sort((a, b) => b.n - a.n)
    .map((v) => v.a)
}
export function validateMap(map, files, { partial = false, strict = false } = {}) {
  const known = new Set(files),
    ids = new Set(),
    mapped = new Set()
  const path = (p) => {
    check(safe(p), 'Unsafe path in PROJECT.json')
    if (!partial) check(known.has(p), 'Stale or missing map entry for ' + p)
    mapped.add(p)
  }
  required.forEach(path)
  check(
    map?.version === 1 &&
      nonempty(map.product) &&
      nonempty(map.users) &&
      Array.isArray(map.areas) &&
      map.areas.length &&
      map.areas.length <= 200,
    'Expected PROJECT.json v1 with product, users and areas'
  )
  for (const area of map.areas) {
    check(
      typeof area?.id === 'string' && /^[a-z][a-z0-9-]{0,59}$/.test(area.id) && !ids.has(area.id),
      'Missing or duplicate feature ID'
    )
    ids.add(area.id)
    check(
      ['goal', 'entry', 'guide', 'risk', 'rollback'].every((k) => nonempty(area[k])) &&
        ['files', 'tests', 'checks'].every((k) => Array.isArray(area[k]) && area[k].every(nonempty)) &&
        area.checks.length,
      'Incomplete feature ' + area.id
    )
    if (strict)
      check(
        !JSON.stringify(area).includes('REVIEW_ME') &&
          !map.users.includes('REVIEW_ME') &&
          area.tests.length,
        'Finish the guide and test mapping for ' + area.id
      )
    ;[area.entry, area.guide, ...area.files, ...area.tests].forEach(path)
  }
  if (!partial) {
    const missing = files.filter((p) => isCode(p) && !mapped.has(p))
    check(
      !missing.length,
      'Unmapped source or tests. Add to PROJECT.json · ' + missing.slice(0, 12).join(', ')
    )
  }
  return map
}
// The device worker exposes only operator-permitted files. Global coverage stays in the project's own check.
export async function contextFor(paths, read, query, needed = false) {
  const permitted = new Set(paths)
  if (!required.every((p) => permitted.has(p))) {
    check(!needed, 'Allow AGENTS.md and PROJECT.json in repository paths and commit both documents')
    return ''
  }
  const map = validateMap(JSON.parse(await read('PROJECT.json')), paths, { partial: true })
  const matches = rank(
    map.areas.filter((a) => permitted.has(a.entry) || a.files.some((p) => permitted.has(p))),
    query || ''
  ).slice(0, 3)
  check(!needed || matches.length, 'No mapped feature is in the permitted checkout')
  const parts = [(await read('AGENTS.md')).slice(0, 3200)]
  const guides = new Set()
  for (const a of matches) {
    const paths = [a.entry, ...a.files, ...a.tests].filter((p) => permitted.has(p))
    parts.push(
      JSON.stringify({ area: a.id, goal: a.goal, paths, risk: a.risk, rollback: a.rollback }).slice(
        0,
        1600
      )
    )
    if (permitted.has(a.guide) && !guides.has(a.guide)) {
      guides.add(a.guide)
      parts.push(a.guide + '\n' + (await read(a.guide)).slice(0, 2000))
    }
  }
  return parts.join('\n').slice(0, 13500)
}
const git = (...args) =>
  execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], { encoding: 'utf8', maxBuffer: 16000000 })
async function plain(p) {
  check(safe(p) && (await realpath(p)) === resolve(p), 'Unsafe or missing project file')
  const stat = await lstat(p)
  check(stat.isFile() && stat.size <= 500000, 'Expected a regular file under 500 KB · ' + p)
  return readFile(p, 'utf8')
}
async function init(files) {
  const project = basename(process.cwd()).replace(/[\x00-\x1f]/g, ' ')
  const names = [...required, 'MAINTENANCE.md', 'maintain.mjs']
  for (const p of names) {
    try {
      await lstat(p)
      throw Error('Existing ' + p + ' preserved. Merge manually or run init in a separate checkout.')
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  const source = files.filter(isCode)
  check(
    source.length && source.every(safe),
    'Start with tracked source and review any sensitive paths first.'
  )
  const tests = source.filter(testFile),
    groups = new Map()
  for (const p of source.filter((p) => !testFile(p))) {
    const parts = p.split('/')
    const area = parts.length > 2 ? parts.slice(0, 2).join('/') : parts.length === 2 ? parts[0] : 'root'
    if (!groups.has(area)) groups.set(area, [])
    groups.get(area).push(p)
  }
  check(groups.size && groups.size <= 200, 'Group the source into at most 200 areas first.')
  const skill = JSON.parse(
    await readFile(new URL('./maintenance.json', import.meta.url), 'utf8').catch(async (e) => {
      if (e.code !== 'ENOENT') throw e
      return readFile(new URL('../../lib/maintenance.json', import.meta.url), 'utf8')
    })
  )
  const areas = Array.from(groups, ([name, paths], i) => {
    const entry = paths.find((f) => /\/(main|index|page|app|server)\./i.test(f)) || paths[0]
    return {
      id:
        'area-' +
        (i + 1) +
        '-' +
        (name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 38) || 'code'),
      goal: 'REVIEW_ME · Describe the user journey through ' + name,
      entry,
      files: paths.filter((p) => p !== entry),
      tests: i === 0 ? tests : tests.filter((p) => p.startsWith(name + '/')),
      guide: 'MAINTENANCE.md',
      checks: ['REVIEW_ME · Record the approved check commands and expected results'],
      risk: 'REVIEW_ME · List invariants and permission boundaries',
      rollback: 'REVIEW_ME · Document the last safe state and recovery check',
    }
  })
  areas[0].files.push('maintain.mjs')
  const map = {
    version: 1,
    product: project,
    users: 'REVIEW_ME · Who uses this product and what should they accomplish?',
    areas,
  }
  validateMap(map, [...files, ...names])
  const json = JSON.stringify(map, null, 2) + '\n'
  check(Buffer.byteLength(json) < 175000, 'Split this project into smaller maps first.')
  const agent =
    [
      '# ' + project,
      'Use PROJECT.json to locate the feature and MAINTENANCE.md to understand it. Run node maintain.mjs find "symptom", then node maintain.mjs check --strict.',
      ...skill.steps,
    ].join('\n\n') + '\n'
  const guide =
    [
      '# Maintaining ' + project,
      'Start with one human journey. Replace the inferred areas and REVIEW_ME entries with verified product facts. Assign tests to the features they cover. Keep reusable logic near its owner and isolate external services.',
      '## Run locally',
      'Record the runtime, lockfile install command, configuration names, fixture setup and first successful check. Omit credential values.',
      '## Change a feature',
      'For each area, describe the trigger, entry point, data owner, permission boundary, response and failure path. Include one reproduction, focused test, full suite and recovery check.',
      '## Handoff',
      'Record the user outcome, changed files, proof, open risk, rollback and who decides next. Keep decisions in version control.',
    ].join('\n\n') + '\n'
  const created = []
  try {
    for (const [p, body] of [
      ['AGENTS.md', agent],
      ['PROJECT.json', json],
      ['MAINTENANCE.md', guide],
    ]) {
      await writeFile(p, body, { flag: 'wx' })
      created.push(p)
    }
    await copyFile(fileURLToPath(import.meta.url), 'maintain.mjs', constants.COPYFILE_EXCL)
  } catch (e) {
    await Promise.all(created.map((p) => unlink(p)))
    throw e
  }
  console.log(
    'Created a draft map for ' +
      source.length +
      ' source and test files. Verify the areas, tests and guides. Check with node maintain.mjs check --strict.'
  )
}
export async function main([op, ...args]) {
  check(git('rev-parse', '--show-prefix').trim() === '', 'Run from the repository root.')
  const files = git(
    'ls-files',
    '-z',
    '--cached',
    ...(op === 'init' ? [] : ['--others', '--exclude-standard'])
  )
    .split('\0')
    .filter(Boolean)
  if (op === 'init') return init(files)
  check(
    ['check', 'find'].includes(op),
    'Usage · node maintain.mjs init | find "symptom" | check [--strict]'
  )
  const map = validateMap(JSON.parse(await plain('PROJECT.json')), files, {
    strict: args.includes('--strict'),
  })
  const refs = new Set([
    'AGENTS.md',
    ...map.areas.flatMap((a) => [a.entry, a.guide, ...a.tests, ...a.files]),
  ])
  for (const p of refs) {
    check(
      (await realpath(p)) === resolve(p) && (await lstat(p)).isFile(),
      'Missing or unsafe mapped file · ' + p
    )
  }
  for (const p of new Set(['AGENTS.md', ...map.areas.map((a) => a.guide)]))
    check((await plain(p)).trim().length >= 60, 'Complete the guide · ' + p)
  if (op === 'find') {
    check(args.length, 'Supply a symptom or source path.')
    console.log(JSON.stringify(rank(map.areas, args.join(' ')).slice(0, 3), null, 2))
  } else
    console.log(
      'Map verified · ' +
        map.areas.length +
        ' areas · ' +
        files.filter(isCode).length +
        ' source and test files'
    )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
}
