# Founder Hub Local 3.2.0 · Acceptance record

**2 January 2027 · Unsigned Windows x64 development candidate**

The first trial should use one disposable company. A successful local check is evidence for that test only. Signing, live provider checks, a Windows installation and a sustained hardware trial remain open. Keep Windows protections enabled. If Windows blocks an unsigned file, stop and obtain a reviewed, signed build. Retain an encrypted backup on a separate drive and verify a paused restore before upgrading.

## What changed in this release

The [desktop code](https://github.com/itsmesohit/founder-hub/tree/92476c3f2549baa80dd2946bdfd27421fbb0244b) includes nine development checkpoints. The [packaged regression test](https://github.com/itsmesohit/founder-hub/commit/a415e77ce207fe012beb37b994d507f052bd8e52) also exercises the weekly planner.

| Phase and commit | Change to try | Verification |
|---|---|---|
| [7 · Manager](https://github.com/itsmesohit/founder-hub/commit/9d641180dbfafbb76a7933549401d7e92f088b7c) | Request a revision in a joined plan. Only affected drafts should refresh. | Restart, job budget, superseded results and a new verdict |
| [8 · Research](https://github.com/itsmesohit/founder-hub/commit/515f2469f5ca7758e020282efead8186c0d270c0) | Review Check citations against inspected excerpts. | Wrong numbers, snippets, links and evidence gaps |
| [9 · Studio](https://github.com/itsmesohit/founder-hub/commit/4046e98deddacf1d676832c845ad5e14072c6d23) | Preview local app on an existing 127.0.0.1 port. Use a trusted disposable server with side-effect-free read routes. | JavaScript rendered, same-origin API read, cookies and POST blocked, access revoked |
| [10 · Guest input](https://github.com/itsmesohit/founder-hub/commit/328315e84ceea76fdf362480cb5291213636cf63) | Take over between an observation and an action. | Changed frame or control owner invalidates pending input |
| [11 · Memory](https://github.com/itsmesohit/founder-hub/commit/ce0afb7605cf3cb59820f490ea01e98830c4983c) | Search full history in Knowledge and lessons. | Older English report retrieved from a Hindi query, scoped eviction after edits |
| [12 · Google](https://github.com/itsmesohit/founder-hub/commit/1a4f1e4aa1279a0eed27934499b4ebeaf646cd62) | Choose a report and use Connect and schedule. | Local OAuth callback, simulated token exchange, scope rejection and pause |
| [13 · Conversations](https://github.com/itsmesohit/founder-hub/commit/4d93dbb1bcd1104a2bef9fa1792600dca46fbb7c) | Inspect a saved FAQ suggestion or opt in to background alerts. | Signed empty request to a fixture and revoked-device refusal |
| [14 · Team](https://github.com/itsmesohit/founder-hub/commit/ee986e4ae3f17c64bca6d27e6f7a2edb1c9fc9e6) | Filter tasks and unqueue a waiting standalone draft. | 360px refresh with unsent comment retained, role checks and stale revisions |
| [15 · Portfolio](https://github.com/itsmesohit/founder-hub/commit/01a34ee6089cad6c16c5eea8fad94fa6aa6d92e4) | Turn on weekly assignments for a sample business in Operations. | Two local assignments created without model calls, then stopped. Restart and expiry tested |

## Setup and limits

### Google reports

Use **Local workers → Connections → Other connections**. Verify the business, then choose Analytics with a numeric GA4 property ID, Search Console with a site URL or sc-domain property, or AdSense with a pub-ID. Keep client JSON outside the project. Use a dedicated test identity, a Desktop OAuth client and the selected reporting API.

**Connect and schedule** opens the system browser and a one-time loopback callback. Confirm the expected account and single read-only scope. The app stores the renewable credential under the Windows user and selected company. The grant lasts 30 days. Automatic work must be enabled and the business active. Each eligible day requests the single reporting date three days earlier according to IST. Missed dates need manual reconciliation. A failed or interrupted read stops its schedule for review. Compare totals with the source before using them. Service reports do not post to the financial ledger.

Use **Disconnect** to remove the local schedule. Revoke the app at Google separately to invalidate provider access. Independently saved one-off tokens must also be removed if no longer needed. No provider credentials belong in Git, logs, prompts, screenshots or this checklist.

### Private team alerts

Use the private team HTTPS configuration described in README.md. Default access requires an enrolled device with a client certificate. Add a separate P-256 private signing key in a local PEM file. Restrict this file to the desktop operator. Keep the push key separate from the TLS key. Merge the following example field into the local team configuration and replace both placeholders.

~~~json
{"webPush":{"key":"C:/private/team-push.pem","contact":"mailto:admin@example.invalid"}}
~~~

Set the enrolled device field `push` to true and choose **Enable background alerts** on that device. The server looks for task status, assignment and comment changes about once per minute. Delivery uses an approved browser push endpoint. The provider sees the subscription address, delivery metadata and contact identity. No customer text or task details are included. Failure, enrollment removal or a portal restart drops the server registration. Re-enroll after restarting the team portal. Use the dashboard as the authoritative record.

### Manager and weekly plan

Enable **Operations → Weekly engineering and growth assignments** for one active sample company. With global automatic work running, expect two local tasks at the next eligible turn. An unresolved pair holds the next cycle. Stop planning to prevent future pairs. This preserves existing work. A separate managed goal can authorize model work with its own budget, reviewer, roster, schedule and expiry. These controls never authorize sending a message, publishing, spending or deployment by implication.

The app stores up to 31 daily snapshots after 08:30 IST on active days. A local desktop notification requests attention. Inspect missing dates, exceptions, unverified totals and unresolved jobs before expanding. There is no unattended Windows service in this installer.

## Verification on 2 January 2027

- The Linux browser-enabled suite passed **254 tests, zero skipped**. The run used local Node 24.24.0 and Chromium 149.0.7827.0. The browser launcher override is test-only.
- Three earlier readers, 3.1.0, 3.1.1 and 3.1.2, preserved fixture files through upgrade and paused rollback. The 3.1.2 case is part of the full suite. An older installed version needs a separate migration trial.
- The packaged headless Linux Electron test covered the desktop, consent, review, Studio, previews and recovery. The original crash driver counted all sections after the new dashboard added more. It now checks the named goal, two goals with eight jobs, and a third company's planner. The rerun passed three forced exits without duplicate requests. These are disposable Linux tests. Windows notifications and real GPU load were not measured.
- The first and reference installer SHA-256 digests matched. Static extraction matched 15,393 expected files with zero differences. The extracted worker passed its Linux Node self-check. The standalone optional native helper remains unsigned.
- No real accounts were authorized, no live messages were sent, no deployment was made and no provider purchases were performed by these checks.

| File | SHA-256 |
|---|---|
| Founder-Hub-Local-Setup.exe | `ac3449d6d1355c6eedd28dfad33b780256a6203e7d52b9678a50270bd5f26c80` |
| manifest.json | `cce6930ecca3d3ec68217adc44258e7f9b139c23bb982372b0a9af0c4ea439e1` |
| app.asar | `c9a891cc963220aa52f046c644abf0e4987da572615597748cba11d7e5282abb` |

## Requested capabilities and acceptance checks

**Local** means a scoped path ran against local code or data. **Fixture** means a device, account, model or other dependency was simulated or tested in the lab. **Partial** identifies additional scope beyond the current implementation. The 90 checks below comprise 22 local paths, 39 fixture paths and 29 partial capabilities. No label certifies a production deployment.

**Integration depth.** ECC supplies 12 selectable skill guides for selective use. OpenHuman requires a configured, pinned Core and scoped grants. Agent Reach exposes bounded public search. Blood Browser needs an approved runtime image and can fall back to Chromium. SpannerCG requires a separately provisioned graph and repository consent. JellyKit opens externally with confirmation. The local toolbox contains its own utilities. None of these observations establishes a working external account.

### 7 · Autonomous orchestration

Operations → New managed goal

A failed review triggers bounded rework and another independent verdict.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P0701 · Understand a goal | Fixture | The chosen manager receives the goal and acceptance criteria. | Check the proposed plan against a real internal objective. |
| P0702 · Split work | Fixture | The planner validates a structured set of steps and prerequisites. | Reject a plan that omits a required deliverable. |
| P0703 · Select specialists | Fixture | Plans can use only the selected roster and allowed roles. | Remove a role and confirm a stale plan cannot use it. |
| P0704 · Run independent tasks together | Fixture | Two managed goals finished eight jobs. Three heavier worker processes overlapped on synthetic work. | Measure sustained CPU, memory, disk and fairness with real repositories on this PC. |
| P0705 · Delegate between agents | Fixture | Explicit delegation permits a bounded follow-up request. | Try an out-of-scope follow-up and confirm rejection. |
| P0706 · Diagnose and recover | Partial | Status categories and a reviewer-directed repair loop handle known errors. Ambiguous external effects stop for reconciliation. | Check provider outages. General root cause diagnosis still needs a person. |
| P0707 · Release dependencies | Fixture | Joins wait for upstream outputs. Revisions replace affected downstream drafts. | Delay a prerequisite and verify no obsolete result reaches review. |
| P0708 · Escalate decisions | Partial | Blockers and uncertain results surface in Decisions. Routine task changes can also generate alerts. | Measure false alarms over a week and tune escalation rules. |
| P0709 · Verify independently | Fixture | A separate reviewer must check repaired results within the original job budget. | Reject one step and check the new verdict and superseded evidence. |

### 8 · Research engine

Run agent → Search the web

Trace claims to approved pages. Empty, contradictory or snippet-only evidence must stay visible.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P0801 · Search across engines | Fixture | Multi-query plans deduplicate sites and stop at the approved budget. | Test short and empty results with two authorized services. |
| P0802 · Route by search purpose | Fixture | Local SearXNG, Brave, Tavily and Serper can be selected and routed within a grant. | Check provider attribution and costs for a public query. |
| P0803 · Integrate Agent Reach | Partial | The pinned bridge accepts a configured public read-only channel. | Additional channels and authenticated workflows remain outside this adapter. |
| P0804 · Deep research | Fixture | A plan can inspect multiple origins, retain partial evidence and resume. | Try ten approved sites with one inaccessible page and check missing coverage. |
| P0805 · Verify facts | Partial | Citation checks compare excerpts and flag unsupported numbers or links. | Manually check paraphrases, source credibility and conflicting primary sources. |
| P0806 · Monitor competitors | Fixture | Recurring checked cycles compare dated observations. | Confirm a changed page and an unchanged page across two real cycles. |
| P0807 · Market intelligence | Partial | Reviewed changes can support a proposed trial. | Confirm sample bias and identify missing reliable market-size data. |
| P0808 · Keyword research | Partial | Keyword routing and frequency signals support topic discovery. | Validate volume and intent separately before forecasting demand. |
| P0809 · SEO audit | Partial | Inspected pages provide missing-field and content signals. | A site-wide crawler, index coverage and performance audit remain separate. |
| P0810 · Score research | Local | Coverage and citation matching are separate measures. | Compare an exact quote with a wrong number and a snippet-only claim. |
| P0811 · Schedule research | Fixture | Daily or weekly goals run under a finite grant. | Check sleep, recovery, pause and expiration without duplicate provider calls. |

### 9 · Coding platform

Local workers → Code review → Studio

Preserve the original checkout. Only a tested and reviewed candidate may reach a draft PR.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P0901 · Edit code | Local | Monaco supports local buffers, diffs and undo. | Open a disposable repository and confirm edited and original bytes. |
| P0902 · Use the terminal | Fixture | The Studio terminal runs in an isolated offline guest. | Check the approved image on the Lenovo and verify host isolation. |
| P0903 · Preview a running application | Local | A confirmed loopback port serves an existing frontend and same-origin read API in a separate session. | Start a trusted disposable app. Check rendering and blocked POST. Development server startup and authenticated writes stay separate. |
| P0904 · Use Git worktrees | Local | Two detached worktrees can use the same revision without changing the active branch. | Check cleanup after a failed test with an unrelated edit present. |
| P0905 · Run browser UI tests | Local | Chromium exercises scripted interactions on loopback fixtures. | Run the target project tests using Edge on Windows. |
| P0906 · Compare screenshots | Local | A deliberate visual regression was detected. | Check scaling, fonts and a reviewed Windows baseline. |
| P0907 · Reproduce bugs | Local | A recorded local interaction can replay a failing case and a corrected case. | Supply a repeatable project-specific scenario. |
| P0908 · Analyze CI failures | Partial | The parser analyzes supplied logs and omits raw log content. | Connect a real build log source and verify line-level diagnoses. |
| P0909 · Maintain dependencies | Partial | A reviewed direct dependency change checks drift and supports restoration. | Full automatic upgrade scanning and transitive compatibility work remain. |
| P0910 · Understand architecture | Partial | Project maps and selected context guide edits. SpannerCG needs a graph. | Check impacted modules on one large repository and evaluate graph coverage. |
| P0911 · Handle multiple repositories | Local | Business-scoped aliases and reviewed project pairs separate candidates. | Test a coordinated two-repository change and rollback. |
| P0912 · Investigate incidents | Partial | Incident diagnostics summarize supplied artifacts. | Live telemetry collection and continuous production incident handling remain. |

### 10 · Computer use

Studio → Agent screen

Takeover must hold further input. Use a disposable guest and a signed Windows helper for native actions.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P1001 · Dedicated desktop | Fixture | Jobs can run in a separate guest with no host session attached. | Check guest teardown and data isolation in Docker. |
| P1002 · Understand the screen | Fixture | The vision loop uses guest frames and rechecks the frame before input. | Evaluate a real vision model against a moving control. |
| P1003 · Use mouse and keyboard | Fixture | Guest input is scoped to an active session and discards stale actions. | Move focus and confirm the old target receives no click or text. |
| P1004 · Automate Windows applications | Partial | An unsigned helper was built for inventory and a disposable editor routine. | Sign, validate and test the helper. Other applications need separate routines. |
| P1005 · Use terminal commands | Fixture | Guest commands run under tool permissions and host routines use reviewed pins. | Check timeout, cancellation and the absence of arbitrary host access. |
| P1006 · Manage browser profiles | Fixture | Session separation and origin rules isolate synthetic browser accounts. | Test a disposable per-business browser profile and revoke it. |
| P1007 · Protect signed-in sessions | Fixture | Unapproved redirects, mixed identities and revoked sessions are denied in tests. | Check real session lifetime and logout without sharing cookies. |
| P1008 · Watch live work | Fixture | Studio displays scoped frames and their age. | Compare visible frames to a real guest under load. |
| P1009 · Take control | Fixture | A disconnect leaves manual control held until reclaimed and resumed. | Take over while the agent is thinking. Verify stale input is discarded. |
| P1010 · Isolate businesses | Fixture | Guest handles, browser permissions and job locks are scoped. | Run two disposable businesses and confirm no shared files or sessions. |

### 11 · Memory and intelligence

Operations → Knowledge and lessons

Only eligible company results should appear in the archive. Private role entries stay separate.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P1101 · Store vectors | Local | SQLite retains sparse term vectors for a company revision. | Restart and confirm older evidence remains searchable. |
| P1102 · Search by meaning | Partial | Term overlap and a bilingual synonym set find related terms beyond the recent index. | Evaluate missed paraphrases. Neural embeddings and multilingual quality evaluation remain. |
| P1103 · Extract knowledge | Partial | Reviewed results generate indexed facts and links under local rules. | Compare generated facts to source evidence and reject unsupported conclusions. |
| P1104 · Remember over time | Local | Scoped role memory survives restart and supports expiration. | Expire and edit a source. Check that stale text cannot resurface. |
| P1105 · Link business knowledge | Partial | Tasks, sources, relationships and fact history form a local graph. | Test cross-project dependencies. Open-ended graph inference remains limited. |
| P1106 · Learn from failures | Partial | Reviewed remedies can inform later work. | Reproduce a failure and verify any proposed remedy before adoption. |
| P1107 · Update documentation | Partial | Company notes and indexes rebuild automatically. Repository edits use a reviewed workflow. | Check maintained documentation against a real change. |
| P1108 · Recommend skills | Partial | Knowledge and lessons can suggest improvements without granting permissions. | Review suggestions against observed failure patterns. |
| P1109 · Separate team and private context | Local | Tests isolate parent, child, sibling, reviewer and other company memory. | Search for a synthetic private marker from every other role and inspect exported results. |

### 12 · Business intelligence

Connections → Google reports and Operations

Check each report against its source. Treat missing or mismatched figures as unknown.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P1201 · Google Analytics | Fixture | Read-only GA4 totals support desktop authorization and scheduled reads. | Compare a disposable property's date and totals against GA4. |
| P1202 · Search Console | Fixture | The read-only adapter accepts a URL or domain property. | Compare clicks and impressions and confirm the requested property. |
| P1203 · AdSense | Fixture | Read-only totals use the chosen publisher ID. | Check publisher ownership, reporting currency and date boundaries. |
| P1204 · Track revenue | Local | Ledger imports and corrections retain prior figures. | Match recorded income to daily receipts. |
| P1205 · Track expenses | Local | Costs and refunds are tracked in integer hundredths. | Reconcile a bill, refund and corrected day without double counting. |
| P1206 · Profit and loss | Local | Net income and changes use complete windows and recorded currency. | Test a negative week, missing day and mixed-currency rejection. |
| P1207 · Analyze feedback | Partial | Feedback grouping uses local terms and selected examples. | Grade category quality on anonymized samples. |
| P1208 · Track conversion | Partial | Orders per visit and trial comparisons use imported counts. | Check the visit definition and instrumentation on each real site. |
| P1209 · Monitor rivals | Fixture | Scheduled checked reports can yield dated market signals. | Verify changes against a real competitor and rule out stale pages. |
| P1210 · Recommend improvements | Partial | Rules prioritize gaps, declines and overdue work. A managed review can propose options. | Check recommendations against recent business events. |
| P1211 · Run weekly experiments | Partial | Proposals, controlled baselines and measured outcomes support weekly follow-up. | Collect observed results and review the stop condition before rollout. |

### 13 · Communication and accounts

Connections and Decisions

Use dedicated test destinations and signed callbacks. Verify one receipt per authorized action.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P1301 · Two-way Telegram | Fixture | The bot adapter accepts signed route input and scoped reviewed replies. | Test an enrolled private chat and reject a different chat and repeated update. |
| P1302 · Two-way WhatsApp | Fixture | The business webhook and reply adapter check sender scope and signed input. | Verify a test number and the provider receipt before enabling a real destination. |
| P1303 · Slack conversations | Fixture | Signed incoming messages and replies are limited to a configured channel. | Check workspace, channel and replay handling with a test account. |
| P1304 · Manage email | Partial | Gmail and message adapters support scoped operations. | Test one dedicated inbox. Broad inbox triage and account onboarding need more work. |
| P1305 · Schedule social posts | Fixture | Exact reviewed payloads can run in an approved time window. | Verify a private test destination, expiry and ambiguous response handling. |
| P1306 · Plan content | Local | A seven-day calendar creates dated internal assignments. | Check date, company and role. Confirm no post occurs from planning. |
| P1307 · Automate support | Partial | A current approved answer can prefill a response. Ambiguous cases require review. | Test a revoked answer, a refund request and an unknown question. |
| P1308 · Approve on mobile | Partial | Operators may accept someone else's human result. The private review portal accepts advisory feedback. | Check on a phone. External-action authority stays on the desktop. |
| P1309 · Push notifications | Fixture | Generic background push supports enrolled browsers and explicit per-device permission. | Check a real locked phone, subscription loss and revocation. |

### 14 · Human teams and mobile

Connections → Private team dashboard

Enroll a phone and test a user from each role. Revoke one certificate during use.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P1401 · Mobile dashboard | Partial | Tasks, comments, job status and filters work in the 360px browser test. | Full desktop feature parity is pending. |
| P1402 · Install a PWA | Fixture | A manifest and service worker provide an online team web app. | Install on a real phone with a trusted certificate and test updates. |
| P1403 · Remote access | Fixture | The private portal requires client certificates and current device enrollment. | Verify private routing, expiry and revocation after a network change. |
| P1404 · Multiple humans | Fixture | Separate devices and named users are scoped per business. | Use two real profiles and check stale edits. |
| P1405 · Role-based permissions | Fixture | Contributor, reviewer and operator capabilities differ server-side. | Verify denied assignments, cross-company reads and unauthorized approvals. |
| P1406 · Shared workspace | Fixture | Allowed users see scoped task progress and submitted evidence. | Check agent and human handoff with dummy data. |
| P1407 · Discuss tasks | Local | Revision-checked comments preserve unsent text through visible refresh. | Confirm an edit conflict, refresh and submit exactly once. |
| P1408 · Assign work remotely | Fixture | An operator can create a task without launching a model call. | Check the task appears on the desktop with the right owner. |
| P1409 · Manage remote workers | Partial | Operators can pause dispatch and remove unclaimed standalone drafts. A separate measurement worker handles limited tasks. | Verify a claimed job is protected. General remote fleet operation remains open. |

### 15 · AI management and portfolio

Operations → Saved daily briefings

Verify a scheduled report, local task creation, exceptions and reviewed outcomes over a full business cycle.

| Check | Scope | Current path | Remaining acceptance or work |
|---|---|---|---|
| P1501 · Review business performance | Local | Snapshots retain a company assessment and proposed actions. | Check a skipped day, a paused company and the retained daily history. |
| P1502 · Analyze revenue and traffic | Local | The closed-day view includes visits, orders, net income and comparison coverage. | Check two complete reconciled windows and an incomplete one. |
| P1503 · Identify problems | Local | Gaps and declining net income produce different recommendations and incident status. | Check that missing evidence cannot appear as recovery. |
| P1504 · Find opportunities | Partial | Signals and reviewed experiments guide proposals. Managed reviews use a selected model. | Assess relevance against real customer feedback and new competition. |
| P1505 · Prepare growth plans | Local | The local planner uses evidence coverage, traffic and net income to choose a proposal. | Compare the proposed intervention to the recorded trend. |
| P1506 · Create engineering tasks | Local | Explicit four-week planning creates weekly tasks, waits for open work and honors revocation. | Check the Engineer assignment after restart, expiry and a missed week. |
| P1507 · Propose campaigns | Local | Growth proposals include a control or a baseline collection step. | Check the proposal and verify there was no publication. |
| P1508 · Manage agents | Fixture | Manager goals have bounded recurring assignments, tool permissions and independent review. | Measure delays, rework and load across the portfolio. |
| P1509 · Verify results | Partial | A verdict and evidence checks gate internal completion. Financial outcomes need receipt reconciliation. | Compare a real outcome with the forecast and investigate discrepancies. |
| P1510 · Deliver a daily report | Fixture | An active desktop stores 31 daily snapshots and requests a generic local notification. | Confirm notification delivery at the first active turn after 08:30 IST. Sleeping devices cannot deliver on time. |
