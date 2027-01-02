# Founder Hub Local 3.1.2 · Windows readiness and next improvements

This is the historical 3.1.2 baseline. Read [the 3.2.0 record](PHASES-7-15.md) for the latest work.

**2 January 2027 · Development build · Keep production on hold.**

[GitHub main at review](https://github.com/itsmesohit/founder-hub/tree/7c8af5ee0b8c3da5846b7b625852c19761027409) contains 3.1.0. [The roadmap branch](https://github.com/itsmesohit/founder-hub/tree/roadmap/desktop-3.1.1) retains its original name and now includes 3.1.2. The seven phase checkpoints are linked below. These source updates do not install anything on the laptop. There was no deployment, paid model test or live message.

## What changed in 3.1.2

- [Publisher checks](https://github.com/itsmesohit/founder-hub/commit/dc3862f566a12ca853a38254361b11fc6a543e67) refuse a development manifest and require recorded Windows upgrade and rollback passes before proceeding to Windows signature verification.
- [Queue diagnostics](https://github.com/itsmesohit/founder-hub/commit/5aa0f724d38bef34006e0d13311277e601424bde) show separate reasons for CPU load, thread limits, RAM, disk, missing measurements and locked resources. Check readiness under Agent logs. A waiting task keeps its existing authorization deadline.
- Missing Brave, Serper, Tavily and Agent Reach credentials have different guidance. A local SearXNG plan needs its service running. A saved key alone cannot verify a connection.
- Recovery checks now cover 3.1.0 and 3.1.1 independently. Earlier desktop installations need their own backup and migration trial. A local upgrade pauses the queue and retires waiting grants.

## What should improve next

1. **Make each release recoverable on the actual PC.** Review and merge the source changes, run CI on main and pull requests, add a Windows runner, then sign the application and installer. Test the actual installed version and its data before any in-place upgrade. A public source snapshot cannot show which version or credentials are installed.
2. **Make the first Sample Studio workflow reliable.** Start with one test company. Use a multi-query plan with ten permitted sites. Read the actual pages, record a passage for each claim and flag missing data. After a forced interruption, resume only the three missing sites. Measure supported claims and billed requests. Five snippets must stay partial. Add an easy way to turn a task brief into a proposed query list that the owner can inspect and edit.
3. **Make parallel work predictable.** Keep resource-based admission. The queue now explains why a job waits. Next, measure peak use and show the shortfall in GiB or threads when the estimate is reliable. Record peak memory by job type during a Lenovo pilot. Avoid counting a running job's memory twice when calibrating against measured usage. Honor shared repo, model and account locks.
4. **Prove a real engineering cycle.** Connect a clean test clone of Sample Studio, reproduce one bug, run fixed checks and Edge, inspect the changed files, then require a separate reviewer on the same hash. Rehearse an interrupted PR and failed staging rollout with disposable resources before production use.
5. **Make portfolio management measurable.** Run a seven-day Windows pilot, compare daily goals with evidenced outcomes and account receipts, and record downtime. Connect one account at a time, starting with read-only analytics. Keep messages, public posts and deployments under explicit owner review until verified.

## What the laptop can handle

The table uses the actual Pool.snapshot function in app/capacity.cjs with a simulated 16 GiB machine, 28 logical processors, 25% load, 100 GiB free disk, no active jobs and no shared-resource conflicts. Read one column at a time. These estimates do not add together. Free memory in the old screenshots is illustrative only.

| Free RAM (GiB) | API drafts | Browser or research | Code or isolated computer |
|---:|---:|---:|---:|
| 3.6 | 4 | 0 | 0 |
| 4.3 | 4 | 2 | 1 |
| 4.6 | 5 | 2 | 1 |
| 6.7 | 8 | 3 | 2 |
| 9.6 | 12 | 5 | 3 |
| 12.6 | 16 | 6 | 4 |

Keep Windows responsive during the trial. A heavy job requires at least 4 GiB free RAM, adequate CPU headroom and 20 GiB free disk. Three simultaneous independent jobs in a test never guarantee three real builds. The current desktop package targets Windows x64. A full Linux worker fleet would require separate work.

## GitHub capability assessment for phases 7 through 15

| Phase | Capability visible in the source | Remaining work for the founder's goal |
|---|---|---|
| 7 · Orchestration | Managed goals, bounded handoffs, dependency and reviewer checks, fair scheduling and limits | Grade multi-step planning and repair on real outcomes. Track persistent failures and resource use across days. |
| 8 · Research | Search routing, evidence and resume, recurring goals, SEO signals and market comparisons | Verify source quality and contradictions, real volumes and traffic. Agent Reach handles limited public search. |
| 9 · Engineering | Monaco, offline guest commands, worktrees, a scoped HTML preview, candidate checks and PR handling | Full-stack dev server with app and API, project-specific E2E tests, real CI logs, dependency upgrades and incident feeds. |
| 10 · Computer | Isolated guest, image and takeover paths, browser permissions, two native routines | Signed Windows routines and physical trials. Additional applications need specific adapters and stop behavior. |
| 11 · Memory | Role-private context, evidence, relationships and a local index over up to 180 eligible tasks per company | Long-range retrieval with evaluated embeddings and strict access, expiry and deletion. Recheck accuracy beyond the current index. |
| 12 · Growth | Metrics imports, P&L, refund matching, experiments and feedback grouping | Reliable scheduled imports with renewable account access, reconciliation and dependable traffic data. |
| 13 · Communications | Scoped conversations, reminders, mailbox and publication adapters, support and calendar drafts | Dedicated test accounts and receipt verification. Background push while the mobile interface is closed remains missing. |
| 14 · People and mobile | Private review, team web app, roles, comments, assignments, revocation and a limited measurement worker | Real phone enrollment, offline behavior, wider dashboard coverage and general remote worker management. |
| 15 · Portfolio | Briefings, trends, alerts and proposals for engineering and marketing work | Independently verified results over time, persistent report delivery, escalation and safe recovery through outages. External actions remain separately authorized. |

**Integration depth.** ECC supplies 12 selectable skill guides for selective use. OpenHuman requires a configured, pinned Core and scoped grants. Agent Reach exposes bounded public search. Blood Browser needs an approved runtime image and can fall back to Chromium. SpannerCG requires a separately provisioned graph and repository consent. JellyKit opens externally with confirmation. The local toolbox contains its own utilities. None of these observations establishes a working external account.

## Validation record

| Exercise | Result |
|---|---|
| Build and runtime | Node 24.24.0 on Linux x64. Three reviewed lockfiles matched. Dashboard build, TypeScript and worker self-check passed. |
| Regression suite | 241 passed, 0 failed, 0 skipped. Local Chromium 149 ran the two-context consent and retry fixture, mobile and offline views, page correction and screenshot regression. A Linux-only test launcher selected Chromium for the browser tests. Edge on Windows remains untested. |
| Desktop integration | Packaged app.asar under Linux Electron 45.8.3 with release launch restrictions. UI, queue diagnostics, managed plan, review, rollout, previews, takeover simulation and Monaco checks passed. A deliberately unavailable guest tested safe refusal. |
| Independent crash test | Two goals, eight synthetic jobs and two reviewed reports. Three concurrent loopback workers. Three forced exits at different points preserved one attempt per scenario without replay. |
| Real source-to-source recovery | Built separate copies of 3.1.0 and 3.1.1. Upgraded each synthetic profile to 3.1.2 and reopened its isolated paused snapshot using the corresponding older reader. Bytes and quotas survived. Pending permission was removed. This did not exercise NSIS on Windows. |
| Native helper | Separate x64 .NET publish and 20 bundle, trust and denial checks. No Windows GUI action was attempted. |
| Packaging | Windows x64 package built. All 15,393 extracted files matched staged inputs. Worker self-check passed using Linux Node. |
| Limitations | Real Windows, Edge-specific browser labs, Docker guest, actual accounts, provider billing, Windows installer execution, signing and a continuous seven-day pilot remain outstanding. |

## How to read the phase ledger

Each row names the verification scope and the next acceptance step. **Local** means a behavior ran against real local code or data. **Fixture** means a model, service, device or clock was simulated. **Mixed** combines both. All 35 roadmap items have an evidence entry. No row represents automatic production sign-off. Test filenames are relative to tests unless otherwise shown.

### 0 · Stabilize the laptop

GitHub checkpoint [`9444e80`](https://github.com/itsmesohit/founder-hub/commit/9444e800b89ac5b9e8b4b00004e7f6923c8176b0). Pause queued work across upgrades, remove executable state from rollback snapshots and expand CI triggers.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| F01 · Inventory and restore a safe copy | Local | Encrypted export, wrong password, damaged files and restoring paused copies with matching bytes. recovery.mjs | On the Lenovo, inventory disk, RAM, workers and repo aliases. Verify an encrypted copy on a second drive. |
| F02 · Separate the operator and worker | Mixed | Separate child permissions, role and company boundaries, persistent pause, interruption and receipt checks. safety.mjs, local.cjs, crash-test.mjs | Confirm Windows process cleanup, vault access control, locked session and Docker cleanup. Verify with a dedicated standard account. |
| F03 · Show what is actually connected | Mixed | Offline readiness and scoped probe evidence expire on configuration or credential change. Each plan checks the selected provider credentials. Local SearXNG can run without a search key. evidence.mjs, desktop.mjs | Confirm provider, account identity, cost and expiry with one approved test per required connection. |
| F04 · Establish release and recovery checks | Mixed | Lockfile pins, development receipt, installer extraction and SQLite recovery checks from two versions and a publisher check that refuses incomplete trials. provenance.mjs, recovery.mjs | Trusted signatures, installer upgrade, uninstall and rollback on Windows remain mandatory. Verify the workflow on a reviewed pull request. |

### 1 · Make research dependable

GitHub checkpoint [`d59d6cf`](https://github.com/itsmesohit/founder-hub/commit/d59d6cf0e8abf3f4ab82e4ed79220899b66845c7). Prioritize distinct approved sites before unrelated snippets, keep canonical URLs unique and record provider-specific evidence.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| R01 · Fix empty blocker questions | Local | ASCII and full-width blocker markers with empty and populated messages keep a usable question and evidence. research.mjs | Replay a real malformed reply after redaction and confirm the correct decision type. |
| R02 · Plan several public searches | Fixture | Bound public queries, authorized engines, canonical deduplication and priority for approved distinct sites. discovery.mjs, research.mjs | Review the exact public queries and site list before a live run. Confirm caps using provider records. |
| R03 · Track the evidence behind each claim | Fixture | Page and snippet distinction, read failures, address checks, source gaps and disagreement. research.mjs, typed.mjs | Check original passages, dates and redirects in Edge. A matching quote alone cannot establish truth. |
| R04 · Save partial results and resume | Mixed | Real SQLite restart with seven supported sites. A fresh authorization adds the remaining three using synthetic sources. research.mjs | Confirm external billing and citation stability on a permitted run. |
| R05 · Benchmark search choices against Brave | Fixture | Fixed 20-question comparison, permissions and routing tests. search-benchmark.mjs, discovery.mjs | Run the same public questions across real engines, compare cost, freshness, latency and accuracy. No winner established. |
| R06 · Pass the Sample Studio research trial | Fixture | Ten-site comparison and partial evidence handling. Facts, suggestions, games and launch planning use separate fields. typed.mjs, research.mjs | Produce a live ten-site Sample Studio report with verified URLs and unknown traffic where needed. No live competitor findings here. |

### 2 · Delegate within limits

GitHub checkpoint [`8a69ed7`](https://github.com/itsmesohit/founder-hub/commit/8a69ed740f8592d1eea34a0ff94130cebea350bf). Bind automatic start, reviewer, instructions and skills to the approved scope. Preserving an authorization never extends its deadline.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| A01 · Separate permissions from model output | Local | Grant binds actor, task, device, resources, mode, reviewer and skill scope. Mutations and expired permits stop work. grants.mjs, safety.mjs | Recheck revocation on real adapters before enabling them. Treat every page and file as data. |
| A02 · Give each role private, traceable memory | Local | Cross-role isolation, revision history, search expiry and removal of stale entries. memory.mjs | Check that the chosen model data policy matches each role and restore a synthetic role on Windows. |
| A03 · Delegate one outcome into owned steps | Mixed | Dependency checks, capped handoffs and separate review. Two goals produced eight scoped jobs and two reports. autonomy.mjs, crash-test.mjs | Grade real plans for correct ownership and evidence. Ambiguous outcomes stay with the founder. |
| A04 · Route model requests by ability and cost | Fixture | Protocol checks, synthetic model benchmark, budgets, rate limiting and failure accounting. apiclaw.mjs, operations.mjs, grants.mjs | Verify a chosen endpoint and model ID, supported files, price and quota reset with the provider. The local counter covers only app attempts. |
| A05 · Auto-start authorized work and recover | Mixed | Nine synthetic companies, 45 jobs, four database restarts. Three simultaneous loopback jobs and three forced exits. CPU, memory, storage and shared resource waits have distinct reasons. autonomy.mjs, crash-test.mjs | Load-test real builds and browsers on the Lenovo. A sleeping or powered-off PC does no work. |
| A06 · Validate models, files and new skills | Mixed | File type rejection, mixed file request, disabled imported skill, changed skill consent and connector schema checks. grants.mjs, local.cjs, integrations.mjs | Review licensing, origin and contents of every new skill. Verify each selected provider can read the actual attachment type. |

### 3 · Deliver tested changes

GitHub checkpoint [`d7f733f`](https://github.com/itsmesohit/founder-hub/commit/d7f733f8e5ecd402fa1e2b3ed9a704e46108876c). Recheck PR authority. Record workflow intent before dispatch and require a matching run. An uncertain result needs reconciliation.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| C01 · Register one repository and trusted checks | Local | Detached Git fixture with allowed paths and fixed checks preserves unrelated work. engineering.mjs | Register a clean test clone and reviewed dependencies for the actual project. |
| C02 · Fix and retest in isolation | Mixed | Sample round regression fails then passes after a change. Fixed checks, conflict detection and a separate real Chromium screenshot regression. engineering.mjs, lab.mjs | Run the real repository build, database and two-device Edge checks in a disposable environment. |
| C03 · Give the founder an independent local review | Mixed | Diff and reviewed hash checks, stale change rejection, local candidate and Monaco exercise. engineering.mjs, checked-ui.cjs, studio.cjs | Review the actual project in restricted mode. Confirm an edit forces fresh tests and review before a PR. |
| C04 · Gate the draft pull request | Fixture | Dropped push and draft-PR responses reconciled by branch and SHA. Changed policy and stale base block progress. engineering.mjs | Use a dedicated test repository and restricted credential for a separately approved draft PR. The product PR flow used a simulated remote. |
| C05 · Prove staging health and rollback | Fixture | Mock workflow dispatch, missing or changed receipt rejection, disposable ECS rollback simulation. device.mjs, rollout.mjs | Prove protected environment, OIDC, digest, service version, health and rollback on disposable staging. No production release. |

### 4 · Operate the Windows PC

GitHub checkpoint [`c89eefe`](https://github.com/itsmesohit/founder-hub/commit/c89eefe7954ca3ad824dfa855c2bd8067055ab56). Stop on sensitive navigation, changed permission or unexpected window geometry. Keep native actions narrow.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| D01 · Offer terminal work in the right environment | Mixed | Guest terminal isolation and denial paths, host routine pins, timeout and unreviewed helper refusal. lab.mjs, boundaries.mjs, Windows helper checks | Run the reviewed Docker image and signed host helper on a separate test account. Arbitrary host shell access stays disabled. |
| D02 · Give each business its own browser | Fixture | Separate synthetic browser sessions reject unauthorized redirects, encoded login paths, writes and revoked sessions. boundaries.mjs | Check two test identities in Edge and verify no secret, cross-profile cookie, download or screenshot escapes. |
| D03 · Control approved native windows | Mixed | Built the x64 .NET helper. Verified bundle and trust checks for inventory and the disposable editor. buildtools/windows/Tests | Code-sign and verify on Windows. Exercise focus, wrong app, lock, elevated prompt, DPI change and stop. General Windows app control is absent. |
| D04 · Prove that actions are observable and reversible | Fixture | Synthetic frame age, handover, denied input, scope, disconnect and recovery. lab.mjs, checked-ui.cjs | Run physical mouse and keyboard takeover, multiple monitors, low memory, file conflict and child cleanup. Any wrong-window input fails the pilot. |

### 5 · Connect real accounts

GitHub checkpoint [`3ca9edd`](https://github.com/itsmesohit/founder-hub/commit/3ca9eddf1b172defbe2d9352d298a607c8673022). Check account, payload and expiry immediately before a write. Reject malformed receipts, undeclared scopes and non-finite inputs.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| I01 · Unify decisions and founder alerts | Fixture | Dashboard decisions, signed inbound reply checks, enrolled destination and notification limits. channels.mjs, autonomy.mjs | Test one authorized reminder and duplicate or stale reply per channel with a dedicated test identity. Retain the dashboard fallback. |
| I02 · Handle mail with a draft-first workflow | Fixture | Dedicated mailbox rules, scoped Gmail operations and response validation. device.mjs, channels.mjs | Verify exact recipient, body, attachments, timeout and received ID in a test inbox before any real mail. |
| I03 · Prepare one editorial calendar | Mixed | Four offline captions and a seven-day local draft calendar. Scheduled test did not publish. channels.mjs, autonomy.mjs, ui-test.cjs | Review channel identity, scheduling zone, rights, accessibility and media format for each account. |
| I04 · Connect official social publishing APIs | Fixture | Account, payload, expiry, ambiguous response and de-duplication checks for YouTube, Instagram, LinkedIn and X. channels.mjs | Verify current provider permissions, pricing, quotas, final ID and visibility by channel. No real posting or uploads. |
| I05 · Make future integrations reviewable | Mixed | Typed connector and MCP checks reject unknown scope, changed binaries, wrong destinations and invalid numbers. integrations.mjs, connectors.mjs, device.mjs | Review each external manifest and establish its actual access, limits, revocation and rollback behavior. |

### 6 · Run the portfolio

GitHub checkpoint [`c75a75d`](https://github.com/itsmesohit/founder-hub/commit/c75a75d4ed9cf8b5efe183c5848b4786e89e90d8). Link four distinct recent results to each rollout review. Scope changes and stale evidence invalidate readiness. The founder can withdraw the review.

| Roadmap item | Scope | Evidence | Remaining acceptance check |
|---|---|---|---|
| O01 · Keep the task list honest | Local | Open work, overdue tasks, quiet workers, top decisions and weekly review logic. operations.mjs, checked-ui.cjs | Inspect daily exceptions against real owner and due-date expectations. |
| O02 · Run through sleep, restart and quota limits | Fixture | Simulated IST week, missed schedules, network outage, restarts and suppression of duplicate catch-up. autonomy.mjs, operations.mjs, pilot-audit.mjs | Complete seven real days on Windows. Check sign-in, sleep, network loss, expired token and recovery. There is no independent always-on Windows service. |
| O03 · Restore data and expire transient logs | Mixed | Paused restore, retained usage, limited event history, missed backup handling and recovery tests. recovery.mjs, operations.mjs, local.cjs | Verify second-drive backup, actual 24-hour cleanup, monthly restoration and key rotation. Keep a separate copy of repos and policies. |
| O04 · Review privately from mobile and add people | Mixed | Loopback mutual TLS, device revocation, signed notes and team roles. portal.mjs, autonomy.mjs | Enroll and revoke a real test phone over a private network. Test company access and offline behavior. External approvals and background push remain outside this build. |
| O05 · Roll out one company at a time | Mixed | Four distinct recent tasks and manual fallback recorded per business. Changed proof, stale scope and urgent blockers flag a hold. recovery.mjs, checked-ui.cjs | The owner must inspect the evidence and pause expansion. The review is advisory and cannot grant permissions or prove a pilot ran. |

## First acceptance run on Windows 11 x64

**Keep Windows protections enabled.** The development installer and the optional helper are unsigned. If Windows blocks either, stop. A matching SHA-256 only identifies bytes. Obtain a trusted, signed and timestamped build before using a real business profile. The helper is separate and unnecessary for research and local code review.

1. **Protect the current profile.** Record the installed version, stop polling, reconcile uncertain jobs and quit from the tray after backup. In Local workers → Home use Save backup. Save a new encrypted .fhsafe file to another protected drive. Store the passphrase separately and use Verify. Back up repository data and local policies separately. Keep the prior installer.
2. **Start with a disposable standard Windows account.** Check the installer and manifest against the release record. Test a clean install and an upgrade separately once publisher checks pass. Run Local workers → System checks, then Workers → Check worker. Confirm worker IPC, Edge, Git, disk, available memory and vault status. A saved key alone says nothing about provider access. No model probe is needed for these offline checks.
3. **Use a synthetic company first.** Fresh data uses neutral examples. Use Sample Studio for the first pilot, then Example Shop and Demo Press, one at a time. Activate only the first pilot. Preserve all existing names and records when upgrading. Keep the unassigned slot empty until it has a measurable goal.
4. **Test a small task.** Put this in a text file and attach it to a task for Product & Growth. “Alpha has a daily puzzle [1] and a help page [3]. Beta appears in a search snippet [2]. No visits were measured.” Ask for a three-column table of site, supported claim and source. Expect Alpha with [1] and [3], Beta marked unverified, and traffic unknown. Use an approved local model or a separately authorized provider. Review the exact files and model before Create & run. Observe Agent logs → Live, then Decisions. If waiting, choose Check readiness once. Do not create a duplicate.
5. **Test the workflow boundary.** For browser research use a separately authorized multi-query plan with approved public origins. For code use a disposable repo, known failing check, isolated candidate, retest and independent reviewer. No push, send or deploy is needed to verify the local workflow. An old example showing only image_digest is incomplete. Staging also requires environment set to staging, a reviewed commit SHA on main and a matching reviewedDigest. An absent or unverified run ID requires reconciliation.
6. **Test recovery.** On disposable records only, simulate a restart, offline network, exhausted quota and interrupted job. Restore the encrypted copy into a separate profile. Verify counts and attachment bytes, paused companies, used allowances, no runnable grants and no replay. An upgrade retires waiting grants. Inspect receipts before issuing new ones. The local rollback snapshot retains sensitive business data and is not an encrypted portable backup. Never downgrade the only live profile in place.
7. **Run seven actual days.** Record release, Windows session state, uptime, free RAM, disk, active jobs, waits, approved calls, delivered results, duplicate count, missing tasks, incidents and manual recovery time daily. Stop expansion for any unexplained duplicate, lost task, wrong account, leaked data or wrong-window action. Revoke one enrolled test device and verify access fails.
8. **Roll out by company.** Under Operations → Rollout review, select four different recently completed tasks with separate evidence for the fixture, local deliverable, failure drill and paused restore. Record the owner fallback and daily allowance. Recheck every month or after a goal, proof or limit changes. Add the second business only after the first passes. Expand further only when both are independently verified.

## Reproduce the checks

Read README.md and BUILD.md in the source folder. The source ZIP has one folder for the project, a local Git bundle with checkpoint-0 through checkpoint-6 and candidate-3.1.2, a patch series, a QA summary and a Linux test launcher. Local commit IDs differ from the GitHub IDs because the local bundle starts at the imported snapshot. The bundle begins at a local import of GitHub commit 7c8af5e. It does not reproduce upstream Git history. Use the patch series on a disposable branch based on that exact commit if transferring changes. Review CI before any push.

On a disposable Linux test machine, install the three lockfiles with scripts disabled. Use Linux worker dependencies for tests. Build a separate checkout of 3.1.1 at 07eb3b82 and repeat the reader check with 3.1.0 at 7c8af5e. FOUNDER_PREVIOUS_APP must point to its built app directory. The test executes code from that path, so use only the trusted baseline. For the full desktop tests prepare the two verified Electron distributions and Windows runtime as described in BUILD.md. Test-only headless flags must stay out of production. The Linux fixture launcher is in the source ZIP outside the project. For a GitHub-only checkout with the normal Chrome channel, omit --import and use BUILD.md. The launcher preserves the requested sandbox setting and never ships in the application.

~~~sh
node buildtools/manifest.mjs --check
npm --prefix src run build
npm --prefix src run typecheck
node worker/self-check.mjs
FOUNDER_PREVIOUS_APP=/absolute/path/to/3.1.0/app node --test --test-name-pattern="Prior release" tests/recovery.mjs
FOUNDER_BROWSER_LAB=1 FOUNDER_PREVIOUS_APP=/absolute/path/to/3.1.1/app FH_CHROMIUM=/absolute/path/to/chromium node --import=../linux-fixture-browser.cjs --test --test-concurrency=3 --test-reporter=spec tests/*.mjs tests/local.cjs
bash check-ui.sh
FOUNDER_DESKTOP_CRASH_TEST=1 node --test tests/crash-test.mjs
~~~

For the installer, stage the Windows x64 worker dependencies separately from the Linux test tree. Confirm the Node runtime pin, NSIS reference build, development receipt and verify.py extraction before distribution. This run used NSIS 3.11 and 7-Zip 25.01. UNWindows x64 package built. All 15,393 extracted files matched staged inputs. Worker self-check passed using Linux Node.

## Candidate identity

These SHA-256 values refer to this unsigned candidate and change after signing. Obtain publisher verification separately.

- Founder-Hub-Local-Setup.exe
  `f2d14766b3fa5e41a207dce166d37e1edae222cbe5250d8f723480db787fe1ef`
- manifest.json
  `31782305a02c0b7774d6ecfb1b15d024eb4abcf3d99e3adca9962b0470762682`
- app.asar
  `17472c83af3f893113ee3ebc9058d2d802ba77a320183cd47317a5213ca9c7f5`
- FounderOperator.exe
  `6feae63a15eab9f78d8477eef42e3a1297eb43944d3b3641074e2a6dc1719155`
