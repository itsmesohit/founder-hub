import test from 'node:test'
import assert from 'node:assert/strict'
import {controller,overview,contact,once,compareRates,abandon} from '../buildtools/measurement-worker.mjs'
import {server,portal} from '../buildtools/private-review.mjs'
import {createHash} from 'node:crypto'
import {request} from 'node:https'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const people={A:{user:'Reviewer',role:'reviewer',companies:['bizA'],until:'2099-01-01',stepUpDigest:createHash('sha256').update('test').digest('hex')},B:{user:'Contributor',role:'contributor',companies:['bizB'],until:'2099-01-01'}}
const view={at:100000,companies:['bizA','bizB'].map(id=>({id,name:id,items:[{status:'Blocked',priority:'High',title:'Secret <label>'}]}))}
test('Private review enforces company, step-up, replay, role and device revocation, expiry and stale data',async t=>{
 const spentDir=mkdtempSync(join(tmpdir(),'review-test-'))
 t.after(()=>rmSync(spentDir,{recursive:true,force:true}))
 const devices=structuredClone(people)
 let now=view.at
 const launch=()=>portal({devices:()=>devices,snapshot:()=>({...view,companies:view.companies.map(c=>({...c,overview:{summary:"Private total",experiments:[]}}))}),clock:()=>now,spentDir})
 let review=launch()
 async function visit(peer,url='/',cookie='',post=''){
  const res={statusCode:200,setHeader(k,v){this[k]=v},end(s){this.body=s}}
  const req={socket:{authorized:true,getPeerCertificate:()=>({fingerprint256:peer}),remoteAddress:'127.0.0.1'},url,headers:{cookie},method:post?'POST':'GET',async *[Symbol.asyncIterator](){yield post}}
  await review(req,res)
  return res
 }
 const a=await visit('A'),b=await visit('B')
 const cookie=a['Set-Cookie'].split(';')[0]
 assert.match(a.body,/bizA/);assert.doesNotMatch(a.body,/bizB|Secret/)
 assert.match(b.body,/bizB/);assert.doesNotMatch(b.body,/form|bizA|Secret/)
 const args=['A','/review',cookie,'code=test&nonce='+a.body.match(/name="nonce" type="hidden" value="([^"]+)/)[1]]
 const detail=await visit(...args)
 assert.match(detail.body,/Secret &#60;label&#62;/)
 assert.doesNotMatch(detail.body,/Private total|Weekly results/)
 assert.equal((await visit(...args)).statusCode,403)
 assert.equal((await visit('B','/review',cookie)).statusCode,403)
 assert.equal((await visit('A','/approve',cookie,'ok')).statusCode,403)
 now+=125000
 assert.equal((await visit('A','/review',cookie)).statusCode,503)
 now+=200000
 assert.equal((await visit('A','/review',cookie)).statusCode,403)
 now=view.at;devices.A.companies=[]
 assert.equal((await visit('A')).statusCode,403)
 devices.A=structuredClone(people.A)
 review=launch()
 const again=await visit('A')
 assert.doesNotMatch(again.body,/form|Secret/)
 devices.A.companies='bizA'
 assert.equal((await visit('A')).statusCode,403)
 delete devices.B
 assert.equal((await visit('B')).statusCode,403)
 assert.throws(()=>server({host:'0.0.0.0'}))
})
test('Mutual TLS loopback server rejects a missing certificate and immediately revokes an enrolled test device',async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'fh-tls-'))
 let pool
 t.after(async()=>{
  if(pool?.listening)await new Promise(ok=>pool.close(ok))
  rmSync(cwd,{recursive:true,force:true})
 })
 const ssl=(...args)=>execFileSync('openssl',args,{cwd,stdio:['ignore','pipe','pipe']}).toString()
 ssl('req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=localhost','-keyout','key','-out','cert','-days','1','-addext','subjectAltName=IP:127.0.0.1')
 const fingerprint=ssl('x509','-in','cert','-noout','-fingerprint','-sha256').trim().split('=')[1]
 const host='127.0.0.1',cert=join(cwd,'cert'),key=join(cwd,'key'),devices=join(cwd,'devices'),snapshot=join(cwd,'snapshot')
 const metrics=structuredClone(view)
 metrics.companies.forEach((c,i)=>c.overview={summary:i?'Forbidden other data':'Revenue INR 560.00',files:3,members:2,roles:4,active:2,paused:false,experiments:[{end:'2026-01-07',result:'Measurement due'}]})
 writeFileSync(devices,JSON.stringify({[fingerprint]:{...people.A,portfolio:true}}));writeFileSync(snapshot,JSON.stringify({...metrics,at:Date.now()}))
 const s=server({host,cert,key,ca:cert,devices,snapshot,spentDir:cwd})
 await new Promise(ok=>s.listen(0,host,ok));t.after(()=>s.close())
 const get=auth=>new Promise((ok,fail)=>request({host,port:s.address().port,agent:false,ca:readFileSync(cert),...(auth?{cert:readFileSync(cert),key:readFileSync(key)}:{})},res=>{res.resume();ok(res.statusCode)}).on('error',fail).end())
 await assert.rejects(get(false))
 assert.equal(await get(true),200)
 if(process.env.FOUNDER_BROWSER_LAB==='1'||process.env.FH_BROWSER_LAB==='1'){
  const {chromium}=await import('../worker/node_modules/playwright/index.mjs')
  const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':'chrome',headless:true,chromiumSandbox:true})
  const origin='https://127.0.0.1:'+s.address().port
  try{
   const ctx=await browser.newContext({viewport:{width:360,height:740},ignoreHTTPSErrors:true,
    clientCertificates:[{origin,certPath:cert,keyPath:key}]})
   await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
   const page=await ctx.newPage()
   page.setDefaultTimeout(6000)
   await page.goto(origin)
   await page.getByRole('heading',{name:'bizA'}).waitFor()
   assert.doesNotMatch(await page.locator('body').innerText(),/bizB|Secret/)
   assert.doesNotMatch(await page.locator('body').innerText(),/Revenue|Forbidden other data/)
   await page.locator('[name=code]').fill('test')
   await page.getByRole('button',{name:'View titles'}).click()
   await page.getByText('Revenue INR 560.00').waitFor()
   const detail=await page.locator('body').innerText()
   assert.match(detail,/2 people · 4 roles · 3 files/)
   assert.match(detail,/Measurement due/)
   assert.doesNotMatch(detail,/Forbidden other data|bizB/)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360)
   await page.getByRole('button',{name:'End device session'}).click()
   await page.getByText('Session closed.',{exact:false}).waitFor()
   assert.equal((await ctx.cookies()).length,0)
   console.log('MOBILE UI PASS · 360px, mutual TLS, protected business totals, private scope and logout')
   // Browser workers require a trusted origin. Serve only the public shell files on ephemeral localhost.
   const {createServer}=await import('node:http')
   const assets=portal({devices:()=>people,snapshot:()=>{throw Error('No snapshots in this fixture')}})
   const shell=createServer((req,res)=>{
    if(req.url==='/'){
     res.setHeader('Content-Type','text/html')
     res.end('<button id="leave" data-ttl="90000"></button><script src="/app.js"></script>')
    }else if(['/app.js','/worker.js'].includes(req.url)){
     void assets({socket:{authorized:true,getPeerCertificate:()=>({fingerprint256:'A'}),remoteAddress:host},url:req.url,method:'GET'},res)
    }else{res.statusCode=404;res.end()}
   })
   await new Promise(ok=>shell.listen(0,host,ok))
   try{
    const lab=await browser.newContext(),screen=await lab.newPage()
    screen.setDefaultTimeout(6000)
    const path='http://127.0.0.1:'+shell.address().port
    await screen.goto(path)
    await screen.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await lab.setOffline(true)
    await screen.goto(path+'/review')
    await screen.getByText('Offline.',{exact:false}).waitFor()
    assert.deepEqual(await screen.evaluate(()=>caches.keys()),[])
    console.log('OFFLINE UI PASS · isolated loopback shell, no cached pages')
   }finally{shell.close();shell.closeAllConnections()}
  }finally{await browser.close()}
 }
 writeFileSync(devices,'{}')
 assert.equal(await get(true),403)
 const jobs=join(cwd,'jobs'),database=join(cwd,'checks.sqlite')
 const config={host,key,cert,ca:cert,devices,jobs,database}
 const policy={companies:['demo'],until:'2099-01-01',drain:false}
 const set=value=>writeFileSync(devices,JSON.stringify(value?{[fingerprint]:value}:{}))
 const task=(id,business='demo')=>({operation:'compareRates',id,business,counts:[8,200,9,200],private:'never transmitted'})
 writeFileSync(jobs,JSON.stringify([task('unrelated','another'),task('first'),task('second'),task('third')]))
 let now=Date.now()
 const start=async()=>{
  const service=controller(config,()=>now)
  await new Promise(resolve=>service.listen(0,host,resolve))
  config.port=service.address().port
  return service
 }
 pool=await start()
 await assert.rejects(once(config),/denied/)
 set(policy)
 const first=await once(config)
 assert.equal(first.id,'first')
 assert.equal(overview(config,now).jobs[0].receipt,first.receipt)
 await new Promise(resolve=>pool.close(resolve))
 pool=await start()
 now+=31000
 assert.equal(overview(config,now).devices[0].state,'stale')
 await assert.rejects(contact(config,'/claim'),/denied/)
 await contact(config,'/heartbeat',{cores:4,freeMiB:512})
 const second=await contact(config,'/claim')
 assert.equal(second.job.id,'second')
 assert.equal(second.job.private,undefined)
 assert.deepEqual(await contact(config,'/claim'),{hold:true})
 const proof={id:'second',lease:second.lease,result:compareRates(second.job)}
 await assert.rejects(contact(config,'/finish',{...proof,result:{targetMet:false}}),/denied/)
 set({...policy,drain:true})
 assert.equal(overview(config,now).devices[0].state,'draining')
 await assert.rejects(contact(config,'/claim'),/denied/)
 assert.ok((await contact(config,'/finish',proof)).receipt)
 await assert.rejects(contact(config,'/finish',proof),/denied/)
 set(policy)
 const third=await contact(config,'/claim')
 set(null)
 await assert.rejects(contact(config,'/finish',{id:'third',lease:third.lease,result:compareRates(third.job)}),/denied/)
 assert.equal(overview(config,now).devices[0].state,'revoked')
 assert.equal(overview(config,now+61000).jobs.find(j=>j.id==='third').state,'reconcile')
 assert.equal(overview(config,now).jobs.length,3)
 assert.throws(()=>abandon(config,'third',now))
 now+=61000
 abandon(config,'third',now)
 assert.equal(overview(config,now).jobs.find(j=>j.id==='third').state,'abandoned')
 set(policy)
 assert.deepEqual(await once(config),{idle:true,hold:false})
 assert.throws(()=>abandon(config,'third',now))
 console.log('MEASUREMENT PASS · mutual TLS, outbound claim, restart, stale, drain, revocation and no replay')

})
test('Title requests recheck enrollment and snapshot even during a slow POST and across concurrent requests',async t=>{
 const spentDir=mkdtempSync(join(tmpdir(),'fh-revoke-'))
 t.after(()=>rmSync(spentDir,{recursive:true,force:true}))
 const devices=structuredClone(people),live=structuredClone(view)
 const handler=portal({devices:()=>devices,snapshot:()=>live,clock:()=>live.at,spentDir})
 async function req(cookie,nonce,interrupt){
  const res={statusCode:200,setHeader(k,v){this[k]=v},end(s){this.body=s}}
  await handler({socket:{authorized:true,remoteAddress:'127.0.0.1',getPeerCertificate:()=>({fingerprint256:'A'})},
   url:cookie?'/review':'/',headers:{cookie},method:cookie?'POST':'GET',async *[Symbol.asyncIterator](){
    yield 'code=test&nonce='
    interrupt?.()
    yield nonce
   }},res)
  return res
 }
 async function prepare(){
  const res=await req()
  const cookie=res['Set-Cookie'].split(';')[0],nonce=res.body.match(/name="nonce" type="hidden" value="([^"]+)/)[1]
  return interrupt=>req(cookie,nonce,interrupt)
 }
 assert.equal((await (await prepare())(()=>{delete devices.A})).statusCode,403)
 devices.A=structuredClone(people.A)
 assert.equal((await (await prepare())(()=>{live.companies[0].items[0].title='Other title'})).statusCode,403)
 const a=await prepare(),b=await prepare()
 const results=await Promise.all([a(),b()])
 assert.deepEqual(results.map(r=>r.statusCode).sort(),[200,403])
 assert.equal(results.filter(r=>r.body.includes('Other title')).length,1)
})

