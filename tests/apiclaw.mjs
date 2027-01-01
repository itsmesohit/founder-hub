import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openAccount,checkScope,MODEL,KEY,URL} from '../app/apiclaw.cjs'
import {policy,bridgeOK} from '../app/core.cjs'
const secret='synthetic-test-only'
const safe={isEncryptionAvailable:()=>true,encryptString:value=>Buffer.from(value).reverse(),decryptString:value=>Buffer.from(value).reverse().toString()}
const reply=text=>Response.json({choices:[{message:{content:text}}]})
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'claw-local-test-'))
 const env={time:Date.parse('2027-01-01T23:59:59.000Z'),calls:[],response:()=>reply('ok')}
 const open=()=>openAccount(dir,safe,{clock:()=>env.time,request:async(url,options)=>{
  env.calls.push({url,...options})
  return env.response()
 }})
 env.account=open()
 env.restart=()=>{env.account.close();env.account=open()}
 t.after(()=>{env.account.close();rmSync(dir,{recursive:true,force:true})})
 return env
}
test('APIClaw uses the supplied Chat Completions route, body and key. Key never enters reports or state',async t=>{
 const e=setup(t),a=e.account
 await assert.rejects(a.send(MODEL,'x'))
 assert.throws(()=>a.save('your_api_key'))
 a.save(secret)
 assert.equal(e.calls.length,0)
 e.response=()=>reply('secret '+secret)
 assert.equal(await a.send(MODEL,'Hello, how are you?'),'secret [redacted]')
 const r=e.calls[0]
 assert.equal(r.url,'https://apiclaw.biz/chat/completions')
 assert.equal(r.method,'POST');assert.equal(r.redirect,'error')
 assert.equal(r.headers.authorization,'Bearer '+secret)
 assert.deepEqual(JSON.parse(r.body),{model:'claude-opus-5-6',messages:[{role:'user',content:'Hello, how are you?'}]})
 assert(!JSON.stringify(a.state()).includes(secret))
 a.forget();await assert.rejects(a.send(MODEL,'x'))
 assert.equal(a.state().used,1)
})
test('Shared 1,000 request cap survives restarts and key replacement and resets at UTC midnight',async t=>{
 const e=setup(t)
 e.account.save(secret)
 assert.throws(()=>e.account.setLimit(1001))
 assert.throws(()=>e.account.setLimit(1.1))
 for(let i=0;i<1000;i++)await e.account.send('model-'+i%3,'test')
 e.restart();e.account.save('replacement-dummy')
 assert.equal(e.account.state().left,0)
 await assert.rejects(e.account.send(MODEL,'blocked'),/limit/)
 assert.equal(e.calls.length,1000)
 e.time+=1000
 assert.equal(e.account.state().left,1000)
 assert.equal(await e.account.send(MODEL,'test'),'ok')
 assert.equal(e.account.state().day,'2027-01-02')
 e.account.setLimit(0);await assert.rejects(e.account.send(MODEL,'blocked'))
 assert.equal(e.calls.length,1001)
})
test('Failures consume one slot, no retry or error body disclosure, 429 holds across restart',async t=>{
 const e=setup(t)
 e.time-=3600000;e.account.save(secret)
 e.response=()=>new Response(secret,{status:401})
 await assert.rejects(e.account.send(MODEL,'x'),err=>err.message.includes('401')&&!err.message.includes(secret))
 e.response=()=>new Response('',{status:429,headers:{'retry-after':'90'}})
 await assert.rejects(e.account.send(MODEL,'x'),/429/)
 e.restart();await assert.rejects(e.account.send(MODEL,'x'),/paused/)
 assert.equal(e.calls.length,2);e.time+=90000
 e.response=()=>{throw Error(secret)}
 await assert.rejects(e.account.send(MODEL,'x'),/connection/)
 assert.equal(e.account.state().used,3)
})
test('Only an authorized author or reviewer can use the shared key. Attachments must be inline',async t=>{
 const agent={name:'Dev',model:MODEL,format:'Chat Completions',endpoint:URL,secret:KEY,tools:['code']}
 const reviewer={...agent,name:'Review',agent:'Review',tools:['review']}
 const c={business:'alpha',agents:[agent,reviewer]}
 const job={...agent,agent:'Dev',action:'code',business:c.business,id:'j1',reviewer}
 const p={agent:'Dev',model:MODEL,job:'j1'}
 checkScope(job,c,p);checkScope(job,c,{...p,agent:'Review'})
 for(const extra of [{agent:'Other'},{model:'unknown'},{job:'j2'}])assert.throws(()=>checkScope(job,c,{...p,...extra}))
 assert.throws(()=>checkScope(job,{...c,business:'beta'},p))
 assert.throws(()=>policy(JSON.stringify({...c,agents:[{...agent,endpoint:'https://example.test/'}]})))
 assert.throws(()=>policy(JSON.stringify({...c,apps:{alpha:{key:KEY}}})))
 assert.equal(bridgeOK({business:'alpha',op:'claw',id:1,extra:p},'alpha','--check'),false)
 const e=setup(t);e.account.save(secret)
 await assert.rejects(e.account.send(MODEL,[{type:'text',text:'test'},{type:'image_url',image_url:{url:'https://example.test'}}]))
 assert.equal(e.account.state().used,0)
})
test('Last API outcome is status-only, survives restart and clears after 24 hours or key change',async t=>{
 const e=setup(t);e.account.save(secret)
 assert.equal(e.account.state().outcome,undefined)
 await e.account.send(MODEL,'private query')
 e.restart()
 const state=e.account.state()
 assert.equal(state.outcome.result,'Response received')
 assert(!JSON.stringify(state).includes('private query'))
 e.time+=86400000;e.account.expire()
 assert(!e.account.state().outcome)
 e.response=()=>new Response(secret,{status:401})
 await assert.rejects(()=>e.account.send(MODEL,'private'))
 assert.equal(e.account.state().outcome.result,'HTTP 401')
 e.account.save('replacement-testing');assert(!e.account.state().outcome)
})
