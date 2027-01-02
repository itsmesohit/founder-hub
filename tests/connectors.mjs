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


test('Google desktop consent uses one-time loopback state and PKCE. Scheduled reads renew once and stop after revocation',async()=>{
 const {createHash}=await import('node:crypto')
 for(const [source,resource,scope,report] of [
  ['Analytics','222','analytics.readonly',{rows:[{metricValues:[1,2,3,4,5].map(value=>({value}))}]}],
  ['Search Console','sc-domain:example.invalid','webmasters.readonly',{rows:[{clicks:3,impressions:50,ctr:0.06,position:1}]}],
  ['AdSense','pub-123456789123','adsense.readonly',{totals:{cells:[2,4,5].map(value=>({value}))}}]
 ]){
  let permit=true,challenge,requests=0,saved,record,tokenCalls=0
  const guard=()=>assert(permit)
  const open=async link=>{
   const u=new URL(link),q=u.searchParams
   assert.equal(u.origin,'https://accounts.google.com')
   assert.equal(q.get('scope'),'https://www.googleapis.com/auth/'+scope)
   assert.equal(q.get('code_challenge_method'),'S256')
   challenge=q.get('code_challenge')
   const back=q.get('redirect_uri')
   assert.equal(new URL(back).hostname,'127.0.0.1')
   assert.equal((await fetch(back+'?code=a&state=wrong')).status,403)
   assert.equal((await fetch(back+'?code=test&state='+q.get('state'))).status,200)
  }
  const request=async(url,o)=>{
   requests++
   assert.equal(o.redirect,'error')
   if(url==='https://oauth2.googleapis.com/token'){
    tokenCalls++
    if(o.body.get('grant_type')==='authorization_code'){
     assert.equal(createHash('sha256').update(o.body.get('code_verifier')).digest('base64url'),challenge)
     assert.equal(o.body.get('code'),'test')
    }else assert.equal(o.body.get('refresh_token'),'renew')
    return Response.json({access_token:'read',refresh_token:'renew',token_type:'Bearer',scope:'https://www.googleapis.com/auth/'+scope})
   }
   assert.equal(o.headers.Authorization,'Bearer read')
   return Response.json(report)
  }
  const signal=new AbortController().signal
  const grant=await analytics.connect({business:'sample',client:{client_id:'test.apps.googleusercontent.com',client_secret:'test'},source,resource,guard,request,signal,open})
  const now=Date.parse('2026-06-07T19:00:00Z')
  const run=g=>analytics.sync({grant:g,guard,request,signal,save:x=>saved=x,record:async x=>{record=x},now})
  assert(await run(grant));assert.equal(tokenCalls,2)
  assert.equal(record.source,source);assert.equal(record.end,'2026-06-05')
  assert(!JSON.stringify(record).includes('renew'))
  assert.equal(await run(saved),false);assert.equal(requests,3)
  assert(!analytics.ready({...grant,expires:now},now))
  assert(!analytics.ready({...grant,state:'Check interrupted read'},now+86400000))
  permit=false;await assert.rejects(run(grant));assert.equal(requests,3)
 }
})
test('A Google grant cannot silently expand scope, fall back to another account, or auto-retry a failure',async()=>{
 const grant={business:'sample',client:{client_id:'test.apps.googleusercontent.com',client_secret:'test'},source:'Analytics',resource:'222',refresh:'test',state:'Ready',expires:Date.now()+86400000}
 let calls=0,g
 const options={grant,guard(){},request:async()=>{calls++;return Response.json({access_token:'read',token_type:'Bearer',scope:'wrong'})},
  record:async()=>assert.fail('No report'),save:v=>g=v,signal:new AbortController().signal}
 await assert.rejects(analytics.sync(options),/different permissions/)
 assert.match(g.state,/failed/)
 assert.equal(await analytics.sync({...options,grant:g}),false)
 assert.equal(calls,1)
})

test('Background push uses a signed empty request and forgets revoked devices without contacting a real service',async t=>{
 const {generateKeyPairSync,verify}=await import('node:crypto')
 const {notifier}=await import('../app/team.cjs')
 const cwd=mkdtempSync(join(tmpdir(),'notify-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const key=join(cwd,'fixture.pem')
 const pair=generateKeyPairSync('ec',{namedCurve:'P-256'})
 writeFileSync(key,pair.privateKey.export({type:'pkcs8',format:'pem'}))
 let enrolled={push:true,until:'2099-01-01',companies:['a']},data=[],sent=0
 const provider=async(url,opts)=>{
  assert.equal(opts.body,undefined);assert.equal(opts.redirect,'error')
  assert(!JSON.stringify(opts.headers).includes('Secret'))
  const jwt=opts.headers.Authorization.split('t=')[1].split(',')[0].split('.')
  assert(verify('sha256',Buffer.from(jwt[0]+'.'+jwt[1]),{key:pair.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(jwt[2],'base64url')))
  assert.equal(JSON.parse(Buffer.from(jwt[1],'base64url')).aud,new URL(url).origin)
  sent++;return new Response(null,{status:201})
 }
 const n=notifier({key,contact:'mailto:team@example.invalid'},{ready:()=>true,view:async()=>data},()=>enrolled,provider)
 assert.throws(()=>n.register('a',enrolled,'https://127.0.0.1/untrusted',[]))
 n.register('a',enrolled,'https://fcm.googleapis.com/fcm/send/example-only',data)
 await n.tick();assert.equal(sent,0)
 data=[{id:'a',tasks:[{id:'Secret',status:'Blocked',comments:[]}]}]
 await Promise.all([n.tick(),n.tick()]);assert.equal(sent,1);assert(n.has('a'))
 await n.tick();assert.equal(sent,1)
 enrolled=undefined;data=[];await n.tick();assert(!n.has('a'));assert.equal(sent,1)
 n.close()
})
