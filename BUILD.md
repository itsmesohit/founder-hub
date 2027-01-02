# Checking a Windows delivery

Use `node buildtools/receipt.mjs release MANIFEST_SHA256 CERTIFICATE_SHA256` on Windows. Obtain both lowercase hex pins independently from the release reviewer. Use the SHA-256 of the signer certificate DER bytes. This checks the pinned manifest, installer bytes, reports, Authenticode trust, timestamp presence and publisher before use. The publisher check rejects development manifests and requires both windowsUpgrade and windowsRollback to be recorded as passed before signature checks. Keep independent evidence of those trials. A development installer should fail. Do not install on failure. Revert to the last separately verified distribution. This does not perform upgrade or rollback tests.

# Building the public development edition

## Recreate the toolchain

The build used x86-64 Linux with Node 24.24.0, Git, Python 3, 7-Zip, NSIS 3.11 Unicode and Electron 45.8.3. Use the three lockfiles and review dependency upgrades. The public build uses a reserved, non-routable origin for the optional signed-in import. Review app/core.cjs and worker/worker.mjs before adapting it to a different owner.

1. Install the pinned dependencies with the commands below. For the worker, keep the Windows x64 target even when building on Linux.
2. Download Electron 45.8.3 for Windows x64 from the official release. Verify the zip against electron/SHASUMS256.txt before extraction to electron/win. Keep the original electron.exe. For the headless test only, place the matching Linux x64 distribution in electron/linux.
3. Verify the official Node 26.15.1 Windows archive and win-x64/node.exe against node-windows-checks and put it at package/bin/node.exe. Use the LICENSE from that verified archive as Node-LICENSE.txt. Windows Node 24.24.0 lacks O_SYNC and cannot persist worker receipts. Keep Linux checks on 24.24.0. Install NSIS and put the Linux 7z plus 7z.so under deb/usr/lib/7zip for verify.py.
4. Keep the vendor license files in place. Run the commands from this root. The headless test uses a disposable profile, simulated key storage where needed, a loopback model and a headless Linux test process. Its test-only flags must stay out of production.

~~~sh
(cd src && npm ci --ignore-scripts)
(cd buildtools && npm ci --ignore-scripts)
(cd worker && npm ci --ignore-scripts --os=win32 --cpu=x64)
(cd src && node build.mjs && node_modules/.bin/tsc --noEmit)
node --test tests/*.mjs tests/local.cjs
node worker/self-check.mjs
~~~

Use the release instructions in README.md. Do not use development builds for live accounts.

## Installer evidence

Preserve earlier evidence under separate versioned archival folders. Stage the finished installer in a clean release directory. Run node buildtools/manifest.mjs then node buildtools/receipt.mjs release before packaging the delivery. A conflicting report stops generation. Run node --test tests/provenance.mjs for contradictory QA, mixed verification and changed payload. Publisher and pilot checks remain separate.

For 7-Zip builds exposing Uninstall.exe, run makensis -V2 -DREFERENCE_BUILD setup.nsi first and extract only Uninstall.exe to release/reference from release/reference-setup.exe. Build the candidate separately with makensis -V2 setup.nsi. verify.py compares the two generated uninstallers as well as every other payload. Do not distribute the reference build.

## Windows browser fixture suite

Use FOUNDER_BROWSER_LAB=1 for the combined browser and offline suite. FH_CHROMIUM may point at the trusted system Edge executable for the optional screenshot comparison. Run node --test --test-concurrency=3 tests/*.mjs tests/local.cjs from a disposable workspace. Leave FH_BROWSER_LAB unset for combined runs. The older standalone browser switch remains recognized for compatibility. The worker redacts every FH_ value, including short strings in a developer environment. Use dedicated fixture processes without any live credentials.

## Two-version recovery regression

Use a separate checkout of the trusted prior revision. Test [3.1.0](https://github.com/itsmesohit/founder-hub/tree/7c8af5ee0b8c3da5846b7b625852c19761027409), [3.1.1](https://github.com/itsmesohit/founder-hub/tree/07eb3b82eb232696b1488db2fc8484183c42fd20) and [3.1.2](https://github.com/itsmesohit/founder-hub/tree/58f2ca8326692626dd3c49a32431a9f69f109a58), one run per revision. Use the same locked build workflow, then set FOUNDER_PREVIOUS_APP to the absolute path of its app directory when running node --test tests/recovery.mjs in this checkout. The optional test executes the earlier reader and creates a fresh temporary SQLite profile, a file and one pending grant. It checks the upgrade, the downgrade refusal and the prior reader on the isolated rollback copy. Never point this variable at unreviewed code or a user data directory.


## Reproducing the 3.2.0 Linux results

Use the Linux worker dependencies in a separate checkout for these tests. Install all three lockfiles using npm ci --ignore-scripts. Use the Windows worker dependencies only in the Windows staging tree. Rebuild the dashboard before exercising the storage reader.

With a trusted system Chrome installation, set FOUNDER_BROWSER_LAB=1 and FH_CHROMIUM to the absolute browser executable path. The source delivery also includes linux-fixture-browser.cjs outside the project folder. In a Linux lab with a standalone Chromium, pass --import=../linux-fixture-browser.cjs to Node before --test. The helper redirects Playwright's Chrome channel to FH_CHROMIUM, checks the requested sandbox option and leaves explicit executables alone. Use it only with synthetic pages and the test process. Do not load it into the desktop or worker. Edge and the Windows installer require separate acceptance.

Run the previous-reader regression three times, with different FOUNDER_PREVIOUS_APP directories. For a focused check run `node --test --test-name-pattern="Prior release" tests/recovery.mjs`. A successful result must show the named test. Leaving the variable unset omits this optional check.
