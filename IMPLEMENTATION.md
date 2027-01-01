# Founder Hub implementation ledger

1 January 2027 · Public development edition · W0 and W1 open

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

Use Windows x64, Git, npm, Node 24.24.0 and a disposable profile. Clone with git clone -c core.autocrlf=false -b roadmap/w0-w9 https://github.com/itsmesohit/founder-hub.git hub. Run from the clone. Check BUILD.md for Electron 45.8.3 and tool paths.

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
