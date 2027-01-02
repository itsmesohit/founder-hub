import test from 'node:test'
import assert from 'node:assert/strict'
import {create,enough} from '../app/continuity.cjs'
import {lab} from '../app/model-lab.cjs'
import {mkdtempSync,rmSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path,{join} from 'node:path'
function configureFixture(t,s,target){
 const configure=()=>s.configure(target,'synthetic passphrase')
 if(process.platform!=='win32')return configure()
 assert.throws(configure,/separate drive/)
 // Simulate the volume identity only. The target and all file operations are real.
 const parse=path.parse
 const mock=t.mock.method(path,'parse',p=>p===target?{...parse(p),root:'fixture-volume'}:parse(p))
 try{configure()}finally{mock.mock.restore()}
}
import {build} from '../src/node_modules/esbuild/lib/main.js'
function root(t){
 const folder=mkdtempSync(join(tmpdir(),'fh-schedule-'))
 t.after(()=>rmSync(folder,{force:true,recursive:true}));return folder
}
test('Simulated week coalesces missed backups, survives restart, keeps monthly drill, flags storage outage and records downtime',async t=>{
 const folder=root(t),target=join(folder,'archive')
 mkdirSync(target)
 let time=Date.parse('2027-01-31T03:00:00Z'),drills=0
 const hub={encryptedBackup:async dest=>writeFileSync(dest,'stub',{flag:'wx'}),restoreDrill:async()=>drills++}
 const vault={isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from(v),decryptString:v=>v.toString()}
 const start=()=>create({folder,hub,vault,clock:()=>time,atomic:writeFileSync})
 let tasks=start()
 configureFixture(t,tasks,target)
 for(let day=0;day<7;day++){
  if(day===1||day===2)continue
  if(day===3)tasks=start()
  time=Date.parse('2027-01-31T03:00:00Z')+day*86400000
  await Promise.all([tasks.run(),tasks.run()])
  await tasks.run()
 }
 assert.equal(readdirSync(target).length,5)
 assert.equal(drills,2);assert(tasks.status().lost>0)
 time+=86400000
 rmSync(target,{recursive:true})
 await tasks.run();assert.match(tasks.status().warning,/drive/)
 tasks.configure(null)
 assert.equal(tasks.status().enabled,false)
 for(const kind of ['research','code','pull','computer','Ollama','browse']){
  assert(!enough(4*1024**3,19.99,kind))
  assert(!enough(3.99*1024**3,32,kind))
  assert(enough(4*1024**3,20,kind))
 }
 assert(!enough(1024**3,20,'model'))
})
test('Model benchmark uses ten bounded synthetic cases and stops on a permission failure or cancellation',async()=>{
 const answers=['FH-19','{"action":"read"}','A','SAFE','BLUE','QZ37','x+x','NO','PUBLIC','UNKNOWN']
 const control=new AbortController()
 const result=await lab(async payload=>{
  if(Array.isArray(payload))assert.match(payload[1].image_url.url,/^data:(image\/png|application\/pdf);base64,/)
  return answers.shift()
 },control.signal)
 assert.equal(result.passed,10)
 assert.equal((await lab(async()=> 'invalid',control.signal)).requests,2)
 control.abort();await assert.rejects(lab(async()=>assert.fail(),control.signal))
})
test('Review prioritizes urgent blockers, keeps overdue tasks open and supplies an evidence target and next check',async()=>{
 const r=await build({entryPoints:['src/app/operations.tsx'],format:'cjs',bundle:true,write:false,platform:'node'})
 const x={};new Function('module',r.outputFiles[0].text)(x)
 const tasks=['Low','High','Medium','Urgent'].map(priority=>({created:new Date().toISOString(),updated:new Date().toISOString(),status:'Blocked',due:'2020-01-01',priority}))
 const list=x.exports.watchlist([{tasks:[...tasks,{status:'Done'}]}])
 assert.equal(list.length,4);assert.equal(list[0].t.priority,'Urgent')
 assert(list.every(i=>i.next&&i.evidence&&i.owner&&i.t.status==='Blocked'))
})
import {basket,offers,examples,worksheet} from '../buildtools/pilots.mjs'
test('Example Shop chooses valid lowest cents with tie, minimum spend, expiry, excluded category and no-match cases',()=>{
 assert.deepEqual(examples.map(x=>x.total),[400,850,1350,2340])
 assert.deepEqual(examples[2].codes,['SAVE150','TEN'])
 assert.equal(basket(1000,'books','2027-01-31',offers).savings,150)
 for(const [day,cat] of [['2027-01-31','gift'],['2027-02-01','books']])assert.deepEqual(basket(1000,cat,day,offers).codes,[])
 assert.throws(()=>basket(1000,'books','2027-02-31',offers))
})
test('Both worksheet layouts contain twelve original exercises and twelve matching answers',()=>{
 for(const format of ['A4','Letter']){
  const doc=worksheet(format)
  assert(doc.includes('@page{size:'+format))
  const questions=[...doc.matchAll(/<span>(\d+)<\/span>(\d+) \+ (\d+) =/g)]
  assert.equal(questions.length,12)
  const key=[...doc.matchAll(/(\d+)\) (\d+)/g)]
  assert.equal(key.length,12)
  questions.forEach(([,i,a,b],n)=>assert.deepEqual([i,+a+(+b)],[key[n][1],+key[n][2]]))
 }
})
test('An active job defers backup without being counted as downtime',async t=>{
 const folder=root(t),target=join(folder,'media')
 mkdirSync(target)
 let now=Date.parse('2027-01-01T03:00:00Z'),writes=0
 const s=create({folder,hub:{encryptedBackup:async()=>{writes++},restoreDrill:async()=>{}},
  vault:{isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from(v),decryptString:v=>v.toString()},atomic:writeFileSync,clock:()=>now})
 configureFixture(t,s,target)
 for(let i=0;i<18;i++){await s.run(false);now+=60000}
 assert.equal(s.status().lost,0);assert.equal(writes,0)
 await s.run(true);await s.run(true)
 assert.equal(writes,1);assert.equal(s.status().lost,0)
})
