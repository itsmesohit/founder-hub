import test from 'node:test'
import assert from 'node:assert/strict'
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
 const launch=()=>portal({devices:()=>devices,snapshot:()=>view,clock:()=>now,spentDir})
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
 assert.match((await visit(...args)).body,/Secret &#60;label&#62;/)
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
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const ssl=(...args)=>execFileSync('openssl',args,{cwd,stdio:['ignore','pipe','pipe']}).toString()
 ssl('req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=localhost','-keyout','key','-out','cert','-days','1','-addext','subjectAltName=IP:127.0.0.1')
 const fingerprint=ssl('x509','-in','cert','-noout','-fingerprint','-sha256').trim().split('=')[1]
 const host='127.0.0.1',cert=join(cwd,'cert'),key=join(cwd,'key'),devices=join(cwd,'devices'),snapshot=join(cwd,'snapshot')
 writeFileSync(devices,JSON.stringify({[fingerprint]:people.A}));writeFileSync(snapshot,JSON.stringify({...view,at:Date.now()}))
 const s=server({host,cert,key,ca:cert,devices,snapshot})
 await new Promise(ok=>s.listen(0,host,ok));t.after(()=>s.close())
 const get=auth=>new Promise((ok,fail)=>request({host,port:s.address().port,agent:false,ca:readFileSync(cert),...(auth?{cert:readFileSync(cert),key:readFileSync(key)}:{})},res=>{res.resume();ok(res.statusCode)}).on('error',fail).end())
 await assert.rejects(get(false))
 assert.equal(await get(true),200)
 writeFileSync(devices,'{}')
 assert.equal(await get(true),403)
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

