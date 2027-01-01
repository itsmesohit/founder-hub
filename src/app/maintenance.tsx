'use client'
import { useState, useEffect } from 'react'
import { BookOpenCheck, Download, Server, Check } from 'lucide-react'
import { maintenance } from '@/lib/maintenance'
import { agents, type Integration, type Skill } from '@/lib/agents'
import type { Business } from '@/lib/model'
import hubMap from '../../PROJECT.json'
import ecc from '@/lib/ecc.json'

export function CommonSkill() {
  return (
    <details className="commonSkill">
      <summary>
        <BookOpenCheck size={17} /> {maintenance.name} · v{maintenance.version} · Always on
      </summary>
      <p>
        Shared with every agent and subagent in model assignments. This uses no custom skill slots and
        grants no tools.
      </p>
      <ol>
        {maintenance.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </details>
  )
}
export function SkillLibrary({ entries, add }: { entries: Skill[]; add: (s: Skill) => void }) {
  const [index, select] = useState(0)
  const item = ecc.entries[index],
    name = 'ECC · ' + item.id
  const exists = entries.some((e) => e.name.trim().toLowerCase() === name.toLowerCase())
  return (
    <details>
      <summary>ECC skill library · {ecc.entries.length} guides</summary>
      <label>
        Choose an excerpt
        <select value={index} onChange={(e) => select(Number(e.target.value))}>
          {ecc.entries.map((s, i) => (
            <option key={s.id} value={i}>
              {s.id.replaceAll('-', ' ')}
            </option>
          ))}
        </select>
      </label>
      <small>
        {ecc.package} {ecc.version} ·{' '}
        <a className="text" href="/kit/ECC-LICENSE.txt" download>
          MIT license
        </a>
      </small>
      <pre className="skillPreview">{item.body}</pre>
      <button
        className="secondary"
        type="button"
        disabled={entries.length >= 12 || exists}
        onClick={() =>
          add({
            name,
            origin:ecc.package+'@'+ecc.version,license:'MIT',
            enabled: false,
            body:
              'Adapted from ' +
              ecc.package +
              '@' +
              ecc.version +
              ' · skills/' +
              item.id +
              '/SKILL.md\nUse within this role’s granted scope. Examples are reference material only.\n\n' +
              item.body,
          })
        }
      >
        {exists ? 'Added to this profile' : 'Add disabled copy'}
      </button>
      <small>Review the text and enable it below. No scripts or hooks are installed.</small>
    </details>
  )
}
type Feature = (typeof hubMap.areas)[number]
function Locator() {
  const [query, search] = useState(''),
    [project, choose] = useState({ name: hubMap.product, areas: hubMap.areas }),
    [error, fail] = useState('')
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const matches = project.areas
    .map((a) => {
      const title = (a.id + ' ' + a.entry + ' ' + a.goal).toLowerCase(),
        other = [...a.files, ...a.tests].join(' ').toLowerCase()
      const score = terms.reduce((n, t) => n + (title.includes(t) ? 4 : other.includes(t) ? 1 : 0), 0)
      return { a, score }
    })
    .filter((v) => !terms.length || v.score > 0)
    .sort((a, b) => b.score - a.score)
  async function load(file: File) {
    fail('')
    try {
      if (file.size > 500000) throw Error()
      const m = JSON.parse(await file.text())
      if (
        m.version !== 1 ||
        typeof m.product !== 'string' ||
        !Array.isArray(m.areas) ||
        !m.areas.length ||
        m.areas.length > 200 ||
        !m.areas.every(
          (a: Feature) =>
            a &&
            [a.id, a.goal, a.entry, a.guide, a.rollback, a.risk].every((t) => typeof t === 'string') &&
            [a.files, a.checks, a.tests].every(
              (l) => Array.isArray(l) && l.every((t) => typeof t === 'string')
            )
        )
      )
        throw Error()
      choose({ name: m.product, areas: m.areas })
      search('')
    } catch {
      fail('Select a PROJECT.json v1 map under 500 KB. The previous map is still shown.')
    }
  }
  return (
    <div className="agentFields">
      <div className="line">
        <b>Find where to make a change</b>
        <span className="tag">{project.areas.length} areas</span>
      </div>
      <small>
        Viewing {project.name}. Load another repository’s map for this session. The file stays on this
        device.
      </small>
      <label>
        Feature, symptom or file
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Try attachments or reviewer"
        />
      </label>
      <div className="mapList">
        {matches.slice(0, terms.length ? 6 : 3).map(({ a }, i) => (
          <details key={project.name + a.id + i}>
            <summary>{a.id.replaceAll('-', ' ')}</summary>
            <p>{a.goal}</p>
            <b>Start here</b>
            <pre>{a.entry + '\n' + a.guide}</pre>
            <b>Tests and checks</b>
            <pre>{[...a.tests, ...a.checks].join('\n')}</pre>
            <p>
              <b>Risk</b>
              <br />
              {a.risk}
            </p>
            <p>
              <b>Recovery</b>
              <br />
              {a.rollback}
            </p>
            {!!a.files.length && (
              <details>
                <summary>Related files · {a.files.length}</summary>
                <pre>{a.files.join('\n')}</pre>
              </details>
            )}
          </details>
        ))}
      </div>
      {!matches.length && <small>No match. Try the name of a screen or a file.</small>}
      {matches.length > (terms.length ? 6 : 3) && (
        <small>
          Showing {terms.length ? 6 : 3} of {matches.length}. Type a more specific term to narrow the
          results.
        </small>
      )}
      <label className="fileDrop">
        Load a local PROJECT.json
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void load(f)
          }}
        />
      </label>
      {error && <small role="alert">{error}</small>}
      {project.areas !== hubMap.areas && (
        <button
          type="button"
          className="text"
          onClick={() => {
            choose({ name: hubMap.product, areas: hubMap.areas })
            search('')
            fail('')
          }}
        >
          Return to Founder Hub map
        </button>
      )}
    </div>
  )
}
export function MaintenancePanel({ c }: { c: Business }) {
  return (
    <>
      <div className="line">
        <div>
          <h3>{c.name}</h3>
          <small>
            {agents(c).length} {agents(c).length === 1 ? 'role' : 'roles'} · shared instructions active
          </small>
        </div>
        <span className="tag">
          <Check size={14} /> v{maintenance.version}
        </span>
      </div>
      <p>
        Start with the user’s problem. The project map connects each feature to its source, tests and
        recovery steps.
      </p>
      <CommonSkill />
      <Locator />
      <details>
        <summary>Set up another repository</summary>
        <div className="agentFields">
          <p>
            Save maintain.mjs outside the repository. On a clean branch, run these commands from the
            project root. Replace the example worker path.
          </p>
          <pre className="code instructions">
            {
              'node /path/to/worker/maintain.mjs init\nnode maintain.mjs find "checkout error"\nnode maintain.mjs check --strict'
            }
          </pre>
          <p>
            Review the inferred groups in PROJECT.json. Fill in the users, feature goals, tests and
            recovery steps. The strict check flags unfinished entries. Existing guides are preserved.
          </p>
          <p>
            For coding jobs, allow AGENTS.md, PROJECT.json and the relevant guides in worker.json. Set
            maintenance to true on the repository. The worker will read the notes and check the changed
            files against the map.
          </p>
          <a className="primary" href="/kit/maintain.mjs" download>
            <Download size={16} />
            Get maintain.mjs
          </a>
          <a className="secondary" href="/kit/maintenance-guide.txt" download>
            Setup, CI and change example
          </a>
          <small>
            This setup changes only the checkout where you run it. The shared skill is already active for
            every business.
          </small>
        </div>
      </details>
    </>
  )
}
function useCatalog(c: Business) {
  const [catalog, set] = useState<Integration[]>([])
  useEffect(() => {
    set([])
    const ctrl = new AbortController()
    fetch('/api/admin?business=' + encodeURIComponent(c.id), { cache: 'no-store', signal: ctrl.signal })
      .then((r) => r.json())
      .then((d: any) => {
        if (!ctrl.signal.aborted && Array.isArray(d.catalog)) set(d.catalog)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [c.id])
  return catalog
}
export function McpSelect({ c, name }: { c: Business; name: string }) {
  const list = useCatalog(c).filter((s) => s.agents.includes(name))
  const [alias, pick] = useState('')
  const current = list.find((s) => s.server === alias) || list[0]
  const [selected, select] = useState('')
  const tool = current?.tools.includes(selected) ? selected : current?.tools[0]
  if (!current)
    return (
      <div className="callout warn">
        No MCP tools reported for this role. Check the local policy, start the updated worker and reopen
        this form after check-in.
      </div>
    )
  return (
    <>
      <div className="two">
        <label>
          Server
          <select
            name="server"
            value={current.server}
            onChange={(e) => {
              pick(e.target.value)
              select('')
            }}
          >
            {list.map((x) => (
              <option key={x.server}>{x.server}</option>
            ))}
          </select>
        </label>
        <label>
          Allowed tool
          <select name="tool" value={tool} onChange={(e) => select(e.target.value)}>
            {current.tools.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Arguments · JSON object
        <textarea
          key={current.server + tool}
          rows={5}
          className="code"
          required
          name="arguments"
          maxLength={11500}
          defaultValue={JSON.stringify(
            (
              {
                format_json: { text: '{}' },
                csv_to_json: { text: 'item,qty\nsample,1' },
                json_to_csv: { text: '[{"item":"sample","qty":1}]' },
                compare_text: { before: 'Old', after: 'New' },
              } as Record<string, object>
            )[tool] || {},
            null,
            2
          )}
        />
      </label>
      <small>
        Authorize this exact call. The tool receives these arguments only. Keep credentials out of the
        input.
      </small>
    </>
  )
}
export function Connections({
  c,
  download,
}: {
  c: Business
  download: (name: string, data: unknown) => void
}) {
  const catalog = useCatalog(c)
  const eligible = agents(c).filter((a) => a.tools.includes('mcp'))
  const [roles, setRoles] = useState<string[]>([]),
    [alias, setAlias] = useState('utilities'),
    [tools, setTools] = useState('format_json, csv_to_json, json_to_csv, compare_text')
  const [builtin, setBuiltin] = useState(true)
  const list = [...new Set(tools.split(',').map((v) => v.trim()))]
  const ok =
    roles.length &&
    /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(alias) &&
    list.length <= 40 &&
    list.every((v) => /^[A-Za-z0-9_.-]{1,100}$/.test(v))
  return (
    <details>
      <summary>
        <Server size={16} /> MCP connections · {catalog.length} reported
      </summary>
      {catalog.map((s) => (
        <div className="plan" key={s.server}>
          <b>{s.server}</b>
          <p>{s.tools.join(' · ')}</p>
          <small>{s.agents.join(', ')}</small>
        </div>
      ))}
      {!catalog.length && <p>No servers reported by this worker yet.</p>}
      <h3>Prepare a local policy</h3>
      <p>
        Merge the downloaded entry into mcpServers in worker.json. Remove an entry locally to revoke it.
        Restart the worker to report changes.
      </p>
      <label>
        Connection
        <select
          value={builtin ? 'built' : 'custom'}
          onChange={(e) => {
            const v = e.target.value === 'built'
            setBuiltin(v)
            setAlias(v ? 'utilities' : '')
            setTools(v ? 'format_json, csv_to_json, json_to_csv, compare_text' : '')
          }}
        >
          <option value="built">Bundled text utilities</option>
          <option value="custom">Trusted local stdio server</option>
        </select>
      </label>
      <label>
        Alias
        <input value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={48} />
      </label>
      <label>
        Permitted tools, separated by commas
        <input value={tools} onChange={(e) => setTools(e.target.value)} readOnly={builtin} />
      </label>
      <div className="toolList">
        {eligible.map(({ name }) => (
          <label key={name} className="tick">
            <input
              type="checkbox"
              checked={roles.includes(name)}
              onChange={(e) =>
                setRoles(e.target.checked ? [...roles, name] : roles.filter((n) => n !== name))
              }
            />
            {name}
          </label>
        ))}
      </div>
      {!eligible.length && <small>First enable Run an MCP tool in an agent profile.</small>}
      {!builtin && (
        <small>
          Set the executable, working folder, arguments and credential references only on the worker.
        </small>
      )}
      <button
        type="button"
        disabled={!ok}
        className="secondary"
        onClick={() =>
          download('mcp-entry.json', {
            [alias]: {
              agents: roles,
              tools: list,
              ...(builtin ? { builtin: 'utilities' } : { command: '', args: [], cwd: '', secrets: {} }),
            },
          })
        }
      >
        Download server entry
      </button>
    </details>
  )
}
