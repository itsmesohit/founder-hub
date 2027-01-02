import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm,readdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {randomUUID} from 'node:crypto'
const {QR,site,trust,safeEnv,policy,importPolicy,publicState,keyOK,idFor,bridgeOK,launchWorker}=createRequire(import.meta.url)('../app/core.cjs')
const role={name:'Marketing',model:'gpt-5.4-mini',format:'Responses',endpoint:'https://api.quickrouter.ai/v1/responses',secret:QR,tools:['research','computer']}
const original={business:'a',agents:[role],desktop:{enabled:false,maxSteps:8,imageId:''},routines:{},notifications:[],mcpServers:{},bloodImage:'',researchOrigins:[],repositories:{},browserOrigins:[],mailTo:[],workspace:'',workflows:{},apps:{},adapters:{}}
const serialize=o=>JSON.stringify(o)
test('imports a fresh Hub policy and separates business folders',()=>{
 const newRecord=importPolicy(serialize(original))
 assert.deepEqual(newRecord,original)
 assert.notEqual(idFor('a'),idFor('A'))
 assert.deepEqual(publicState(newRecord).roles[0].qr,true)
 assert.throws(()=>importPolicy(serialize(original),{...original,business:'b'}))
})
test('refresh preserves local restrictions, reviews and existing integrations',()=>{
 const old={...original,agents:[{...role,tools:['research']}],repositories:{app:{repo:'A/B'}},browserOrigins:['https://example.org']}
 const dest=importPolicy(serialize({...original,notifications:['Slack']}),old)
 assert.deepEqual(dest.agents[0].tools,['research'])
 assert.deepEqual(dest.notifications,[])
 assert.deepEqual(dest.repositories,old.repositories)
 assert.deepEqual(dest.browserOrigins,old.browserOrigins)
})
test('reject local paths, executable adapters and untrusted model destinations on import',()=>{
 for(const extra of [{routines:{run:{}}},{workspace:'C:/temp'},{business:'../B'},{business:''},{adapters:{x:'a.mjs'}},{notifications:['sms']},{agents:[role,role]}]){
  assert.throws(()=>importPolicy(serialize({...original,...extra})))
 }
 for(const endpoint of [site,'https://api.quickrouter.ai/v1/responses?t=1','https://api.quickrouter.ai.evil.invalid/v1/responses','https://api.quickrouter.ai@other.invalid/']){
  assert.throws(()=>policy(serialize({...original,agents:[{...role,endpoint}]})))
 }
 assert.throws(()=>policy('{"__proto__":{"business":"xyz"}}'))
})
test('request bridge separates check, claim, scope and supplied ops',()=>{
 const msg={id:1,business:'a',op:'ping',extra:{}}
 assert(bridgeOK(msg,'a','--check'))
 assert(!bridgeOK(msg,'b','--check'))
 assert(!bridgeOK({...msg,op:'next'},'a','--check'))
 assert(bridgeOK({...msg,op:'next'},'a','--once'))
 for(const extra of [{business:'x'},{op:'next'},[],null])assert(!bridgeOK({...msg,extra},'a','--once'))
})
test('login window origin checks',()=>{
 assert(trust(site));assert(trust('https://auth.openai.com/hello'))
 for(const u of ['file:///etc/passwd',site+'.example.org','javascript:alert(1)','http://chatgpt.com/','https://a@chatgpt.com/','https://chatgpt.com:8080/'])assert(!trust(u))
})
test('credentials never go in role profiles or inherited child env',()=>{
 assert.deepEqual(safeEnv({Path:'system',NODE_OPTIONS:'x',FH_KEY_QUICKROUTER:'secret',SYSTEMROOT:'Win',HOME:'Home',AWS_SECRET_ACCESS_KEY:'bad'}),{Path:'system',SYSTEMROOT:'Win',HOME:'Home'})
 assert.throws(()=>keyOK('PATH','x'))
 assert.throws(()=>keyOK('FH_WORKER_KEY','abc'))
 assert.equal(keyOK('FH_WORKER_KEY','b'.repeat(64)),'b'.repeat(64))
 assert.throws(()=>keyOK('FH_KEY_TEST','a\nb'))
})
async function cycle(t,mode,broken=false){
 const dir=await mkdtemp(join(tmpdir(),'Founder Hub connection '))
 t.after(()=>rm(dir,{force:true,recursive:true}))
 await writeFile(join(dir,'worker.json'),serialize({...original,agents:[{...role,tools:['write']}],workspace:dir}))
 const id=randomUUID(),ops=[],answers=[]
 const child=launchWorker(process.execPath,resolve('worker/desktop-child.mjs'),mode,dir,safeEnv())
 const timer=setTimeout(()=>child.kill(),12000)
 child.once('close',()=>clearTimeout(timer))
 child.on('message',m=>{
  assert(bridgeOK(m,'a',mode))
  ops.push(m.op)
  let data={ok:true}
  if(m.op==='next')data={job:{id,business:'a',agent:'Marketing',action:'write',params:{file:'note.txt',text:'test only'},attachments:[]}}
  if(m.op==='finish')answers.push(m.extra)
  child.send({id:m.id,data,error:broken&&m.op==='finish'})
 })
 const code=await new Promise((resolve,reject)=>{child.on('close',resolve);child.on('error',reject)})
 const files=await readdir(join(dir,'.founder-a'))
 return {code,ops,answers,files,id}
}
test('real worker child check cannot claim any work',async t=>{
 const r=await cycle(t,'--check');assert.equal(r.code,0);assert.deepEqual(r.ops,['ping'])
})
test('real worker child runs one synthetic job and waits for acknowledgement',async t=>{
 const r=await cycle(t,'--once');assert.equal(r.code,0);assert.deepEqual(r.ops,['ping','next','check','check','finish'])
 assert.equal(r.answers[0].blocked,false);assert.equal(r.answers[0].report,'Created note.txt');assert.deepEqual(r.files,[])
})
test('unacknowledged work keeps the local receipt and stops',async t=>{
 const r=await cycle(t,'--once',true);assert.equal(r.code,1);assert.deepEqual(r.files,['receipt-'+r.id+'.json'])
})

