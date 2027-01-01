# Building the public development edition

## Recreate the toolchain

The build used x86-64 Linux with Node 24.24.0, Git, Python 3, 7-Zip, NSIS 3.11 Unicode and Electron 45.8.3. Use the three lockfiles and review dependency upgrades. The public build uses a reserved, non-routable origin for the optional signed-in import. Review app/core.cjs and worker/worker.mjs before adapting it to a different owner.

1. Install the pinned dependencies with the commands below. For the worker, keep the Windows x64 target even when building on Linux.
2. Download Electron 45.8.3 for Windows x64 from the official release. Verify the zip against electron/SHASUMS256.txt before extraction to electron/win. Keep the original electron.exe. For the headless test only, place the matching Linux x64 distribution in electron/linux.
3. Verify the official Node 24.24.0 win-x64/node.exe against node-checks and put it at package/bin/node.exe. Keep the supplied Node license. Install NSIS and put the Linux 7z plus 7z.so under deb/usr/lib/7zip for verify.py.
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

## Reproduce a Windows development build

From the repository root, with the pinned distributions in place, execute the following on a disposable Linux x64 builder. No production signing credentials are needed for these development checks.

~~~sh
set -eu
node buildtools/manifest.mjs --check
bash check-ui.sh
ulimit -c 0
FOUNDER_DESKTOP_CRASH_TEST=1 node --test --test-reporter=spec tests/crash-test.mjs
mkdir -p release
makensis -V3 setup.nsi
python3 verify.py release/Founder-Hub-Local-Setup.exe
node buildtools/manifest.mjs
~~~

Set NSISDIR to the directory containing the matching NSIS includes, plugins and stubs. The verifier uses deb/usr/lib/7zip/7z and the matching 7z.so. Keep the original Electron executable for the packager. The application archive, production fuses and embedded integrity record are prepared by buildtools/pack.mjs during the UI test. Never repurpose the disposable headless test flags to launch a user session.

The public regression suite omits private prior-release snapshots, the personalized acceptance tracker and the old business-specific research record. The controller, worker and new operations tests are included. The public package has example profiles and a placeholder online import host. Local import and the local dashboard work independently. Check third-party distribution terms, verify sources and use a trusted publisher certificate before production distribution. Never check signing inputs into version control.
