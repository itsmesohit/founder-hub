# Founder Hub Local 3.2.0

Founder Hub is a local Windows desktop workspace for running multiple businesses with AI specialists and human teammates. It keeps company records and a task queue in SQLite, runs authorized jobs on the machine and brings exceptions back to the founder.

**Development edition.** The public source uses examples and a reserved placeholder for the optional online import. Historical customer builds, personal portfolio data, live accounts, certificates, secrets and installers are excluded. No background service is installed by cloning this project.

## Release review on 2 January 2027

Read [the 3.2.0 feature and acceptance record](PHASES-7-15.md) for changes, setup, tests and outstanding work. The [earlier 35-item roadmap](PHASES-0-6.md) records the 3.1.2 baseline. This release keeps paused rollback copies, narrower grants, provider-specific search evidence, workflow receipt checks and a rollout review for each business. The publisher check now requires a signed candidate with recorded Windows upgrade and rollback passes.

If an assignment waits, open **Agent logs → Check readiness**. The app can distinguish CPU pressure, insufficient disk or memory, reservations, a shared resource in use and missing search credentials. Only the configured search plan determines which credentials are required. A keyless local SearXNG plan still needs a running service. Old pending jobs require a new authorization. Reconcile any unconfirmed operation first.

Keep Windows protections enabled. Signing, a physical Windows trial and live account checks are pending. A local snapshot contains sensitive data. Keep a verified encrypted backup on a second device.

## Start from source on Windows 11 x64

Use a disposable standard Windows account for initial testing. Keep a verified, encrypted backup before upgrading an existing workspace. Use Node.js 26.15.1 x64 on Windows (verify against node-windows-checks), npm, Git and a verified Electron 45.8.3 Windows distribution extracted to electron/win. Check its release zip against electron/SHASUMS256.txt. The optional native helper, Docker Desktop, WSL and remote review are separate components.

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
4. Use the default founder gate for the first run. Select up to three completed results to share evidence with this team. Open the final report before accepting. Optional automatic completion applies to internal drafts only. Stop goal revokes pending work. Emergency stop interrupts active processes. Check external receipts before retrying any operation.
5. For a coding job configure a trusted repository and fixed checks. Select Run agent → Write and test code. Opt in to automatic start for this job if needed. Review the tested candidate locally before a separately authorized draft PR. See [engineering guide](worker/engineering-guide.txt).

## 3.2.0 operating guide

**Mission.** Give one founder a daily view of several companies. Let independent agents research, propose, test and verify work within an explicit mandate. Surface the decisions that need a person. This development release needs a Windows pilot before use on production businesses.

| Phase | Working path | Remaining boundary |
| --- | --- | --- |
| 7. Orchestration | Operations → New managed goal. Select the manager, at least one specialist and a distinct reviewer. Enable handoffs to let a specialist request one additional assignment. A plan can join multiple prerequisites. A revision invalidates affected dependent drafts and requires a new verdict. | A failure diagnosis uses status and error categories. Check uncertain receipts before retrying. There is no unbounded recursive delegation. |
| 8. Research | Select approved services, public queries, minimum unique sites and HTTPS origins in a multi-search plan. Daily or weekly goals can repeat it. Open Check citations to inspect evidence coverage and conflicts. | Coverage, matching passages and term frequencies are indicators. They cannot establish factual truth, demand or keyword volume. Authenticated Agent Reach channels are outside this integration. |
| 9. Engineering | Local workers → Code review → Open studio. Load a text file in Monaco, try HTML and CSS, export a new file, test the change and request a separate review. | The inline preview has no scripts or networking. Run or reload JS opens a separate loopback preview for a confirmed HTML buffer. Preview local app uses an existing loopback port and permits same-origin GET and HEAD reads. Test only a disposable project with safe read routes. CI and incident diagnostics consume a supplied log. |
| 10. Computer | In Studio select Agent screen, choose the running isolated desktop, then Take over. Wait for “Under your control” before giving input. Resume explicitly. | A fresh guest capture checks for changed pixels before input. An action already in flight can finish. Closing Studio leaves a takeover held. Reopen Studio, reclaim control and resume explicitly. The guest expires. Native Windows automation requires a trusted installed routine. |
| 11. Memory | Operations → Knowledge and lessons shows outcomes, failures, skill suggestions, relationships and automatically rebuilt notes. | Search full history scans older eligible tasks too. SQLite stores sparse term vectors with a small synonym vocabulary. Neural embeddings are absent. Role-private entries stay separate. |
| 12. Intelligence | Import daily figures, examine two complete weeks, import service totals and paste comments into Feedback themes. | Google totals support one-time tokens or a 30-day read-only OAuth schedule. Feedback is a local keyword summary. Service totals stay separate from the accounting ledger. |
| 13. Communication | Review signed messages, authorize a support draft, then inspect the exact reply in Connections. Generate a seven-day content calendar. Schedule one reviewed post. | Live channels, prices, dedicated Gmail, provider permissions and account receipts need testing. The inbox is for configured contacts. Drafts do not send themselves. |
| 14. Team | Use local contacts or start the optional private team dashboard. Operators can assign work, pause new jobs, remove unclaimed standalone drafts and accept another human’s result. | Mobile access covers tasks and results. Background alerts require additional setup. External-action approvals and the terminal stay on the desktop. Enroll each device separately. |
| 15. Portfolio | Open the daily consolidated report under Operations. Enable business review, metrics, two specialists and at least five jobs. Set the cadence. | The archive retains up to 31 daily snapshots. Enable four weeks of local planning to create engineering and growth assignments. Code execution, PRs, campaigns and releases require their own authorization. |

