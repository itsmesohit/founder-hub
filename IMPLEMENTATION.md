# Founder Hub implementation ledger

## 2 January 2027 · 3.1.2 development candidate

The [phase ledger](PHASES-0-6.md) tracks the seven implementation checkpoints on [the desktop roadmap branch](https://github.com/itsmesohit/founder-hub/tree/roadmap/desktop-3.1.1). The branch keeps its original name. Revisions dc3862f and 5aa0f72 tighten publisher checks and explain why a queued job is waiting. Readiness separates CPU, RAM, storage, job reservations, exclusive resources and provider credentials. The queue still requires authorization and retains existing limits.

On Linux, 241 tests passed with the browser fixtures and a separate 3.1.1 reader enabled. A second reader check using 3.1.0 also passed. The packaged UI and the separate three-interruption exercise passed. Chromium ran against synthetic pages and loopback services. Windows installation, signing, the physical pilot, external accounts and real provider behavior remain open.

## Historical notes · 2 January 2027 · 3.1.1 development candidate

The starting point was GitHub main 7c8af5ee0b8c3da5846b7b625852c19761027409. Checkpoints 0 through 6 began as local revisions. The 237 selected Linux regressions passed, including a separate build of the original 3.1.0 storage reader, a cross-version rollback test and a real local Chromium screenshot comparison. Packaged desktop checks and the separate forced-exit exercise passed. Use the ledger for the remaining Windows and account requirements. No live publication, account validation or production sign-off occurred.

## Historical notes · 1 January 2027 · Public development edition

The initial rows reference local development checkpoints. This branch consolidates them with neutral company examples. Evidence logs are retained locally.

The intended operating model gives each company a manager responsible for measurable outcomes. The founder sets limits, checks evidence and resolves exceptions. This checkpoint covers a narrow research workflow. It cannot establish commercial outcomes or authorize external actions.

## Evidence record

The baseline is public main 5b04753f6041937128de137413fc0abd5b450f27. The private source checkpoint and installer digests in the handoff are historical claims. No private 3.1.0 archive was supplied. An isolated LF worktree passed the three lockfile hashes. The first Windows checkout converted LF to CRLF and failed the hash gate. Both supplied documents were indexed and all 125 roadmap identifiers were found in both. Inventory covers 244 tracked baseline files. Detailed source review focused on the build, missions, grants, worker, queue, recovery, UI and tests. No exhaustive manual audit is claimed.

| Change | Evidence and actual outcome | Risk and next owner | Recovery |
| --- | --- | --- | --- |
| W0 F04 · f9bfa28 · .gitattributes, buildtools/manifest.mjs, buildtools/receipt.mjs, tests/provenance.mjs | Windows synthetic installer and historical mismatched digests. Incorrect QA, mixed verification and changed installer rejected. Corrected receipt matched. | Release reviewer must repeat against private and public deliveries. No publisher verification. | Archive old reports by version outside release and use a fresh staging directory. |
| W0 F01 · baseline recovery | replay.log passed fresh synthetic restore with paused companies, no executable grants and identical attachment bytes. | Device owner still needs a second-device drill and real backup validation. | Discard disposable profile. Keep original untouched. |
| W0 outcomes · d029d35 · tests/typed.mjs | red.log shows 10/10 rejected for unknown typed field. Existing research already rejected insufficient evidence. Initial red proves missing entry point only. | Runtime lead must retain independent negative checks. | Test-only commit. |
| W1 A01, A03, A05 and P07.01/02/05/06/07/09 · 3cf0e9b · src/lib/missions.ts, src/lib/work.ts, src/app/command-center.tsx, PROJECT.json, tests/typed.mjs | typed.log passed 13/13. Real local API, SQLite, automatic queue and worker runPlan with offline search, page and model responses. Ten inspected sites, reopened database, manager confirmation, extraction, different reviewer, receipt and founder acceptance. Negative cases include five snippets, invented PASS, modified quote, invalid plans, changed role, revocation, wrong company, interruption and company pause. One retry runs only review. | Runtime lead and reviewer must qualify desktop IPC, visible UI and permission withdrawal during an active call. | Pause claims, stop goal, reconcile unknown run IDs, leave checked research off for new goals. |
| W1 package · 3cf0e9b | package.log and payload.log show Windows 3.1.0.0 embedded integrity and all 51 extracted app files matching SHA-256. replay.log passed 44/44 including 13 scenarios importing the extracted local.cjs. TypeScript exit 0. | Release reviewer needs NSIS, installer extraction, signed publisher, Windows install, upgrade and rollback. No production release. | Discard isolated package. Rebuild baseline in separate worktree with fresh test data. |
| W0 follow-up · 8490999 · receipt.mjs, Verify-Release.ps1 and provenance test | gate.log passed after adding refusal to overwrite contradictory reports. Lockfile check passed. | Windows signed verification script not exercised with signed inputs. Full suite predates this gate-only follow-up. | Preserve mismatched reports for inspection. Do not distribute. |

## Reproduction

Use Windows x64, Git, npm, Node 26.15.1 and a disposable profile. Linux checks use 24.24.0. Clone with git clone -c core.autocrlf=false -b roadmap/w0-w9 https://github.com/itsmesohit/founder-hub.git hub. Run from the clone. Check BUILD.md for Electron 45.8.3 and tool paths.

~~~powershell
npm.cmd --prefix src ci --ignore-scripts --no-audit --no-fund
npm.cmd --prefix worker ci --ignore-scripts --no-audit --no-fund
npm.cmd --prefix buildtools ci --ignore-scripts --no-audit --no-fund
node buildtools/manifest.mjs --check
npm.cmd --prefix src run build
npm.cmd --prefix src run typecheck
node --test tests/typed.mjs tests/provenance.mjs tests/recovery.mjs tests/autonomy.mjs tests/research.mjs tests/search-benchmark.mjs
node --test tests/*.mjs tests/local.cjs
node buildtools/pack.mjs
~~~

For the packaged replay extract electron/win/resources/app.asar with @electron/asar from buildtools. Compare sorted relative file names and every SHA-256 with app. Run a temporary copy of tests/typed.mjs replacing ../app/local.cjs with the extracted local.cjs path. The worker remains the source fixture. The raw outputs are in the companion evidence archive. Use git show --stat for each change.

## Regression evidence

Windows Node 26.15.1 initial run had 130 passes, 28 failures and one skip while dependencies were settling. A second run with Git utilities on PATH and the provenance fixture had 132 passes, 27 failures and one skip. On verified Node 24.24.0 the pre-W1 run had 123 passes, 46 failures including 10 red fixtures, one skip. Post-W1 had 136 passes, 36 failures and one skip. All 36 remaining names matched the pre-W1 failures. See pinned.log, after.log and failure-comparison.txt. A separate focused run including safety and portal had 50 passes and 5 failures. Failures include write-through support, Git, TLS, Windows permissions, process controls and worker receipts. Causes remain unresolved. No green Linux result. WSL, NSIS and private upgrade tests unavailable here.

## Boundaries and next gate

The opt-in is scoped to one company goal. The founder still chooses approved search origins, queries, target and roles. The manager confirms a fixed typed sequence after research. Analysis extracts quotations. Comparison checks source coverage and exact text only. It cannot judge truth or business relevance. Legacy goals keep their model-only behavior. Existing src/local.ts and app/main.cjs dispatch, claim, grant and quota paths are reused. No new atomic combined lease, quota and artifact reservation or company-wide typed switch was added. Unknown outcomes require reconciliation. Review-only retry does not resume missing source work. Unattended ordinary-language intake and a fully qualified founder inbox remain open.

Keep W2 through W9 pending. First reproduce a green reference suite in the documented Linux environment, resolve Windows failures, test both delivery variants and prove restore and rollback. Then qualify W1 through the packaged UI with interrupted requests and scoped resume. Original local runs used synthetic data only.

## Follow-up · public branch

- W0 · [Linux regression run](https://github.com/itsmesohit/founder-hub/actions/runs/53144489973) on f2b74c9 passed 173 of 173, including compilation, typecheck and worker self-check. Linux uses Node 24.24.0. The workflow checks only this branch with read-only permissions and disposable data.
- W0 · Windows Node 24.24.0 had no O_SYNC. The Windows build now pins 26.15.1 using the official archive and executable hashes. A Windows host run with 26.15.1, canonical temporary folders, Git utilities and OpenSSL passed 160 of 173 with 12 failures and one skip. Symlink, native routine, OpenHuman, backup drive and cleanup failures remain open. Do not ship this build. Restore the previous package only with workers paused. Keep receipt checks enabled.

- W0 · [9e38876 runner](https://github.com/itsmesohit/founder-hub/actions/runs/53144730466) built the Windows installer. Its extraction contained one unexpected file. Release held. Added bounded path diagnostics to verify.py without allowing any extras. Disposable desktop UI and the forced-exit regression passed on Linux. Windows fixtures now wait for child exit and database close before cleanup, stage an actual Git symlink object, test hard links and the mandatory native helper restriction, and simulate only the second drive identity after verifying same-drive refusal.
- W1 · Checked claims reserve an exclusive lease, model slot and task reference in one SQLite transaction. A failed claim rolls back all three. Successful model text requires one consumed slot. A blocked source can be resumed with founder consent, reusing completed searches and successful pages. An accepted goal supplies a company-scoped template for new briefs with fresh authorization. Disabling the feature stops active checked goals. Run node --test tests/typed.mjs tests/provenance.mjs tests/autonomy.mjs tests/research.mjs after rebuilding. Windows passed 40/40 and typecheck. Reopen and retry fetched just one failed page of ten. Disable checked research in Operations to roll back dispatch, reconcile interrupted jobs and keep the database and reports.

- W0 · [a251c04 Linux run](https://github.com/itsmesohit/founder-hub/actions/runs/53145286870) passed 175/175, UI and crash tests. 7-Zip also extracted the NSIS-generated Uninstall.exe. Require its hash to match a second build. Do not ignore the extra executable.
- W2 · Role-scoped skill revisions keep one prior disabled copy. tests/grants.mjs saves an imported skill, changes it, restarts, restores and checks the exact brief. The ten synthetic model probes now include CSV evidence. No real provider qualification. Remove the candidate or restore as disabled before enabling separately.
- W3 · tests/research.mjs covers ten synthetic sites, duplicate text, numeric disagreements, a failed read and a changed passage. The review UI displays the capture date and flags possible differences. These are text comparisons only. No live research. Windows build and typecheck plus 57/57 focused checks passed across W0–W3.
- W4 · Run FH_BROWSER_LAB=1 node --test --test-name-pattern="Sample Studio" tests/engineering.mjs on Windows with Edge and Node 26. Two disposable Playwright contexts use the repaired synthetic candidate. No real site or account is involved. Test rollback discards the temporary repository and browser contexts. A real product change remains unqualified.

## Follow-up · operating checks

- W0–W4 · [1f3739b on Linux](https://github.com/itsmesohit/founder-hub/actions/runs/53146003144) passed 177/177, the desktop harness, and the forced-exit suite. Installer 7337b45966c8245ffa54d1e58f8cd6ff21ea7b577b7c857a9512b02a8eed010f matched 15,394 expected files with zero mismatches. This is an unsigned development build for that commit only. The Windows synthetic browser run passed two sessions with no request before consent, an offline request, a dropped acknowledgment, a deduplicated retry, and a deliberately broken then restored screen.
- W5 · Session peaks use sampled CPU, disk, RAM and active job counts. tests/autonomy.mjs admits mixed workloads one through four under synthetic capacity and checks contention, pressure, recovery and lock release. This is not the physical seven-day pilot. Pause workers to stop dispatch.
- W6 · Slack, Telegram and WhatsApp require a provider message identifier before marking replies sent. tests/connectors.mjs uses synthetic payloads and tests/autonomy.mjs reopens the database after reservation and confirmation. Missing acknowledgment leaves the effect uncertain. Inspect the provider rather than resending. Real service and phone enrollment remain unqualified.
- W7 · Header-based refunds are deducted once. Prior reporting imports are preserved and stale revisions refused. Two complete weeks with visits in each allow a checkout experiment draft. tests/autonomy.mjs exercises a synthetic fortnight, duplicate days, missing exchange rates, refunds, stale reports and a missing day. Keep the prior CSV and pause imports for recovery. No measured business lift is claimed.
- W8 · The owner can inspect 31 saved daily snapshots in Operations. tests/autonomy.mjs checks nine seeded companies over seven simulated dates, a missed day, restart, duplicate turns, privacy and retention. Automatic pause prevents capture. No live companies were enrolled. The local snapshot archive is derived data outside the portable export.
- W9 · buildtools/pilot-audit.mjs checks 30 consecutive dates and preserves failed, paused and unresolved work in the denominator. tests/pilot-audit.mjs verifies the arithmetic on synthetic input and rejects omissions and reused receipts. No 30-day measured pilot, independent operation, second machine, signing or release approval has happened.
- Windows pre-push suite with Node 26.15.1 and authorized disposable test folders passed 179 of 181. The Linux WSL launcher fixture failed on native Windows without python3 and the Bash rollout fixture skipped. Test-only changes after this run add exact null-job checks, stale observation assertions and two UI checks. TypeScript and worker self-check passed. The branch workflow is the authoritative run for each pushed tree. It builds ephemeral artifacts only.

### Reproducible checks

Run the build commands in BUILD.md, then node --test tests/*.mjs tests/local.cjs from the repository root. For the two-context browser rehearsal on Windows set $env:FH_BROWSER_LAB='1' before running node --test --test-name-pattern="Sample Studio" tests/engineering.mjs. Use a disposable profile and Edge. Never use a customer repository for that test.

The scorecard reader is local and read-only. Run node buildtools/pilot-audit.mjs PATH_TO_PRIVATE_JSON. Keep logs outside Git. The example generator in tests/pilot-audit.mjs demonstrates the format. Use kind measured only with independent daily records from the declared build. Timestamps are epoch milliseconds, dates use IST. Each due run needs its original ID, company, owner, classification reference, deadline, intervention flag, risk and status. A verified result needs a unique receipt and finish time. An exception needs a next action. The four complete weeks each require 30 preclassified routine outcomes. The final two days still count toward reliability. Daily totals and references must be reconciled separately with original records. The reader cannot authenticate claims, measure provider charges or approve a release.

## Windows delivery and checked brief

* W0 · Windows Node 26.15.1 passed all 12 tests in provenance, recovery and OpenHuman. The unsigned payload and substituted manifest were denied. Windows tests verify the WSL command descriptor. Linux runs the POSIX launcher fixture. Neither test launches a real Windows guest. Signed installation, private package comparison and clean-machine rollback remain open.
* W1 · Run node --test tests/typed.mjs after rebuilding. All 20 passed. The optional second report format binds the manager response, scoped source records, exact passages, recommendations, reviewer checks and role identities to the receipt. A previous failed review is cancelled on acceptance. The legacy quotation format remains available.
* The isolated Windows Electron harness in tests/checked-ui.cjs ran the built app.asar dashboard and SQLite with four jobs, mock search and provider outputs, founder acceptance and restart. CHECKED UI PASS. This exercise uses the private device API in a test process. It does not test production provider access or real-world accuracy. Use Checked research settings to revoke pending goals. Reconcile any outstanding claims before restarting.

## Scoped operations and mobile review

[Windows and checked-goal base regression](https://github.com/itsmesohit/founder-hub/actions/runs/53152734948) passed on 3b17486. The following are subsequent Windows fixture results.

* W2 · 82 tests passed across grants, typed goals, local, autonomy and recovery. Per-role UTC limits survive restart and cover distinct tasks. Tests deny forged capability timestamps and invalidate a changed model. Estimated prices are manual inputs. A diagnostic verifies text round trip alone. Memory record revisions count edits and do not store old private values.
* W3 · 32 typed, research and benchmark tests passed. The weekly fixture advances time, reopens after acceptance and checks distinct receipts, no burst and expiry. Live observations remain unverified.
* W4 and W5 · FH_BROWSER_LAB=1 with tests/engineering.mjs, tests/autonomy.mjs and tests/lab.mjs passed 36 tests. The two Edge sessions saw one score and the altered evidence prevented a draft. The pool held browser aliases, shared credentials and mailboxes until release. This is an in-process lock, not cross-machine exclusion. Physical takeover and seven days on hardware remain open.
* W6 · FH_BROWSER_LAB=1 with tests/portal.mjs and tests/channels.mjs passed 12 tests. Hidden Edge at 360 pixels used ephemeral loopback mutual TLS for scope and logout. The test certificate was unsuitable for service-worker registration. A separate localhost fixture served only the shell, registered the worker and verified a generic offline page and empty caches. Android installation, push, remote approvals and real connector receipts remain unverified.
* Recovery · Disable monitored goals before downgrading, close device sessions and revoke untrusted certificates. Keep tested reviews read-only. A changed report requires a fresh local candidate.

## Measurement and recovery checkpoint

* W7 · The controlled-week fixture freezes a seven-day baseline, rejects an overlap and an early outcome, records two cohort totals after the window closes, and rejects a second result. An observed increase of 0.500 percentage points triggered the lower net per visit guardrail. Corrected refunds and original baseline values survived encrypted restore. Numbers were synthetic. No cohort was exposed to a live experiment.
* W8 · The first available briefing each IST week records per-role work and queue counts. A missed Monday, repeated starts and private task text are tested. Seven simulated days across nine companies gave 186 unique model jobs, one deliberately paused company-day, 62 internal cycles and seven snapshots. These simulated internal reviews do not qualify business outcomes.
* W9 · tests/recovery.mjs creates and restores a backup into a new profile, verifies the daily allowance and denies a second call after deliberate reconfiguration. Same-device restore does not double count that device total. Only this format carries these counters. Older archives, different devices running concurrently, provider bills and events after the snapshot need independent reconciliation.
* W9 · tests/pilot-audit.mjs exercises boundaries on source samples, receipts, shared accounts, trust exceptions, candidate proofs and restore time. The read-only CLI reports arithmetic discrepancies and still requires independent inspection. No measured month or release sign-off.
* Windows ran 196 checks with zero failures and one Bash-only skip, followed by the additional seven-day simulation. Rerun the complete suite after building. Preserve original backups and use a fresh paused copy if a mismatch occurs.

## Follow-up checks across the same roadmap

* [Base run for b5f081a](https://github.com/itsmesohit/founder-hub/actions/runs/53154363823) passed compilation, offline tests, installer inspection, desktop and forced-exit checks.
* W2 · tests/memory.mjs verifies exact approved text, founder corrections, expiry, company isolation, persisted search, reindex and prior remedies. Source withdrawal removed the fact and search match. The index uses sparse local tokens.
* W3 · tests/research.mjs verified intent groups and page signals. With FH_BROWSER_LAB=1 hidden Edge read two supplied HTML documents offline and checked a bad canonical, noindex and repeated headings before the fix. No live crawling or traffic measurement.
* W4 · tests/engineering.mjs exercised two temporary projects, denied a contract change and held both reviews when one pin moved. The packaged Windows Studio test opened two files and a diff, replaced text, simulated an unavailable guest, and confirmed the exports across undo and redo. Export is intercepted in the fixture.
* W5 · tests/lab.mjs checks exclusive ownership, disconnect, reclaim and explicit resume at the state transition level. Real guest interruption, timeouts and physical takeover still need device testing.
* W7 and W8 · tests/typed.mjs ran two monitoring cycles and a measured synthetic cohort comparison. It rejected missing business data and an unrelated receipt. tests/memory.mjs checks duplicate feedback and contact masking with example labels. tests/autonomy.mjs verifies the company request totals in the seven-day simulation. These are request counts and do not establish the provider bill.
* Rollback · stop affected goals, export unsaved buffers, preserve records and restore an independently verified paused copy. Disable monitored dispatch if a source or contract is disputed.

## Proposal comparison and follow-up checks

* [09b49c2 on Linux](https://github.com/itsmesohit/founder-hub/actions/runs/53156337713) passed 204 offline tests, the separate crash test and the desktop review. The installer check matched all 15,394 files. The outbound measurement comparison ran on loopback.
* W7 and W8 · src/lib/insights.ts ranks founder estimates. src/lib/work.ts rechecks the proposal, orders, visits and previous result before saving. src/lib/intelligence.ts links the measurements. The dashboard in src/app/command-center.tsx preserves the manual plan form.
* The build and typecheck passed. Running `node --test tests/typed.mjs tests/autonomy.mjs tests/memory.mjs tests/recovery.mjs` passed all 54 tests. The growth test rejected stale input and an unmeasured dependency, then saved a different plan following a loss. The packaged Windows test in tests/checked-ui.cjs imported fourteen synthetic days, compared two estimates and verified the saved top option and 4% baseline. Studio and the checked research chain also passed in that session.
* The score compares estimates only. No intervention ran and no business growth was established. If estimates are disputed, retain the record, withhold the trial and review the original inputs. Back up the current profile before reverting the application. Older versions may discard the new optional comparison fields.

## Current qualification status

The [61cb3f3 regression](https://github.com/itsmesohit/founder-hub/actions/runs/53155484709) passed 204 Linux tests, the packaged portfolio, Studio, the four-job cited brief and the separate forced-exit run. Installer extraction matched all 15,394 files. The optional combined Windows browser run exposed 21 failures when a one-character FH_ test flag triggered secret redaction. Using FOUNDER_BROWSER_LAB=1 for the suite fixed the collision without changing the secret filter. Windows then passed 204 tests with one Bash-only skip, including the optional screenshot test. See BUILD.md for the combined command.

The new measurement controller and outbound worker use an operator-maintained list and reciprocal TLS identities. The Windows loopback test in tests/portal.mjs verified enrollment, capacity, a single rate comparison and receipt, restart, refusal of stale, unauthorized and duplicate work, draining, revocation and local closure of expired work. It also checked mobile scoping, logout and the separate offline shell. All 12 portal and channel tests passed. Stop the controller, revoke the certificate and inspect the jobs with status before resuming. Abandoning an expired claim never converts it to a successful receipt.

| Milestone | Evidence boundary still open |
| --- | --- |
| W0 | Original private sources and binary, independent publisher pins, clean Windows install, upgrade and rollback. |
| W1 | General objectives beyond the checked research chain, real provider reliability and interruptions under load. |
| W2 | Cross-provider qualification across formats, cost calibration, portable specialist trials and measured relevance. |
| W3 | Approved public sites, repeated online measurements and independent claim sampling. |
| W4 | Actual product repositories, independent QA, partner CI and service-scoped draft review. |
| W5 | Signed native routines, hardware sleep and interruption, physical takeover and seven device days. |
| W6 | Real phone install and updates, push and device approvals, actual service enrollment and receipts. |
| W7 | Consented reporting schedules, verified billing and actual controlled observations. |
| W8 | Dedicated Linux device, load testing and staged adoption by one, three and nine eligible businesses. |
| W9 | Thirty measured days, independent drills, second-device restore and publisher review. |

No row grants live privileges or declares an entire milestone accepted.

## 2 January 2027 · Independent regression checks on e4bf421

* W0 · The branch matched the GitHub tree. All three manifest checks passed. Release trust still needs the original package and independent signing review.
* W1 and W3 · A positive reviewer used to produce a receipt for an invented monthly audience in an interpretation attached to a real quotation. Checked interpretations now select a review topic. The founder can authorize a fresh analysis and independent review on unchanged sources with two remaining jobs. The superseded tasks end cancelled. Old reports remain inspectable. Pending old-format drafts require a new analysis. Proposals and unknowns still require human judgment.
* W8 · A turn at 00:01 IST used to occupy the daily slot. The report now waits for 08:30 IST, then catches up once when automatic work is available. Reopening and concurrent turns preserved one snapshot with the overnight metric.
* Verification · Both new regressions failed before the fix. Rebuild, typecheck and node --test tests/typed.mjs tests/autonomy.mjs tests/provenance.mjs tests/recovery.mjs passed 54 checks. Four separate local probes and the hidden packaged Electron research, growth and Studio cases passed with simulated data. No live operation was attempted.
* Recovery · Pause checked goals and archive their source rows before reverting. Preserve the briefing history. A prior version can record a snapshot before the morning threshold.

## 2 January 2027 · Scoped mixed plans and evidence search

* W1 · A versioned goal records the metric, scope, exclusions and acceptance check. The twelve-item test ran two local metric calculations, one approved evidence read and nine dependent drafts, including a reopen and a join. Five invalid plans stopped before child dispatch. A corrected input blocked the pending claim.
* W2 · On 25 English and 25 Hindi questions against a small labelled synthetic corpus, literal matching found 7 expected records among the top five. Concept matching found 50. The test saw no retired or foreign records. The set is a regression fixture developed alongside the vocabulary. Independent relevance and general language coverage are unknown.
* W3 · A second grant reused seven rows, read only three missing pages and returned exact excerpts, including price and guest information. The UI shows an optional template of ten game ideas and three proposed phases. The readings are excerpts. Live sites and independent fact sampling remain outstanding.
* The dashboard build and typecheck passed. Running node --test tests/autonomy.mjs tests/typed.mjs tests/memory.mjs tests/research.mjs tests/search-benchmark.mjs tests/grants.mjs passed 87. Packaged Windows UI tests completed the local plan, research comparison, growth and Studio flows with synthetic replies. To roll back, stop affected goals first and preserve accepted outputs. Earlier binaries cannot interpret the added goal contract.

## 2 January 2027 · Engineering handoff and guest controls

* W4 · tests/typed.mjs passed 26 checks. The new end-to-end fixture accepted a cited ten-site brief, required a distinct code grant, rejected duplicate and altered authorizations, and exercised a disposable local Git clone. A duplicate-round check failed before the patch and passed after it. The test reopened a candidate with the independent review role and verified the original checkout and lack of remotes. Separate source withdrawal prevented a claim. The test uses fixed model replies and executes only a fixed synthetic example. The first sandboxed local Git clone failed. The same isolated fixture passed with normal Git access.
* W5 · tests/lab.mjs passed four checks without optional Edge. The frame grant tests covered stale, reused, replaced and pre-takeover captures and disconnection. The packaged Windows test exercised selection, scope, age, one key and scoped stop with a simulated guest. No physical Docker session, native input or elapsed Windows trial was certified.
* UI · The packaged Windows research, local plan, engineering authorization, Studio, guest and growth flows passed. The author starts only on separate authorization. Stop or cancel the selected work before reverting. Keep the checkout and review directory for reconciliation. A rollback to older code requires draining linked jobs first.

## 2 January 2027 · Private review, reconciled accounts and recovery

* W6 · app/main.cjs, src/local.ts and buildtools/private-review.mjs require separate desktop opt-in and device scope for weekly results. tests/portal.mjs and tests/local.cjs cover a title-only device, opted-in protected view, 360-pixel Edge session, logout and revocation on loopback. No phone or remote network was enrolled.
* W7 · src/lib/settlements.ts, agents.ts, work.ts and command-center.tsx add founder-only daily reconciliation. The desktop matched four sales and a bill. tests/autonomy.mjs rejected duplicate orders and references, excess refunds, mixed currency and incorrect totals. A correction suspended planning until replacement. The retained history and four cost classes survived restart. Three matched days totaled INR 21.99 after refunds and costs. Inputs were synthetic.
* W8 · src/lib/insights.ts and src/local.ts save assessments and the matched portion of receipts without transaction IDs in the 08:30 IST report. A seeded loss from INR 56.00 to negative INR 7.00 triggered one incident. Its ID survived restart, incomplete evidence and recovery. A second trial rejected a reused measurement reference. The comparison uses yesterday as the final complete day. Manual input and actual provider invoices still require verification.
* W9 · src/recovery.ts, src/transfer.ts and src/lib/store.ts carry the receipt register. An encrypted restore into paused copies matched eight active rows and six superseded entries. buildtools/pilot-audit.mjs and tests/pilot-audit.mjs reject out-of-period samples, duplicate account totals and reused drill references. No real 30-day evidence was supplied.
* Checks · npm --prefix src run build and typecheck succeeded. node --test tests/autonomy.mjs tests/recovery.mjs tests/pilot-audit.mjs passed 43. With Edge enabled, node --test --test-concurrency=3 tests/*.mjs tests/local.cjs passed 224 with one Linux rollout simulation skipped on Windows and zero failures. The packaged tests/checked-ui.cjs passed seven paths including the receipt form. The simulated guest disconnect is intentional.
* Recovery · Disable local snapshots and revoke device access first. Pause automatic workers. Verify an encrypted backup and keep a copy of the current build and original CSVs. Older versions omit the new book when exporting. Preserve the new archive independently if reverting. Next gates include actual provider reconciliation, a physical phone, two-device recovery and independent release qualification.

## 2 January 2027 · Remaining local engineering and human review cases

* P09.03 · app/studio-host.cjs, app/studio.html and src/studio.ts expose an explicit temporary preview for trusted standalone HTML and inline JavaScript. The packaged test opened two windows on separate loopback ports, saw results 5 and 10, edited the first in Monaco, reloaded to 8, checked direct reads and cross-window fetch denial, stopped the first and verified the second still handled a reload. The native confirmation was substituted by the test handler. No external application or live project was run.
* P09.09 · buildtools/engineering-lab.mjs and tests/lab.mjs cover a one-leaf compatible patch in a disposable worktree. Six invalid proposals stopped. An altered candidate prevented undo. The exact candidate restored byte for byte. This checks lock metadata. Publisher authenticity, installation, repository-specific compatibility and prior-version vulnerabilities remain independent review items.
* P13.07 · src/app/command-center.tsx, src/lib/intelligence.ts and src/lib/work.ts connect explicitly approved FAQ passages to local human review. Tests rejected unapproved, stale, ambiguous and private answers and duplicate case references. The packaged dashboard quoted one approved passage then assigned a synthetic refund to the founder without recording the question or sending a message. The rules handle a limited vocabulary.
* Verification · Build and typecheck passed. The packaged tests/checked-ui.cjs exercised nine flows. The full Windows command above now passed 226, skipped one Linux rollout simulation and had no failures. tests/lab.mjs and tests/memory.mjs included the new cases. CI checks the Linux simulation and separate forced exits.
* Recovery · Stop previews, retain the independent candidate receipt and review any worktree edits. Withdraw public answer permission by recording a new fact revision with the FAQ box cleared. Reverting the support feature leaves human assignments in the normal queue. Review those before any external response.
