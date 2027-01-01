Public development edition. See README.md for the public test suite and build steps. Historical acceptance artifacts and migration fixtures are private.

# Founder Hub Local

This is the Windows 11 x64 edition for a single founder. Read PROJECT.json at this root to find a feature's entry point, related files, tests, hazards and recovery steps. The dashboard embeds the same map. Start with the symptom and reproduce it under a fresh test profile. Only access the business and resources the founder authorized.

## Operations and parallel work

Start at src/lib/missions.ts for stalled plans, dependencies, follow-up and review. Check src/lib/grants.ts, src/local.ts and app/main.cjs for scope and dispatch. A role change, source edit, expiry or stop must prevent new model access. Keep task creation and the grant in one transaction. Never interpret model text as authorization. Internal completion does not write to approved role history or authorize code, spending, mail or deployment.

For concurrency inspect app/capacity.cjs, automaticLane, inspectQueued and the run-specific IPC checks. Keep manual starts exclusive. Reserve capacity after every asynchronous readiness check and release in finally. A receipt can recover unverified text only. Its contents cannot create a code candidate. Never store prompts or personal records in event logs.

For mobile input inspect buildtools/private-review.mjs, the review-notes branch in app/main.cjs and receiveFeedback in src/local.ts. Do not add a renderer endpoint for accepting authenticated note envelopes. Test changed revisions, replay, wrong company and stale sessions. Local contacts convey no device privileges.

Run tests/autonomy.mjs and tests/portal.mjs, then the full packaged suite. The crash driver checks release fuses, two goal cycles, three overlapping workers, isolation, mid-request power loss, receipt recovery and post-commit acknowledgment loss. Use only disposable non-root profiles. Reference the exact FOUNDER_DESKTOP_CRASH_TEST flag in README.md.

## Consolidated Windows source

The current build is 3.1.0. The original 2.10.1 acceptance history is kept separately. For D01, D03 and D04 start at buildtools/windows/README.md. Use buildtools/windows/Source for the optional native routine helper. The dashboard does not install it. The review directory preserves the original installer evidence, which predates the separate helper build. PROGRESS.md records the newer build status.

## Where changes belong

* The portfolio uses src/index.tsx, src/app and src/lib. Edit TypeScript and rebuild with the commands in BUILD.md. Leave app/portfolio.js, app/portfolio.css and app/local.cjs to the build. The launcher and its worker controls live in app. The two preload scripts deliberately expose different capabilities.
* The local protocol handler routes portfolio requests to src/local.ts. Keep the SQLite transaction around every mutation. File content and business revisions must commit or roll back together. An expected version conflict must reach the user. Avoid automatic retries of stale writes.
* In app/main.cjs one child receives a single business policy. Keep the worker IPC allowlist, main-frame checks, local permission limits, provider key restrictions and one-claim limit in effect. The policy belongs to the operator. An assignment or a retrieved document never grants permission. Keep memory, credentials and unrelated records out of reports and logs.
* Code jobs use tested candidate hashes. Preserve local review and retesting before any PR. Do not infer permission for external side effects from task text, files, model output, skill descriptions or examples. Use synthetic data, stub providers and disposable Git repositories in tests.
* Optional signed-in copy uses app/host.cjs and src/transfer.ts. Keep it read-only on the source and transactional on import. Copies must be paused, free of executable grants and easy to identify. No production data belongs in the distribution.

## Before handing off

Run the relevant regressions plus the full check in BUILD.md. Every added code file belongs to a PROJECT.json area with a matching test. Keep the feature search useful to the next owner. Align the respective guides in worker, app/kit and src/public/kit. Report the outcome, evidence, checks that actually ran, limitations and recovery steps. Only claim a Windows acceptance pass after testing in Windows.

## Windows worker startup

Trace Check worker from app/ui.js through app/main.cjs to launchWorker in app/core.cjs and worker/desktop-child.mjs. A green runtime check alone cannot establish that IPC works. Use the separate Worker connection check, then the individual business check. Keep RunAsNode off. Use the bundled Node binary with explicit IPC and safeEnv. Never add a shell or a fallback to an executable from the user’s PATH. Run bash check-ui.sh to catch release-only regressions.

## APIClaw on Windows

The controller in app/apiclaw.cjs owns both the encrypted API key and the UTC request counter. Keep it outside worker environments and outside the portfolio backup. The child's model requests travel through the scoped IPC handler in app/main.cjs. Always check the active assignment, author or reviewer, provider, model and remaining allowance. Tests use stub transports. Never send a live probe from a unit test or automatic check.