### Try an internal cycle

Use a test business, select two specialists and a reviewer, set eight jobs, and keep automatic completion off initially. Enter “Compare the two synthetic onboarding flows, list missing evidence, then provide one engineering investigation and one growth experiment. Include a baseline, success rule and a stop condition.” Inspect the manager plan, intermediate results and final independent review. Tools and real accounts require separate setup. A model call may cost money.

New managed goals may include up to three selected results and a public search. Dependencies use after and an optional array called also. Delegation uses a first line like “DELEGATE Engineer | Check the proposed edge cases” followed by the specialist’s own result. Only a selected role is eligible. This path creates model assignments only. The budget includes search, planning, handoffs, review and rework.

### Search and monitoring

Use Connections to set FH_KEY_SEARCH for Brave, FH_KEY_SERPER or FH_KEY_TAVILY. For SearXNG, run your own trusted instance with JSON enabled on 127.0.0.1 port 8080. With no selection the plan uses Brave. Routing starts with selected local SearXNG, then prefers Serper for keyword intent, Tavily for research or Brave for general searches. Only chosen services may receive the approved query. An empty or short result may lead to a second provider. The model sees evidence only when authorized. Add the permitted origins under Connections as well as in the job.

For optional public Agent Reach search, use a dedicated standard OS account and fresh profile without personal browser sessions. Install and review the upstream command separately. Configure a private JSON file with binary (absolute executable path), sha256 (binary digest) and channel (one public read-only channel). Set a unique random FH_KEY_REACH of at least 32 characters in the bridge environment and the business vault. Run node buildtools/reach-bridge.mjs CONFIG_PATH. This fixed loopback adapter uses port 8866 and invokes the selected channel’s search command, returning only HTTPS links. It cannot operate logged-in accounts. Do not connect a personal browser or grant a login. Stop the process when finished.

For competitor monitoring, set a weekly search, approve a specific set of sites and ask the reviewer to compare the new observations with the prior cycle. Label unsupported claims and unavailable traffic estimates. Keep the operator’s retention permissions in mind.

### Engineering lab

The integrated terminal uses the reviewed offline desktop image already configured for this business. It launches a fresh container per command with the editor buffer at /tmp/buffer. It has no network or host mount. For the commands below use a disposable trusted repository and an empty output directory. Keep real secrets and customer data out of test pages and screenshots.

~~~sh
node buildtools/engineering-lab.mjs worktree REPOSITORY_PATH
node buildtools/engineering-lab.mjs diagnose REDACTED_LOG_PATH
node buildtools/engineering-lab.mjs dependencies REPOSITORY_PATH
node buildtools/engineering-lab.mjs record replay.json baseline.png
node buildtools/engineering-lab.mjs replay replay.json baseline.png
~~~

