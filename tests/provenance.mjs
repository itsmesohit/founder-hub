import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {generate,verify,verifyPublisher} from '../buildtools/receipt.mjs'
test('Release gate rejects contradictory QA, mixed verification and replaced payload',t=>{
 const dir=mkdtempSync(join(tmpdir(),'fh-release-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const put=(f,s)=>writeFileSync(join(dir,f),s)
 const exe='Founder-Hub-Local-Setup.exe',data='synthetic installer'
 const current='7717287c2f49b39da3ce10cc30a4305b53bb67101994059a4acbc01bf7939f44'
 const stale='5de63e9a01710b2cb81f405b5793592c240d21416aa4cea76cfd07eb702d638f'
 const manifest={version:'fixture',channel:'development',files:{['release/'+exe]:createHash('sha256').update(data).digest('hex')}}
 put(exe,data);put('manifest.json',JSON.stringify(manifest))
 generate(dir,manifest)
 const qa=readFileSync(join(dir,'QA.md')),verification=readFileSync(join(dir,'Verification.txt'))
 put('QA.md',stale);put('Verification.txt',current+' '+stale)
 assert.throws(()=>verify(dir),/QA.md/)
 assert.throws(()=>generate(dir,manifest),/QA.md/)
 put('QA.md',qa)
 assert.throws(()=>verify(dir),/Verification.txt/)
 put('Verification.txt',verification)
 generate(dir,manifest)
 assert.equal(JSON.parse(readFileSync(join(dir,'installer-receipt.json'))).sha256,manifest.files['release/'+exe])
 const pin=createHash('sha256').update(readFileSync(join(dir,'manifest.json'))).digest('hex')
 assert.throws(()=>verifyPublisher(dir,'0'.repeat(64),pin),/Wrong manifest/)
 assert.throws(()=>verifyPublisher(dir,pin,pin),/Development builds/)
 put(exe,'different');assert.throws(()=>verify(dir),/Installer/)
})

test('Publisher gate requires a signed candidate with both Windows recovery checks, even with matching bytes',t=>{
 const root=mkdtempSync(join(tmpdir(),'fh-status-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const exe='Founder-Hub-Local-Setup.exe'
 const hash=data=>createHash('sha256').update(data).digest('hex')
 const payload='fixture only'
 writeFileSync(join(root,exe),payload)
 const m={version:'3.1.2',channel:'signed-candidate',files:{['release/'+exe]:hash(payload)}}
 for(const [windowsUpgrade,windowsRollback] of [['pending','passed'],['passed','pending'],['passed',undefined],['passed','passed']]){
  const info={...m,windowsUpgrade,windowsRollback}
  const bytes=JSON.stringify(info)
  writeFileSync(join(root,'manifest.json'),bytes)
  generate(root,info)
  assert.match(readFileSync(join(root,'QA.md'),'utf8'),/release candidate/)
  const incomplete=windowsRollback!=='passed'||windowsUpgrade!=='passed'
  assert.throws(()=>verifyPublisher(root,hash(bytes),hash('fixture')),incomplete?/Windows acceptance incomplete/:
   process.platform==='win32'?/Publisher, signature or timestamp/:/requires Windows/)
 }
 assert.throws(()=>generate(root,{...m,channel:'preview'}),/Unknown distribution/)
})
