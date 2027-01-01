import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
const run = (args, html = '') =>
  new Promise((resolve, reject) => {
    const child = execFile(
      'docker',
      args,
      {
        timeout: 18000,
        maxBuffer: 512000,
        env: Object.fromEntries(
          Object.entries(process.env).filter(([k]) =>
            /^(HOME|PATH|DOCKER_CONFIG|XDG_RUNTIME_DIR|APPDATA|USERPROFILE|SystemRoot|WINDIR|SystemDrive|COMSPEC|PATHEXT|TEMP|TMP|LOCALAPPDATA|ProgramFiles|ProgramFiles\(x86\))$/i.test(k)
          )
        ),
      },
      (err, out) => (err ? reject(err) : resolve(out))
    )
    child.stdin.on('error', () => {})
    child.stdin.end(html)
  })
export async function renderBlood(image, html, execute = run) {
  if (!/^sha256:[0-9a-f]{64}$/.test(image)) throw Error('Missing Blood Browser image')
  const engine = await execute(['info', '--format', '{{json .SecurityOptions}} {{.OperatingSystem}}'])
  if (!/rootless|Docker Desktop/i.test(engine)) throw Error('Use rootless Docker or Docker Desktop')
  const name = 'fh-blood-' + randomUUID()
  try {
    return await execute(
      [
        'run',
        '--rm',
        '--pull=never',
        '-i',
        '--name',
        name,
        ...(process.env.FOUNDER_SESSION?['--label','founder.session='+process.env.FOUNDER_SESSION]:[]),
        '--network=none',
        '--read-only',
        '--user=10001:10001',
        '--security-opt=no-new-privileges',
        '--cap-drop=ALL',
        '--memory=512m',
        '--pids-limit=64',
        '--cpus=1',
        '--tmpfs',
        '/tmp:rw,nosuid,nodev,noexec,size=48m,mode=1777',
        '--entrypoint',
        '/bin/sh',
        image,
        '-ec',
        'cat > /tmp/page.html && exec blood-browser markdown --no-js file:///tmp/page.html',
      ],
      html
    )
  } finally {
    await execute(['rm', '-f', name]).catch(() => {})
  }
}
export async function readBlood(url, image, request, render = renderBlood) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return ''
  if (!request) throw Error('Supply a validated transport. Use readApproved for real reads.')
  const res = await request(u.href, {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(12000),
    headers: { accept: 'text/html' },
  })
  if (!res.ok || !/^text\/html\b/i.test(res.headers.get('content-type') || '')) {
    await res.body?.cancel()
    return ''
  }
  const parts = []
  let bytes = 0
  for await (const p of res.body) {
    if ((bytes += p.length) > 2500000) return ''
    parts.push(p)
  }
  return render(image, Buffer.concat(parts))
}
