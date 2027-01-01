set -eu
node buildtools/pack.mjs > pack.log
cp electron/win/resources/app.asar .
export FH_DEV_NODE=$(command -v node)
# Stock Linux Electron permits fork(), which masks a release-only startup bug.
# Mirror the production launch restrictions on a disposable copy.
temp=$(mktemp -d "$PWD/.ui-XXXXXXXX")
trap 'rm -rf "$temp"' EXIT
cp -a electron/linux/. "$temp/linux"
export UI_BINARY="$temp/linux/electron"
node --input-type=module >ui.log <<'JS'
import assert from 'node:assert/strict'
import {flipFuses,FuseVersion,FuseV1Options as F,getCurrentFuseWire} from './buildtools/node_modules/@electron/fuses/dist/index.js'
const windows=await getCurrentFuseWire('electron/win/Founder Hub Local.exe')
const file=process.env.UI_BINARY
await flipFuses(file,{version:FuseVersion.V1,[F.RunAsNode]:false,[F.EnableNodeOptionsEnvironmentVariable]:false,[F.EnableNodeCliInspectArguments]:false,[F.EnableCookieEncryption]:true})
const linux=await getCurrentFuseWire(file)
for(const fuse of [F.RunAsNode,F.EnableNodeOptionsEnvironmentVariable,F.EnableNodeCliInspectArguments]){
 assert.equal(windows[fuse],48)
 assert.equal(linux[fuse],windows[fuse])
}
console.log('Release RunAsNode disabled on Windows build and Linux QA binary')
JS
status=0
timeout 210 "$UI_BINARY" --no-sandbox --disable-gpu --password-store=basic --ozone-platform=headless "$PWD/ui-test.cjs" >>ui.log 2>&1 || status=$?
if [ "$status" -eq 0 ]; then
  timeout 90 "$UI_BINARY" --no-sandbox --disable-gpu --password-store=basic --ozone-platform=headless "$PWD/tests/checked-ui.cjs" >>ui.log 2>&1 || status=$?
fi
grep -vE 'ERROR:|WARNING:|dbus|[Uu]dev|GPU|gio|portal' ui.log |tail -65
exit $status