import {readdirSync} from 'node:fs'
test('A stepped-up reviewer may leave one scoped advisory note. Replays cannot add another note',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'fh-note-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const devices=structuredClone(people)
 devices.A.feedback=true
 const state=structuredClone(view)
 Object.assign(state.companies[0].items[0],{id:'task1',updated:'r1'})
 const issue=portal({spentDir:dir,feedbackDir:dir,devices:()=>devices,snapshot:()=>state,clock:()=>state.at})
 let cookie=''
 async function visit(post=''){
  const res={statusCode:200,setHeader(k,v){this[k]=v},end(s){this.body=s}}
  await issue({socket:{authorized:true,getPeerCertificate:()=>({fingerprint256:'A'}),remoteAddress:'127.0.0.1'},url:post?'/review':'/',headers:{cookie},method:post?'POST':'GET',async *[Symbol.asyncIterator](){yield post}},res)
  return res
 }
 const home=await visit()
 cookie=home['Set-Cookie'].split(';')[0]
 const nonce=r=>r.body.match(/name="nonce" type="hidden" value="([^"]+)/)[1]
 const detail=await visit('code=test&nonce='+nonce(home))
 const choice=detail.body.match(/option value="([^"]+)/)[1]
 const form='nonce='+nonce(detail)+'&choice='+choice+'&note=Please+check'
 assert.match((await visit(form)).body,/Note queued/)
 assert.equal((await visit(form)).statusCode,403)
 const entries=readdirSync(dir).filter(f=>f.endsWith('.json'))
 assert.equal(entries.length,1)
 const file=JSON.parse(readFileSync(join(dir,entries[0])))
 assert.equal(file.task,'task1');assert.equal(file.business,'bizA');assert.equal(file.by,'Reviewer')
 assert.equal(file.text,'Please check');assert(!file.action)
})


