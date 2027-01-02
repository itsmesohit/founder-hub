import test from 'node:test'
import assert from 'node:assert/strict'
import {session,guarded} from '../worker/guarded-browser.mjs'
import {saveArtifact,nativeCheck} from '../worker/native.mjs'
import {execute} from '../worker/desktop.mjs'
import {mkdtemp,writeFile,rm,readFile,realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
const origin='https://demo.example',url=origin+'/page'
const setup=async t=>{
 const cwd=await realpath(await mkdtemp(join(tmpdir(),'fh-boundary-')))
 t.after(()=>rm(cwd,{recursive:true,force:true}))
 return cwd
}
const verify=async()=>{}
test('Native boundary pins tool, path, arguments, memory, revocation and caps output and runtime',async t=>{
 const cwd=await setup(t), program=join(cwd,'FounderOperator.exe')
 await writeFile(program,'fixture')
 const cfg={program,cwd,args:['inventory'],network:'none',signerReviewed:true,sha256:createHash('sha256').update('fixture').digest('hex')}
 await nativeCheck(cfg,verify,4e9)
 await assert.rejects(nativeCheck(cfg,verify,1))
 for(const change of [{args:['shell']},{program:cwd+'/../FounderOperator.exe'},{signerReviewed:false},{network:'on'}])await assert.rejects(nativeCheck({...cfg,...change},verify,4e9))
 await assert.rejects(nativeCheck(cfg,async()=>{throw Error('revoked')},4e9))
 await writeFile(program,'changed')
 await assert.rejects(nativeCheck(cfg,verify,4e9))
 await assert.rejects(execute(process.execPath,['-e','setInterval(()=>{},100)'],{timeout:150}))
 await assert.rejects(execute(process.execPath,['-e','console.log("large")'],{max:1}))
 await assert.rejects(execute(process.execPath,['-e','setInterval(()=>{},100)'],{monitor:async()=>{throw Error('stop')},timeout:2500}))
})
test('Approved export is text only, collision-safe, local and cancellable',async t=>{
 const folder=await setup(t)
 const write=(name,b=Buffer.from('fixture'),v=verify)=>saveArtifact(folder,name,b,v)
 assert.match(await write('report.md'),/SHA-256/)
 for(const input of ['report.md','../report.md','nul.txt','data.exe'])await assert.rejects(write(input))
 for(const bad of [Buffer.from([255]),Buffer.alloc(65537),Buffer.from([0])])await assert.rejects(write('x.txt',bad))
 await assert.rejects(write('x.txt',Buffer.from('x'),async()=>{throw Error('stop')}))
 assert.equal(await readFile(join(folder,'report.md'),'utf8'),'fixture')
})
test('Two synthetic browser accounts have distinct cookies and no implicit public or cross-business state',()=>{
 const p={url,steps:[]},c={business:'b',browserOrigins:[origin],browserProfiles:{}}
 for(const account of ['A','B']){
  const secret='FH_KEY_BROWSER_'+account
  process.env[secret]='synthetic'+account
  c.browserProfiles[account]={origin,kind:'signed',account,secret,cookie:'sid',business:'b',agents:['QA'],expires:new Date(Date.now()+60000)}
  const params={...p,profile:account,account}
  const profile=session(params,c,'QA')
  assert.equal(profile.cookies[0].value,'synthetic'+account)
  assert.throws(()=>session(params,{...c,business:'other'},'QA'))
  assert.throws(()=>session({...params,account:'other'},c,'QA'))
  assert.throws(()=>session(params,c,'other'))
  delete process.env[secret]
  assert.throws(()=>session(params,c,'QA'))
 }
 assert.deepEqual(session(p,c,'QA').cookies,[])
})
test('Browser permits exact assertions, blocks popups, forms, redirects, authentication, writes, downloads and revoked sessions',async()=>{
 for(const event of ['ok','popup','download','redirect','form','post','login','revoked','assertion']){
  let route,handlers={},aborted=false
  const page={
   on:(k,h)=>handlers[k]=h,setDefaultTimeout(){},addInitScript(){},url:()=>url,title:()=> 'Demo',
   locator:s=>({count:()=>s.startsWith('input')?Number(event==='login'):1,waitFor(){},innerText:()=> 'ready',evaluate:()=>false}),
   goto:async()=>{
    if(event==='popup')handlers.page({close:async()=>{}})
    if(event==='download')handlers.download({cancel:async()=>{}})
    await route({request:()=>({url:()=>url,method:()=>event==='post'?'POST':'GET',redirectedFrom:()=>null,isNavigationRequest:()=>true}),
     abort:()=>{aborted=true},fetch:async()=>({headers:()=>({}),status:()=>event==='redirect'?302:200}),fulfill:()=>{}})
   }
  }
  const context={route:(_,h)=>route=h,routeWebSocket(){},newPage:()=>page,on:page.on}
  const task=guarded(context,{url,steps:[{op:event==='form'?'click':'assert',selector:'#page',value:event==='assertion'?'other':'ready'}]},{kind:'staging',origin,cookies:[]},async()=>{if(event==='revoked')throw Error('revoked')})
  if(event==='ok')assert.match(await task,/Demo/)
  else await assert.rejects(task)
  if(event==='post'||event==='redirect')assert(aborted)
 }
})
test('A signed browser profile expires between page load and the next read without retaining stale content',async()=>{
 let read=0,passes=0
 const spec={kind:'signed',cookies:[{name:'session',value:'fixture'}],origin,expires:Date.now()+600000}
 const page={on(){},setDefaultTimeout(){},addInitScript(){},url:()=>url,
  goto(){spec.expires=Date.now()-1},locator:()=>({count:()=>0,innerText:()=>{read++;return 'private'}})}
 const context={route(){},routeWebSocket(){},addCookies(){},newPage:()=>page,on(){}}
 await assert.rejects(guarded(context,{url,steps:[{op:'read',selector:'#text'}]},spec,async()=>{passes++}),/expired/)
 assert.equal(read,0);assert(passes>=2)
})
test('A human must handle sign-in routes including SPA fragments and encoded paths',()=>{
 const c={browserOrigins:[origin]}
 for(const route of ['/log-in','/%6cogin','/account?next=%2Fcheckout','/#/mfa','/login.html','/auth?token=x','/start?action=delete']){
  assert.throws(()=>session({url:origin+route,steps:[]},c,'QA'),/Account prompts/)
 }
 assert.equal(session({url,steps:[]},c,'QA').kind,'public')
})
test('Revocation while a locator is waiting stops the read itself',async()=>{
 let expired=false,reads=0
 const page={on(){},setDefaultTimeout(){},addInitScript(){},goto(){},url:()=>url,title:()=>'Demo',
  locator:s=>({count:()=>s.startsWith('input')?0:1,waitFor(){expired=true},innerText(){reads++;return 'private'}})}
 const context={route(){},routeWebSocket(){},newPage:()=>page,on(){}}
 await assert.rejects(guarded(context,{url,steps:[{op:'read',selector:'#text'}]},{kind:'public',origin,cookies:[]},async()=>{if(expired)throw Error('revoked')}),/revoked/)
 assert.equal(reads,0)
})
