import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const {scope,evidence,testSearch}=createRequire(import.meta.url)('../app/evidence.cjs')
const role={name:'Growth',format:'Chat Completions',model:'fixture',endpoint:'https://example.test',tools:['research'],secret:'FH_KEY_APICLAW'}
test('A saved fake key, missing dependency or local permissions never establish authentication',()=>{
 const facts=evidence()
 const c={business:'a',agents:[role],browserOrigins:['https://example.invalid']}
 const rows=facts.rows(c,role,['FH_KEY_SEARCH'],{saved:true},null,'scope1',false)
 const search=rows.find(x=>x.action==='research'),view=rows.find(x=>x.action==='browse')
 assert.equal(rows[0].auth,'Unverified')
 assert.equal(search.setup,true);assert.equal(search.allowed,true)
 assert.equal(search.auth,'Unverified');assert.equal(search.status,'No evidence')
 assert.equal(view.allowed,false);assert.equal(view.setup,true)
 assert.doesNotMatch(JSON.stringify(rows),/example.invalid|FH_KEY|example.test/)
})
test('Configuration changes, replacement credentials, failures and expiry invalidate success evidence',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'proof-'));t.after(()=>fs.rmSync(root,{recursive:true}))
 let now=1000
 const provider={saved:true}
 const facts=evidence(()=>now),c={business:'a',agents:[role]},businessKey=path.join(root,'keys.bin')
 const fp=()=>scope(c,root,root)
 const rows=()=>facts.rows(c,role,['FH_KEY_SEARCH'],provider,{ipc:true},fp(),false)
 const record=(ok=true)=>facts.note(c,role.name,'research',fp(),ok)
 fs.writeFileSync(businessKey,'fake1')
 record();assert.equal(rows()[1].auth,'Request accepted')
 record(false);assert.equal(rows()[1].status,'Unconfirmed')
 record();fs.writeFileSync(businessKey,'fake2');assert.equal(rows()[1].auth,'Unverified')
 record();c.researchOrigins=['https://fixture.example'];assert.equal(rows()[1].status,'No evidence')
 record();now+=86400000;facts.expire();assert.equal(rows()[1].at,0)
 facts.note(c,role.name,'model',fp(),true)
 provider.outcome={at:now,result:'HTTP 401'}
 assert.equal(rows()[0].auth,'Recheck key')
})
test('Brave probe makes one fixed public query, no redirects, no automatic retry and no private response disclosure',async()=>{
 const abort=new AbortController(),sent=[]
 const request=async(url,o)=>{sent.push(url);assert.equal(o.redirect,'error');assert.equal(o.headers['X-Subscription-Token'],'dummy');return Response.json({web:{results:[{url:'https://example.com/'}]}})}
 await testSearch('dummy',abort.signal,request)
 assert.deepEqual(sent,['https://api.search.brave.com/res/v1/web/search?q=example.com&count=1'])
 let calls=0
 await assert.rejects(testSearch('dummy',abort.signal,async()=>{calls++;return new Response('secret',{status:403})}),e=>e.message.includes('403')&&!e.message.includes('secret'))
 assert.equal(calls,1)
})
test('Multi-engine plan proof never authenticates a specific provider or offers a missing Brave probe',()=>{
 const facts=evidence(),c={business:'fixture',agents:[role]}
 facts.note(c,role.name,'research','scope',true,'plan')
 const status=facts.rows(c,role,['FH_KEY_SERPER'],{},null,'scope',false).find(x=>x.action==='research')
 assert.equal(status.brave,false)
 assert.equal(status.account,'Serper')
 assert.equal(status.auth,'Verify individual sources')
})
test('A successful keyless plan records a result without claiming a Brave check or an authenticated account',()=>{
 const facts=evidence(),c={business:'test',agents:[role]}
 const read=()=>facts.rows(c,role,[],{},null,'version',false).find(x=>x.action==='research')
 assert.equal(read().setup,false)
 assert.match(read().next,/keyless/)
 facts.note(c,role.name,'research','version',true,'plan')
 const row=read()
 assert.equal(row.brave,false)
 assert.equal(row.status,'Operation returned')
 assert.equal(row.auth,'Verify individual sources')
 facts.note(c,role.name,'research','version',false,'plan')
 assert.equal(read().setup,false)
})