test('packaged worker launcher rejects unknown modes, relative runtimes and reserved variables',()=>{
 const entry=resolve('worker/desktop-child.mjs')
 const invoke=(runtime,mode,env)=>launchWorker(runtime,entry,mode,process.cwd(),env)
 assert.throws(()=>invoke('node','--check',{}),/runtime/)
 assert.throws(()=>invoke(process.execPath,'--eval',{}),/operation/)
 for(const key of ['FH_KEY_APICLAW','NODE_OPTIONS','ELECTRON_RUN_AS_NODE','NODE_CHANNEL_FD']){
  assert.throws(()=>invoke(process.execPath,'--check',{[key]:'invalid'}),/environment/)
 }
})

test('Local access summary intersects role grants, keys and scoped resources without revealing their values',()=>{
 const {accessReport}=createRequire(import.meta.url)('../app/core.cjs')
 const tools=['research','code','read','browse','routine','mcp','github','aws','inbox','write']
 const c={...original,agents:[{...role,tools:[...tools,'computer']}],workspace:'private-path',browserOrigins:['https://private.invalid'],repositories:{sensitive:{agents:['Different role']}},routines:{cmd:{agents:[role.name]}},mcpServers:{server:{agents:['Other role'],tools:['secret-tool']}}}
 const result=accessReport(c,role.name,tools.filter(t=>t!=='write'),['FH_KEY_SEARCH'])
 assert.match(result,/untested · Web search, Browser, File read, Local commands/)
 assert.match(result,/Code and tests needs repository/)
 assert.match(result,/MCP tools needs/)
 assert.match(result,/Disabled for this role · .*File creation/)
 assert.match(result,/Isolated desktop needs/)
 assert.doesNotMatch(result,/private|secret-tool|sensitive|FH_KEY|Other role/)
 assert.equal(accessReport(c,'Other role',tools,[]).includes('not found'),true)
})
test('Browser and social credentials cannot be routed to model endpoints',()=>{
 for(const secret of ['FH_KEY_BROWSER_PROFILE','FH_KEY_SOCIAL_ACCOUNT']){
  const item={...role,secret,endpoint:'https://example.test/response'}
  assert.throws(()=>policy(serialize({...original,agents:[item]})),/dedicated key/)
 }
})
test('Multi-engine readiness names only the selected missing service and leaves local-only plans keyless',()=>{
 const {accessReport,missingCredential}=createRequire(import.meta.url)('../app/core.cjs')
 const c={...original,agents:[{...role,tools:['research']}]}
 for(const [alias,reason] of [['FH_KEY_SEARCH','search_key'],['FH_KEY_TAVILY','tavily_key'],['FH_KEY_SERPER','serper_key'],['FH_KEY_REACH','reach_key']]){
  assert.equal(missingCredential({},[alias],false),reason)
  assert.equal(missingCredential({[alias]:'fake'},[alias],false),'')
  const r=accessReport(c,role.name,['research'],[alias])
  assert.match(r,/untested · Web search/)
  assert(!r.includes(alias))
 }
 assert.equal(missingCredential({},[],false),'')
 assert.equal(missingCredential({},[],true),'search_key')
 assert.equal(missingCredential({},['FH_KEY_PRIVATE_ALIAS'],false),'missing_key')
 assert.equal(missingCredential({FH_KEY_SEARCH:'ok'},['FH_KEY_SEARCH','FH_KEY_SERPER'],false),'serper_key')
})