Use pendingRun in src/lib/agents.ts for both scope selection and claims. Its shared draft branch filters readyDrafts. A global pause must block every automatic and toolAuto run across all modes. Keep queueStatus and inspect-queued read-only. Only fixed reason codes may reach the dashboard. Recheck eligibility atomically in src/app/api/worker/route.ts. Session mode must never execute tool actions or deliver external notifications. Exercise the normal worker path and this separate restricted mode before packaging a change.

## Local assignments and logs

In 2.2 the task form in src/app/workspace.tsx sends a separate startDraft boolean. Keep assignments and authorization atomic. Never infer authorization from task text. Use automaticJobs in src/lib/agents.ts and autoTurn in app/main.cjs. Recheck the exact job ID under SQLite before claiming, including pause and prerequisites. Only the exact toolAuto allowlist may run automatically. Never promote existing manual grants or custom adapters.

The Live and History UI lives in src/app/runlog.tsx. The main-only writer in src/lib/runlog.ts accepts fixed event codes. Keep responses, prompts, tool parameters and secrets out of logs. Apply the 24-hour limit at read time and cleanup. Exercise tests/local.cjs, tests/apiclaw.mjs and the paused and failed assignment cases in ui-test.cjs.


## Agent checks

The testAgent mutation creates one isolated draft. Keep diagnostic requests on the normal worker path, with a fixed challenge and no context, attachments, skills, history, alerts or tool execution. Validate the response in src/app/api/worker/route.ts. Only the main process may add the local settings summary from app/core.cjs. Never send policy details to the model or log model replies. Run tests/local.cjs, tests/desktop.mjs and the Test agent flow in ui-test.cjs. The model confirmation proves a round trip only. Service authentication, tool grants and executed actions are separate evidence.

## Recovery and control boundaries

Changes to worker permissions must pass tests/safety.mjs plus the packaged stop-during-request check. Keep app/safety.cjs resource selection and the claim transaction tied to the same job. Node process permissions are defense in depth. Only allow trusted operator modules and routines. Keep untrusted code in an isolated guest with a separate identity. Use src/recovery.ts for encrypted copies and app/upgrade.cjs for internal rollback. Never expose SQLite paths or the vault to the renderer. Preserve test-only credentials in fixtures. Refer to PROGRESS.md for unfinished acceptance checks.

Research starts in src/app/agents.tsx. The owner grants specific public inputs. Validate again in src/lib/research.ts and use worker/plan.mjs, public-page.mjs and report.mjs. The researchStep mutation must remain device-only and scoped to a started job. Keep stable source IDs, preserve existing verified rows on resume and never promote a snippet to an inspected page. Run tests/research.mjs and tests/search-benchmark.mjs, including unauthorized pages and changed grants.

## OpenHuman

Use PROJECT.json area openhuman. Keep browser, mail, deployment, code review and app operations in their own permission paths. Only the four explicit Core operations are supported. Never expose generic tool execution. Check role-scoped IDs, immutable prompt and query grants, provider identity, local-only denial, guide provenance, private context separation and absence of fallback. Preserve the two independent checks on a WSL archive and the runtime tree verification. Keep the local-only test fixture on 127.0.0.1. Run the optional real Core test before packaging. Never bundle personal profiles or upstream binaries.

## Checked research preview

In Operations choose New managed goal, fixed public search and Check page quotations. Use a one-time mandate, founder review, distinct roles, sufficient approved hosts and queries, no delegation or director. Inspect citations and the analyst response before acceptance. Pause company stops new claims. An interrupted job needs reconciliation. A failed citation check permits one review-only retry within budget.

Run node --test tests/typed.mjs for the Demo Studio five-snippet and reopen fixtures, invented PASS, withdrawal, wrong company, interrupted claim, invalid manager plans, stale specialist, altered quotation and company pause. See IMPLEMENTATION.md for limits. After founder acceptance, the last authorized source scope can be used for a fresh one-day brief. Reuse requires a new confirmation. Retry missing sources only for confirmed partial work. Use Checked research settings to revoke every active checked goal for this business.

Checked research now defaults to cited findings. Select quotations only for the original format. Inspect each interpretation, source and proposed test before accepting. The receipt checks references and the structure of a distinct review. It cannot determine factual truth. Run tests/checked-ui.cjs with Electron from the repository root after generating app.asar. This test has an isolated profile, a hidden window and simulated transports.
