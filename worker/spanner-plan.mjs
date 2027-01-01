// Offline configuration only. Never acquires credentials, runs Terraform or creates resources.
import { readFile, mkdir, writeFile, cp, copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const check = (v, m) => {
  if (!v) throw Error(m)
}
export function variables(c) {
  const s = c.spanner
  check(
    /^[\w-]+$/.test(c.business) &&
      s &&
      /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(s.project) &&
      /^[a-z][a-z0-9-]{1,62}[a-z0-9]$/.test(s.instance) &&
      /^regional-[a-z0-9-]+$/.test(s.region),
    'Set the business, Google Cloud project, instance and regional configuration.'
  )
  const repos = s.repos
  check(
    Array.isArray(repos) &&
      repos.length &&
      repos.every(
        (repo) =>
          /^[\w-]+\/[\w][\w.-]*$/.test(repo) &&
          Object.values(c.repositories || {}).some((r) => r.repo === repo && r.allowSharedGraph === true)
      ),
    'Every shared repository must be explicitly enabled locally.'
  )
  const keys = repos.map((r) =>
    (
      'cg-' +
      r
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
    )
      .slice(0, 30)
      .replace(/-+$/, '')
  )
  check(new Set(keys).size === keys.length, 'Resolve overlapping graph database names first.')
  const principals = [s.readers, s.writers]
  check(
    principals.every(
      (a) =>
        Array.isArray(a) &&
        a.length > 0 &&
        a.every((p) => /^(serviceAccount|group|user):[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]+$/.test(p))
    ) && !s.readers.some((r) => s.writers.includes(r)),
    'Specify distinct reader and writer IAM identities.'
  )
  const wif = s.githubFederation === true
  const org = repos[0].split('/')[0]
  check(!wif || repos.every((r) => r.startsWith(org + '/')), 'Use a single owner for GitHub federation.')
  return {
    project_id: s.project,
    instance_name: s.instance,
    region_config: s.region,
    instance_edition: 'ENTERPRISE',
    create_instance: s.createInstance === true,
    deletion_protection: true,
    enable_autoscaling: true,
    autoscaling_min_nodes: 1,
    autoscaling_max_nodes: 2,
    reader_members: s.readers,
    writer_members: s.writers,
    grant_writer_database_admin: false,
    grant_ci_database_admin: false,
    create_ci_service_account: wif,
    enable_workload_identity_federation: wif,
    ...(wif ? { wif_oidc_provider_type: 'github', wif_github_org: org, wif_github_repos: repos } : {}),
    repos,
    enable_managed_sync_job: false,
    sync_ephemeral: true,
    sync_store_source: false,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const c = JSON.parse(await readFile('worker.json', 'utf8')),
    vars = variables(c)
  const pkg = fileURLToPath(new URL('./node_modules/@google-cloud/spannercg/', import.meta.url))
  check(
    JSON.parse(await readFile(join(pkg, 'package.json'), 'utf8')).version === '0.1.19',
    'Install the pinned SpannerCG package.'
  )
  const target = 'spanner-' + c.business
  await mkdir(target, { mode: 0o700 })
  await cp(join(pkg, 'terraform'), target, { recursive: true, force: false })
  await copyFile(join(pkg, 'LICENSE'), join(target, 'LICENSE'))
  await writeFile(join(target, 'terraform.tfvars.json'), JSON.stringify(vars, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  })
  console.log('Prepared ' + target + ' for local review. No Google Cloud calls were made.')
}