Worktree creates an independent branch at HEAD. Dependencies uses an existing lockfile, the offline cache and a trusted npm-cli.js path in npm_execpath. It creates a candidate lockfile in a fresh worktree. Review and test it before merging. List and remove reviewed temporary worktrees with Git after use. Record and replay use Playwright. Set FH_CHROMIUM to a verified Chromium executable or install the matching Playwright browser. Use a local, network-isolated test service on 127.0.0.1 with synthetic data. The harness limits page requests to same-origin reads, checks text and JS errors, reports title, description, canonical, H1 and alt coverage, and compares exact PNG bytes. Use consistent browser versions and fonts. A mismatch writes a new PNG and exits unsuccessfully.

~~~json
{"url":"http://127.0.0.1:4100/","steps":[{"action":"click","css":"button"},{"action":"expect","css":"h1","text":"Welcome"}]}
~~~

### Google totals and conversations

For a renewable schedule use [Google report setup](PHASES-7-15.md#google-reports). For a one-off import store read-only OAuth access tokens in FH_KEY_ANALYTICS, FH_KEY_CONSOLE or FH_KEY_ADSENSE for the selected business. Under Connections → Google reports supply a numeric GA4 property, a Search Console property URL or sc-domain property, or an AdSense pub-ID, plus dates. Check reporting currency, time zone and data delay. Tokens need replacement when they expire. A missing result stays unknown.

The optional conversation listener uses a separate loopback port per company. Configure signed HTTPS relay routes externally for /Slack, /Telegram or /WhatsApp only after verifying the account. Preserve raw request bodies and signature headers. Keep the relay isolated from all desktop APIs. Slack uses FH_KEY_SLACK_SIGN plus FH_KEY_SLACK and FH_SLACK_CHANNEL. Telegram uses FH_KEY_TELEGRAM_HOOK plus FH_KEY_TELEGRAM and FH_TELEGRAM_CHAT. WhatsApp uses FH_KEY_WHATSAPP_SIGN, FH_KEY_WHATSAPP_VERIFY, FH_KEY_WHATSAPP, FH_WHATSAPP_TO, FH_WHATSAPP_PHONE_ID and FH_WHATSAPP_VERSION. Use long distinct secrets, never a personal password. Stop listeners before changing accounts. The workspace retains up to 100 conversations. A reserved or uncertain reply requires provider reconciliation. No automatic retry. System lock stops listeners.

The content calendar creates local dated tasks. To schedule an approved post, use Call a connected app with the exact reviewed social adapter payload described in worker/integrations-guide.txt. Choose the social alias, for example socialX, the local date and time and the separate publication consent. The scheduling window is 1 minute to 23 hours ahead. The job expires 15 minutes after its target. The desktop must be awake and unpaused. The account and approved payload hash are checked again. No automatic approval from a message or agent response.

### Optional team PWA

The separate private review service below still supports read-only review with advisory notes. The team dashboard is a different, opt-in service. Keep the configuration and key files outside the repository and restrict their permissions. Use a private VPN, a valid TLS certificate covering the private IP and a dedicated CA with one client certificate per device. Under Connections → Private team dashboard choose a JSON file with host (private IPv4), port (1024–65535), cert, key, ca and devices. The last four are absolute file paths. Use 127.0.0.1 only for a local trial.

The devices JSON maps each uppercase colon-separated SHA-256 client certificate fingerprint to an object like the one below. Use the actual business IDs shown by the worker policy. A contributor must match an existing contact. Reviewers and operators can see task details and submitted evidence in assigned businesses, including sensitive content. Grant them access only after checking the data. An operator can accept submitted work from a different human. Agents’ internal jobs stay private.

~~~json
{"user":"Test collaborator","role":"contributor","email":"team@example.invalid","companies":["example-id"],"until":"2027-01-08T00:00:00Z"}
~~~

Use contributor, reviewer or operator. Visit the configured HTTPS address from the enrolled device and install from the browser if supported. The PWA works online only. Foreground alerts work while open. [Optional Web Push](PHASES-7-15.md#private-team-alerts) requires permission per enrolled device. Removing a fingerprint revokes future requests. Stop the dashboard from Connections. Expiry, a locked device or loss of the private route may interrupt access.

### Additional verification

Run node --test tests/connectors.mjs tests/autonomy.mjs tests/lab.mjs tests/discovery.mjs. With FH_CHROMIUM set, the lab suite exercises a real local browser and a deliberate screenshot mismatch. The Linux Electron studio harness is tests/studio.cjs. Use --packed after creating app.asar. Live account, signing, Windows, mobile and Docker checks remain separate.


## How concurrent work is admitted

The Windows controller samples logical processors, recent CPU activity, available memory and disk space before each launch. It budgets each workload separately. Independent automatic jobs can overlap across companies and within one company. Duplicate claims, the same registered repository and the same local model endpoint wait. A manual operation requires an exclusive turn. The estimate can drop while the machine is under pressure. An already running process is not killed just because an estimate changes.

The queue uses these estimates to decide when to start work. Operating system quotas still apply. Larger machines permit more work. A 16 GB laptop has no guaranteed minimum. A 64 GB simulated profile is part of testing. The packaged desktop targets Windows x64. Linux is used for the test harness, with no supported Linux desktop installer yet.

## How goals run

A manager returns a JSON array. Each entry has role, task and after. An after value of 0 means independent. Positive values refer to earlier one-based items. An invalid plan stops the goal. The independent reviewer can return REVISE followed by an item number, HOLD with an explanation, or PASS on its own line followed by the report. A second repair, unresolved dependency, invalid scope or exhausted budget stops unattended work. Automatically closed work is labeled Internal review. It cannot grant another capability.

Cycles repeat 24 hours or seven days after completion. Missed periods coalesce. A grant lasts at most 30 days and permits 3–20 jobs per cycle including the manager and reviewer. A standing research step requires at least four jobs. Automatic work needs an awake, unlocked machine and running app. Daily request limits, company holds and per-job permissions continue to apply.

## Mobile review and the human team

Use Operations → Human team to record an assignee and select their email when creating a local task. This does not create a login. Before removing a contact, reassign their open tasks. Phone access is a separate opt-in service. Never expose the desktop, SQLite folder or a worker session directly to the internet.

1. In System checks enable private review snapshots only after restricting the desktop user data directory. The review-snapshot.json file contains decision metadata including titles. Its parent is the local data directory. Keep all other files inaccessible to the portal account.
2. Use the separate buildtools/private-review.mjs process with a dedicated, low-privilege account on a private VPN interface. Provide a server certificate, private key, trusted client CA and a separate device certificate for each user. Trust only certificates you manage. Configure absolute file paths and review permissions before starting. The service listens on 8443.
3. Set the JSON config fields host, key, cert, ca, devices, snapshot and spentDir. The first is the private VPN IPv4 address. The next five refer to the TLS files, device policy and read-only snapshot. Use a separate private writable directory for spentDir. Run node buildtools/private-review.mjs CONFIG_PATH. Enroll each device in the devices file by uppercase, colon-delimited SHA-256 certificate fingerprint. Each value has user, role, companies and until fields. Use exact company IDs and an ISO expiry. Contributor sees counts and status. Reviewer and operator can use a one-time title challenge. Provision stepUpDigest with node buildtools/private-review.mjs challenge. Give the one-time code separately to its intended user. Keep the spent markers across restarts.
4. Advisory feedback is disabled by default. To allow it for a reviewer, set feedback to true on that device and set feedbackDir in the service config to the absolute path of the review-notes directory under the desktop local data directory. Create this dedicated directory first. Grant the portal permission to create and rename its own note files only there. The desktop consumes small incoming JSON notes at its next heartbeat while snapshots remain enabled. An accepted note is stored in task details. A stale or repeated note may leave a rejected file for local inspection. Protect this folder from other writers. Treat the displayed name and text as advisory.
5. Check with a synthetic task first. Use a challenge and open the decision on the phone, submit one note, and verify its appearance in Operations and task details. Check that permissions and the task status have not changed. A new note requires another challenge. Remove a revoked device from the file, disable snapshots to stop ingestion and stop the portal when no longer needed.

No part of the review service can run a local command, supply an agent instruction or approve an action. The tests use loopback connections and fixture certificates. Actual mobile enrollment, folder ACLs and VPN routing must be verified at installation.

## Verification scope

The desktop harness uses mock model endpoints and disposable profiles. During desktop release checks, two company goals produced eight scoped assignments and three distinct loopback model requests overlapped. Crash tests covered pre-response loss, recovery of saved text and a lost post-commit acknowledgment. This is offline execution evidence only. Signed Windows installation, sustained CPU and memory behavior on a physical laptop, private-network enrollment, real model throughput and live integration credentials remain operator acceptance items.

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

### Additional scoped controls

In Team & agents, assign a daily limit across all tasks for each role. Requests count when reserved for the model, even when the response is lost. Test agent confirms a model reply. Enter an optional estimated analysis cost in US cents to use price ranking in Operations. Only selected research roles with a check in the last seven days are eligible. Changing provider settings requires a new check. Limits remain authoritative.

For weekly comparisons use checked findings, a fixed specialist, Weekly, a duration of at least eight days and the monitoring confirmation. The next cycle waits seven days after acceptance. Disable checked research to stop all active checked mandates in this company. Past receipts stay visible.

The private review server now offers a web app manifest and a generic offline screen. Use a dedicated HTTPS origin with a trusted server certificate and an individually enrolled client certificate. End device session closes all current sessions for this certificate. Remove enrollment to prevent signing in again. The server does not accept decisions through the phone. Do not use an untrusted TLS bypass in deployment.

### Measuring a weekly experiment

In Operations open Business metrics. Import fourteen days using one currency and the displayed header. Add a refunds column for gross revenue. Record a hypothesis and the following week's dates before collecting data. This stores a plan without changing a website. After the window closes enter the two cohorts, their net amounts and a source reference. Final counts are recorded once. The comparison checks for a 0.5 percentage point increase in orders per visit and flags tracking issues, duplicate orders or lower net per visit. Statistical confidence and causal attribution still require human review.

The daily briefing archive records task exceptions and experiment results. The first briefing of each IST week includes open assignments, blockers and capacity. The portable archive now carries refund corrections, experiment baselines and same-day local request counters. A restored business stays paused. Check usage on the provider account and any separate installations before enabling a restored profile.

### Pilot evidence register

Run node buildtools/pilot-audit.mjs PATH_TO_JSON. See the sample and register functions in tests/pilot-audit.mjs for the format. The measured record requires original, consecutive day reports plus an evidence object. Include source samples, material coverage, high-risk approval references, business comparisons, trust exceptions, engineering checks, the independent reviewer and recovery drill references. Each provider row uses integer minor units. Use disjoint used, reserved, failed and unknown amounts. Repeat the same shared account ceiling, currency and final remaining amount across affected rows. Keep raw private records outside this repository. A clean calculation still needs independent verification.

### Tracing evidence to a decision

Under Operations → Knowledge and lessons, select an approved task and save a passage, confidence and expiry. Reusing the name creates a local revision. Reopening the source removes the fact from current results. Link a blocker to make a reviewed remedy available when searching for similar incidents. History remains visible to the owner.

The Chromium research path records title, heading count, meta robots, meta refresh and canonical and sitemap link hints without another fetch. Inspect the source before interpreting these signals. Search intent groups use query words and the requested country. Page checks cannot establish traffic or indexing. After two accepted monitoring cycles, a cited change without a duplicate or numeric conflict can inform one controlled experiment. This option expires within seven days and requires two complete weeks of internal metrics. Feedback groups use local keyword rules. Always inspect the original lines before prioritizing work.

### Studio and project pairs

Open up to twelve files per Studio window. Switch buffers, inspect Changes, replace the first exact match, undo or redo. Dots indicate edits against the opened text. Export separate copies before closing. Commands run in fresh offline guests only. A disconnected takeover stays held at a checkpoint. Reclaim it from a new Studio before resuming.

For identical shared contracts, configure both local repositories with baseSha and a reciprocal contract object. Set project to the other repository alias, file to the local allowlisted contract file and peerSha to the other pinned base. The coding role needs both project permissions. Both checked-in files and each proposed file must have identical content. A coordinated schema migration needs a separate review. This comparison does not establish runtime compatibility.

### Optional outbound measurement worker

The source tool buildtools/measurement-worker.mjs is separate from the installer. Its one operation compares two aggregate order rates. It has no command, prompt, credential forwarding, deployment or publishing endpoint. Private network access and explicit operator configuration are required. Keep keys, policies, results and job files outside the repository.

1. Provision a private TLS server certificate with its private IPv4 address in the SAN, a client CA and individual device certificates. Use distinct server and device credentials. Protect the service directory with operating system permissions. Do not expose this service on a public interface.
2. Both JSON configurations use host, port, key, cert and ca. The client uses the server CA and a client identity. The host uses the client CA and a server identity. The host also needs paths in devices, jobs and database. The database must be dedicated to measurement receipts.
3. In devices map each uppercase colon-separated certificate fingerprint to its companies array, ISO expiry in until, and boolean drain. Set drain to false only for approved devices. In jobs supply a JSON array with permanent unique id, business, operation set to compareRates, and counts in the order control orders, control visits, variant orders, variant visits. Use opaque business IDs and aggregate counts only.
4. Run `node buildtools/measurement-worker.mjs serve HOST_JSON` on the controller. Each invocation of `node buildtools/measurement-worker.mjs once CLIENT_JSON` on an enrolled worker offers capacity and requests at most one check. The host verifies the result again before recording a receipt. Inspect capacity with `node buildtools/measurement-worker.mjs status HOST_JSON`.
5. A heartbeat expires after 30 seconds. Drain blocks new claims while allowing scoped checks to finish. Remove the fingerprint for revocation. Unresolved claims remain held across restarts. After investigating an expired claim use `node buildtools/measurement-worker.mjs abandon HOST_JSON JOB_ID` locally to close it without a success receipt. Never recycle that ID.

The loopback test uses disposable credentials and a synthetic company. Separate computers, sustained load, certificate distribution and rotation require a device pilot.

### Compare growth proposals

In Operations, open Business metrics for the selected company. Supply fourteen consecutive daily observations and open Compare two proposals. Estimate the conversion gain in basis points, confidence as a percentage and hours of work for each idea. Record the uncertainties and evidence. Rank options multiplies the gain by the confidence fraction and divides by hours. A tie favors the shorter test.

Review the ranking before saving. Founder Hub checks the counts against the current baseline and requires a result for the previous experiment before saving a ranked follow-up. The manual planning form remains available. Neither form launches a live experiment. Inspect the saved assumptions and the link to the prior measurement under Comparison and rationale.

### Morning briefings and research review

With automatic work enabled, the first turn from 08:30 IST saves the daily snapshot. Starting later that day saves one catch-up report. The live dashboard can change after that snapshot.

A checked finding pairs a quotation with a fixed review topic. Inspect the passage, date and proposal before accepting. A citation receipt does not certify a hypothesis. For a rejected interpretation, Retry analysis and review uses the retained sources and two new model calls. It needs a valid mandate and two available jobs. If an earlier draft has free-form interpretations, use the new review path before acceptance.

### Combining local readings and drafts

Choose Operations → New managed goal → Evidence-based local plan. Supply the metric and target, scope, exclusions and acceptance check. Choose completed records, fourteen days of business metrics, or both. Use the once-only schedule and founder review. The budget includes the manager, each local read, each draft and the reviewer. A correction or date change invalidates a metrics mandate.

The manager can use the selected evidence slots, baseline and trend once each as independent roots. Drafts reference earlier items. A separate reviewer must return an extract from every item. Local reads do not use model quota. No alias enables a browser, command, code push, publication or charge beyond the selected model jobs. A receipt proves matching extracts and requires founder review of their meaning.

Knowledge search recognizes a small local English, Hindi and transliterated vocabulary. This is a lexical index. In a checked public research goal, open Compare sources for dated verbatim excerpts. The optional game discovery outline is a planning template. It does not establish market demand or execute experiments.

### From an accepted result to a local change

For a one-time cited brief or local evidence plan, configure an author with code access and a different reviewer with review access before the goal. Register the same roles and repository in the device policy. After founder acceptance, use Prepare local change from accepted work. Specify the project alias, exact change, checks and turn limit. The recommendation is context for the selected roles. Separate authorization queues one local job. The action stops at a candidate for inspection. Draft publication retains its own approval path.

In Studio → Agent screen the frame age is shown with the agent and control state. The guest must be held and the window focused for input. A single frame permits one input and expires after five seconds. Stop selected guest interrupts only that active worker and requests guest cleanup. Check the local task and reconcile any work already attempted. Emergency stop remains available for the entire device.

### Reviewing on a phone

Enabling the local snapshot asks separately about weekly totals. Decline for the original decision view. Enabling totals writes the financial and activity summary for all businesses to the protected local file. Only a reviewer or operator with the device flag `portfolio: true`, an enrolled certificate, company scope and a successful one-time check sees those numbers. Contributors cannot access them. Notes remain advisory. For a shared or lost device, end the session and remove the enrollment.

### Reconciling receipts

Use Operations → Business metrics first, then Reconcile receipts. Supply a complete set of transactions for each included day. The first column is the local business date. Use unique opaque references and keep the underlying supporting documents private.

~~~csv
day,currency,type,reference,order,amount
2026-01-03,INR,sale,s1,o1,100.00
2026-01-03,INR,refund,r1,o1,10.00
2026-01-03,INR,bill,b1,,12.00
2026-01-03,INR,provider,p1,,3.00
~~~

This example matches gross revenue 100, refunds 10, expenses 15 and one order. A six-column metrics row uses revenue 90 after refunds. Net is 75 in both cases. Each sale counts as one order. Refunds require a recorded sale and cannot cumulatively exceed it. Use oneoff for one-time costs, allocation for a share of a common bill and closed with zero for a day without transactions. Shared costs are manually allocated. The register permits 5,000 current and 5,000 superseded entries per business. It cannot authenticate a statement or recover a missing receipt.

To correct a day, replace its metrics if needed and resubmit the complete receipt set with replacement checked. Review retained revisions in Inspect receipts. A conflict in the baseline period suspends new experiment plans. Each measured trial needs a distinct reference. Unmatched days are excluded from receipt totals.

### Reading the morning assessment

Saved daily briefings compare two consecutive seven-day periods through yesterday. The current dashboard includes today. All fourteen dates must have matching figures and receipts for an income incident. A decline opens a review, with urgent priority for negative net. Further declines retain the incident, a gap keeps it open and a reconciled non-decline records recovery. The comparison cannot establish causality or account for seasonality. Assessments assign follow-up without sending messages or launching changes.

For the pilot audit, record one aggregate per business, provider and account. Tag each sample with an IST calendar date or a timestamp including its timezone. The audit checks the declared window and references. A human still has to authenticate the supporting records.

### Local JavaScript preview

The inline Studio pane still renders without scripts. For a trusted standalone HTML file with inline JavaScript, select Run or reload JS and confirm that buffer. Each Studio gets a temporary loopback port, an in-memory browser session and a separate preview window without a workspace bridge. After an edit, confirm again. Stop JS closes this preview. Closing Studio or reaching the five-minute limit ends the session. Use non-sensitive code you trust. Remote bundles, a backend, package scripts and filesystem imports are outside this preview.

### Reviewing a minimal dependency patch

For a clean standalone npm project, obtain an independently reviewed v3 candidate lockfile. Run `node buildtools/engineering-lab.mjs patch PROJECT CANDIDATE-LOCK.json` and keep the resulting JSON as a receipt outside the project. The command creates a review worktree for one direct, unscoped registry leaf with a caret or tilde range. It checks the version, location, license label, integrity field and unchanged surrounding metadata. It neither downloads the package nor authenticates its contents. Verify the tarball, license and application tests separately.

To undo that exact unstaged candidate, run `node buildtools/engineering-lab.mjs undo-patch REVIEW-WORKTREE RECEIPT.json`. The branch, location, base commit and candidate bytes must match. Changed, staged or committed work needs manual review.

### Support drafts

Under Knowledge and lessons → Company facts, save an approved public passage with the exact question as its name, High confidence, an expiry and the FAQ box selected. Customer support retrieves that passage only while its completed source is current. A question with several possible answers, a protected topic or a missing match goes to human review. A founder can assign the case by opaque reference. Keep customer information in the original system. Topic rules cover common English and Hindi examples and require human judgment. No reply is sent.