test('Mobile shell contains no private data, checks enrollment, clears all device sessions and refuses replay',async()=>{
 const devices=structuredClone(people)
 const handle=portal({devices:()=>devices,snapshot:()=>view,clock:()=>view.at})
 async function visit(url,cookie='',nonce=''){
  const res={statusCode:200,setHeader(k,v){this[k]=v},end(body){this.body=body}}
  await handle({socket:{authorized:true,getPeerCertificate:()=>({fingerprint256:'A'}),remoteAddress:'127.0.0.1'},url,method:nonce?'POST':'GET',headers:{cookie,'x-review-logout':nonce}},res)
  return res
 }
 const home=await visit('/'),other=await visit('/')
 const cookie=home['Set-Cookie'].split(';')[0],nonce=home.body.match(/data-nonce="([^"]+)"/)[1]
 assert.equal(JSON.parse((await visit('/review.webmanifest')).body).display,'standalone')
 for(const path of ['/review.webmanifest','/mark.svg','/app.js','/review.css','/worker.js']){
  const res=await visit(path)
  assert.equal(res.statusCode,200)
  assert.match(res['Cache-Control'],/no-store/)
  assert.doesNotMatch(res.body,/bizA|Secret|Reviewer|__Host-fh|localStorage|caches\.|indexedDB/)
 }
 assert.equal((await visit('/logout',cookie,'invalid')).statusCode,403)
 assert.equal((await visit('/review',cookie)).statusCode,200)
 assert.match((await visit('/logout',cookie,nonce))['Set-Cookie'],/Max-Age=0/)
 assert.equal((await visit('/review',other['Set-Cookie'])).statusCode,403)
 assert.equal((await visit('/logout',cookie,nonce)).statusCode,403)
 delete devices.A
 assert.equal((await visit('/worker.js')).statusCode,403)
})

