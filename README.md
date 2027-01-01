# Founder Hub Local 3.0.0

Founder Hub is a local Windows desktop workspace for running multiple businesses with AI specialists and human teammates. It keeps company records and a task queue in SQLite, runs authorized jobs on the machine and brings exceptions back to the founder.

**Development edition.** The public source uses examples and a reserved placeholder for the optional online import. Historical customer builds, personal portfolio data, live accounts, certificates, secrets and installers are excluded. No background service is installed by cloning this project.

## Start from source on Windows 11 x64

Use a disposable standard Windows account for initial testing. Keep a verified, encrypted backup before upgrading an existing workspace. Use Node.js 24.24.0 x64, npm, Git and a verified Electron 45.8.3 Windows distribution extracted to electron/win. Check its release zip against electron/SHASUMS256.txt. The optional native helper, Docker Desktop, WSL and remote review are separate components.

From the repository root in PowerShell, run these commands in order. Stop if any step fails.

~~~powershell
npm --prefix src ci --ignore-scripts
npm --prefix worker ci --ignore-scripts
npm --prefix buildtools ci --ignore-scripts
node buildtools/manifest.mjs --check
npm --prefix src run build
npm --prefix src run typecheck
node worker/self-check.mjs
$env:FH_DEV_NODE = (Get-Command node.exe).Source
& ".\electron\win\electron.exe" ".\app"
~~~

The dashboard is the Electron app. The worker scripts are internal components. This launch uses a developer distribution. For build inputs and release checks see [BUILD.md](BUILD.md). A production distribution needs trusted publisher signing, a verified Windows upgrade, a rollback drill and a pilot on the intended device.

## First run

1. In Local workers → System checks, inspect CPU, memory, disk and worker readiness. Configure the chosen provider under Connections and the endpoint, model ID, data policy, instructions and tools for each role in Team & agents. Use a loopback Ollama service or an approved API provider. Never commit credentials.
2. Start with a synthetic task and confirm the result in Decisions. Inspect live events and the last 24 hours under Agent logs. Raw credentials, prompts and model traces do not belong in logs.
3. Under Operations, choose a company and open New managed goal. Describe the deliverable and the acceptance check. Select distinct manager, reviewer and specialist roles. Choose the maximum jobs per cycle, schedule and authorization lifetime. Model calls and searches may cost money.
4. Use the default founder gate for the first run. Open the final report before accepting. Optional automatic completion applies to internal drafts only. Stop goal revokes pending work. Emergency stop interrupts active processes. Check external receipts before retrying any operation.
5. For a coding job configure a trusted repository and fixed checks. Select Run agent → Write and test code. Opt in to automatic start for this job if needed. Review the tested candidate locally before a separately authorized draft PR. See [engineering guide](worker/engineering-guide.txt).

## Operations by phase

| Phase | Implemented path | Limit to verify before rollout |
| --- | --- | --- |
| 7 · Agent orchestration | Resource-based admission, business rotation, per-run claims, dependency scheduling, cancellation and recovery | Measure sustained performance with real workloads. |
| 8 · Research | Fixed public query plans, permitted origins, source checks, restart checkpoints and optional recurring collection | Verify search access and page coverage. Snippets alone cannot pass. |
| 9 · Coding | Concurrent independent repositories, scoped edits, baseline and affected tests, reviewer, candidate hashes, local diff and draft PR gate | Test Docker and real repository permissions in staging. |
| 10 · Computer use | Parallel isolated terminal and vision jobs, guarded browser and reviewed native routines | Native Windows control is limited to installed, approved routines. |
| 11 · Memory | Company and role boundaries, ranked retrieval, inclusion controls and expiry | Verify which data each provider may receive. |
| 12 · Growth | Daily ledger, week-over-week changes, conversion, priority suggestions and optional summary context | Metrics are supplied by CSV. Missing periods stay incomplete. |
| 13 · Accounts | Existing scoped email, GitHub, workflow and social adapters plus Slack, Telegram and WhatsApp decision alerts | Connect identities separately. External sends and releases require explicit action. |
| 14 · People and mobile | Local contacts, assigned tasks and optional certificate-authenticated private review with advisory notes | Provision the private route, certificate and restricted directories. No remote approval or terminal. |
| 15 · Portfolio | Company objectives, repeated planning, specialists, independent review, one repair, internal completion and stop conditions | Re-authorize at expiry. No standing authority to publish, spend outside selected providers or deploy. |

## How concurrent work is admitted

The Windows controller samples logical processors, recent CPU activity, available memory and disk space before each launch. It budgets each workload separately. Independent automatic jobs can overlap across companies and within one company. Duplicate claims, the same registered repository and the same local model endpoint wait. A manual operation requires an exclusive turn. The estimate can drop while the machine is under pressure. An already running process is not killed just because an estimate changes.

The estimate is an admission rule, not an OS quota. Larger machines permit more work. A 16 GB laptop has no guaranteed minimum. A 64 GB simulated profile is part of testing. The packaged desktop targets Windows x64. Linux is used for the test harness, with no supported Linux desktop installer yet.

## How goals run

A manager returns a JSON array. Each entry has role, task and after. An after value of 0 means independent. Positive values refer to earlier one-based items. An invalid plan stops the goal. The independent reviewer can return REVISE followed by an item number, HOLD with an explanation, or PASS on its own line followed by the report. A second repair, unresolved dependency, invalid scope or exhausted budget stops unattended work. Automatically closed work is labeled Internal review. It cannot grant another capability.

Cycles repeat 24 hours or seven days after completion. Missed periods coalesce. A grant lasts at most 30 days and permits 3–20 jobs per cycle including the manager and reviewer. A standing research step requires at least four jobs. Automatic work needs an awake, unlocked machine and running app. Daily request limits, company holds and per-job permissions continue to apply.

## Tests and contributing

Use a disposable Linux x64 workspace with Node 24, Git, Python, Bash, curl, jq and OpenSSL for the portable regression suite. Install the three lockfiles as described in BUILD.md. Run from the repository root.

~~~sh
(cd src && node build.mjs && node_modules/.bin/tsc --noEmit)
node buildtools/manifest.mjs --check
node --test --test-reporter=spec tests/*.mjs tests/local.cjs
node worker/self-check.mjs
~~~

The packaged tests need matching Electron Linux and Windows builds. Run bash check-ui.sh first, then FOUNDER_DESKTOP_CRASH_TEST=1 node --test tests/crash-test.mjs under an isolated non-root Linux test account. These tests terminate disposable app instances and use fake providers. The optional OpenHuman archive test has separate prerequisites. No production accounts are needed.

Read [AGENTS.md](AGENTS.md) and [PROJECT.json](PROJECT.json) first. Edit src/app and src/lib, then rebuild the generated bundles. Desktop process boundaries live in app, execution adapters in worker and offline verification under tests. Preserve the worker allowlist, database transactions, signature checks, permission expiry and the separation between draft evidence and external authority. See the third-party notices alongside the relevant packages.
