import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {request} from 'node:https'
import {createServer} from 'node:net'
import {once} from 'node:events'
import service from '../app/conversations.cjs'
import analytics from '../app/google-read.cjs'
import portal from '../app/team.cjs'
test('Channel adapters reject altered signatures and route replies to the enrolled chat only',async()=>{
 const secret='temporary-fixture-token'
 const now=Date.now(),ts=String(Math.floor(now/1000))
 const v={FH_KEY_SLACK_SIGN:secret,FH_KEY_TELEGRAM_HOOK:secret,FH_KEY_WHATSAPP_SIGN:secret,FH_KEY_TELEGRAM:'1234:fake',FH_KEY_SLACK:'test',FH_KEY_WHATSAPP:'test',FH_TELEGRAM_CHAT:'54',FH_SLACK_CHANNEL:'C1',FH_WHATSAPP_TO:'1234567',FH_WHATSAPP_PHONE_ID:'12',FH_WHATSAPP_VERSION:'v25.0'}
 const mac=s=>createHmac('sha256',secret).update(s).digest('hex')
 const slack=JSON.stringify({event_id:'e',event:{type:'message',user:'u',channel:'C1',text:'Hi',ts}})
 const wa=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'12'},messages:[{id:'a',timestamp:ts,type:'text',from:v.FH_WHATSAPP_TO,text:{body:'Hello'}}]}}]}]})
 const cases=[
 ['Slack',{'x-slack-request-timestamp':ts,'x-slack-signature':'v0='+mac('v0:'+ts+':'+slack)},slack],
 ['WhatsApp',{'x-hub-signature-256':'sha256='+mac(wa)},wa],
 ['Telegram',{'x-telegram-bot-api-secret-token':secret},JSON.stringify({update_id:1,message:{message_id:2,text:'Good morning',chat:{id:54}}})]]
 for(const [name,h,body] of cases){
  assert.throws(()=>service.parse(name,{},body,v))
  if(name!=='Telegram')assert.throws(()=>service.parse(name,h,body+' ',v))
  const [m]=service.parse(name,h,body,v)
  let calls=0
  const post=async(url,opt)=>{
   calls++
   assert.equal(opt.redirect,'error')
   assert.equal(new URL(url).protocol,'https:')
   return Response.json({ok:true,channel:'C1',ts:'123',result:{chat:{id:54},message_id:123},messages:[{id:'123'}]})
  }
  assert.equal(await service.reply(m,'One response',v,post),'123')
  await assert.rejects(service.reply(m,'No proof',v,async()=>Response.json({ok:true})),/receipt/)
  await assert.rejects(service.reply({...m,recipient:'unknown'},'Second',v,post))
  assert.equal(calls,1)
 }
})
test('Google service credentials stay isolated and incomplete responses do not create zero revenue',async()=>{
 const keys={FH_KEY_ANALYTICS:'1',FH_KEY_ADSENSE:'2',FH_KEY_CONSOLE:'3'}
 for(const [source,resource,key,body] of [
 ['Analytics','1234','1',{rows:[{metricValues:[1,2,3,4,5].map(value=>({value}))}]}],
 ['AdSense','pub-123456789123','2',{totals:{cells:[1,2,3].map(value=>({value}))}}],
 ['Search Console','sc-domain:example.invalid','3',{rows:[{clicks:5,impressions:100,ctr:0.05,position:1}]}]]){
  const p={source,resource,start:'2025-01-01',end:'2025-01-07'}
  const r=await analytics.totals(p,keys,async(url,opt)=>{
   assert(new URL(url).hostname.endsWith('.googleapis.com'))
   assert.equal(opt.headers.Authorization,'Bearer '+key)
   return Response.json(body)
  })
  assert.equal(r.source,source)
  await assert.rejects(analytics.totals(p,keys,async()=>Response.json({})))
 }
})
test('Private team server uses device authentication, single use changes, local-only addresses and immediate revocation',async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'fh-team-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const ssl=(...args)=>execFileSync('openssl',args,{cwd,stdio:['ignore','pipe','pipe']}).toString()
 ssl('req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=localhost','-keyout','key','-out','cert','-days','1','-addext','subjectAltName=IP:127.0.0.1')
 const fingerprint=ssl('x509','-in','cert','-noout','-fingerprint','-sha256').trim().split('=')[1]
 const host='127.0.0.1',cert=join(cwd,'cert'),key=join(cwd,'key'),devices=join(cwd,'devices')
 writeFileSync(devices,JSON.stringify({[fingerprint]:{user:'Test',role:'operator',companies:['a'],until:'2099-01-01'}}))
 const probe=createServer().listen(0,host)
 await once(probe,'listening');const {port}=probe.address();await new Promise(ok=>probe.close(ok))
 let n=0
 const api={ready:()=>true,view:async()=>[],change:async()=>{n++;return {ok:true}}}
 assert.throws(()=>portal.team({host:'0.0.0.0',port},api))
 const server=portal.team({host,port,cert,key,ca:cert,devices},api).listen(port,host)
 await once(server,'listening');t.after(()=>server.close())
 const visit=(token,auth=true,path='/api')=>new Promise((ok,fail)=>{
  const q=request({host,port,path,agent:false,ca:readFileSync(cert),...(auth?{cert:readFileSync(cert),key:readFileSync(key)}:{}),method:token?'POST':'GET',headers:{'x-team':token||'1',origin:'https://'+host+':'+port}},res=>{
   let data='';res.on('data',x=>data+=x);res.on('end',()=>ok({code:res.statusCode,data}))
  })
  q.on('error',fail);q.end(token?'{"business":"a"}':'')
 })
 await assert.rejects(visit(null,false))
 assert.equal((await visit(null,true,'/manifest.webmanifest')).code,200)
 const token=JSON.parse((await visit()).data).token
 assert.equal((await visit(token)).code,200)
 assert.equal((await visit(token)).code,403)
 assert.equal(n,1)
 writeFileSync(devices,'{}')
 assert.equal((await visit()).code,403)
})

