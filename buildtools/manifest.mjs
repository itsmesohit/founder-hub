import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const read=f=>JSON.parse(readFileSync(f))
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const {version}=read('app/package.json')
const locks=read('buildtools/locks.json')
for(const folder of ['src','worker','buildtools']){
 const p=folder+'/package-lock.json'
 assert.equal(hash(p),locks[p],'Unreviewed lockfile '+p)
 const lock=read(p),pkg=read(folder+'/package.json')
 for(const group of ['dependencies','devDependencies','optionalDependencies'])assert.deepEqual(lock.packages[''][group],pkg[group])
 for(const [key,dep] of Object.entries(lock.packages))if(key){
  assert.ok(dep.integrity&&/^sha(512|256)-/.test(dep.integrity),'Review dependency integrity '+key)
  assert.ok(dep.resolved.startsWith('https://registry.npmjs.org/'),'Review dependency origin '+key)
 }
}
console.log('Reviewed lockfiles match all 3 manifests')
if(process.argv.includes('--check'))process.exit(0)
const windowsPin=readFileSync('node-windows-checks','utf8').split(/\r?\n/).find(line=>line.endsWith('  win-x64/node.exe'))
assert.equal(hash('package/bin/node.exe'),windowsPin?.split(' ')[0],'Wrong Windows runtime')
const files={...locks}
for(const f of ['electron/win/Founder Hub Local.exe','release/Founder-Hub-Local-Setup.exe','electron/win/resources/app.asar','package/bin/node.exe'])files[f]=hash(f)
writeFileSync('release/manifest.json',JSON.stringify({version,files,channel:'development',windowsUpgrade:'pending',windowsRollback:'pending'},null,2)+'\n')
console.log('Development manifest SHA256',hash('release/manifest.json'))
import {generate} from './receipt.mjs'
generate('release',read('release/manifest.json'))