test('Mobile team filters, draft preservation, and removing a waiting job at 360px',{skip:process.env.FOUNDER_BROWSER_LAB!=='1'&&process.env.FH_BROWSER_LAB!=='1'},async()=>{
 const {chromium}=await import('../worker/node_modules/playwright/index.mjs')
 const b=await chromium.launch({channel:process.platform==='win32'?'msedge':'chrome',headless:true,chromiumSandbox:true})
 try{
  const page=await b.newPage({viewport:{width:360,height:740},serviceWorkers:'block'})
  page.setDefaultTimeout(4000)
  const base='http://127.0.0.1:35001',jobs=[{title:'Research',agent:'Engineer',operation:'model',created:new Date().toISOString(),id:'r1',removable:true}]
  const tasks=['Blocked','Done'].map((status,i)=>({status,title:'Task '+i,id:String(i),assignee:'Engineer',comments:[]}))
  let post,get=0
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin!==base)return route.abort()
   if(url.pathname==='/api'){
    if(req.method()==='POST'){post={...req.postDataJSON(),token:req.headers()['x-team']};jobs.pop();return route.fulfill({json:{}})}
    return route.fulfill({json:{view:[{id:'a',name:'Demo',jobs,assignees:['Founder'],tasks,rev:1}],token:'t'+(++get),role:'operator'}})
   }
   if(['/','/team.js'].includes(url.pathname))return route.fulfill({path:new URL('../app/'+(url.pathname==='/'?'team.html':'team.js'),import.meta.url).pathname})
   return route.abort()
  })
  await page.goto(base)
  await page.getByLabel('Filter tasks').selectOption({label:'Needs attention'})
  await page.getByText('Task 0',{exact:false}).click()
  const note=page.locator('textarea:visible')
  await note.fill('Preserve this')
  page.on('dialog',d=>d.accept())
  const rendered=await page.locator('article').elementHandle()
  await page.getByText('Refresh',{exact:true}).click()
  await (await rendered).waitForElementState('hidden')
  await page.waitForFunction(()=>document.querySelector('details[open] textarea')?.value==='Preserve this'&&document.activeElement.tagName!=='TEXTAREA')
  await page.getByText('Remove from queue').click()
  await page.getByText('Worker activity').waitFor({state:'detached'})
  assert.deepEqual(post,{op:'unqueue',business:'a',rev:1,job:'r1',token:'t2'})
  assert.equal(await note.inputValue(),'Preserve this')
  assert.equal(await page.locator('details:visible').count(),1)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360)
 }finally{await b.close()}
})
