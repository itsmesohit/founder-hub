import {ask,perform} from '../worker/worker.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,symlink,link,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const r={name:'Reporter',format:'Chat Completions',endpoint:'https://example.test/model',model:'test',secret:'FH_KEY_TEST',tools:['app','browse','github','aws','draft','send','read','write','inbox']}
const base={business:'A',agent:r.name}
const act=(action,params,extra={})=>perform({...base,action,params},{business:'A',agents:[r],...extra},async()=>{})
const testFiles=[['text/plain','text-fixture'],['image/png','image-fixture'],['application/pdf','pdf-fixture']].map(([mime,d],i)=>({mime,size:d.length,data:Buffer.from(d).toString('base64'),id:String(i),name:'file'+i}))
test('Model protocols encode mixed files or refuse them. Endpoint substitutions and missing attachments are rejected.',async t=>{
 process.env.FH_KEY_TEST='TEST_ONLY'
 let body
 const stub=t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.redirect,'error')
  body=JSON.parse(init.body)
  return Response.json({message:{content:'ok'},choices:[{message:{content:'ok'}}],candidates:[{content:{parts:[{text:'ok'}]}}],output:[{content:[{type:'output_text',text:'ok'}]}],content:[{type:'text',text:'ok'}]})
 })
 for(const format of ['Chat Completions','Responses','Anthropic Messages','Gemini','Ollama']){
  const item={...r,format}
  const files=format==='Ollama'?testFiles.slice(0,2):testFiles
  const j={...base,...item,files,attachments:files}
  assert.equal(await ask(j,{agents:[item]},'prompt'),'ok')
  assert.equal(body.model,format==='Gemini'?undefined:'test')
  const raw=JSON.stringify(body)
  assert.ok(raw.includes('text-fixture')&&files.slice(1).every(f=>raw.includes(f.data)))
  await assert.rejects(ask({...j,files:[]},{agents:[item]},'x'))
  await assert.rejects(ask({...j,endpoint:'https://other.test/'},{agents:[item]},'x'))
  if(format==='Ollama')await assert.rejects(ask({...j,files:testFiles},{agents:[item]},'x'))
 }
 assert.equal(stub.mock.callCount(),5)
})
test('Gmail, GitHub, AWS and app connector payloads obey local restrictions without live transactions',async t=>{
 process.env.FH_KEY_GMAIL='DUMMY';process.env.FH_KEY_GITHUB='DUMMY'
 const old=process.cwd(),tmp=await mkdtemp(join(tmpdir(),'fh-mail-'))
 process.chdir(tmp);t.after(async()=>{process.chdir(old);await rm(tmp,{recursive:true,force:true})})
 const mailbox={agents:['Reporter'],test:true,email:'fixture@example.org'}
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.endsWith('/profile'))return Response.json({emailAddress:mailbox.email})
  requests.push({url,body:init.body&&JSON.parse(init.body)})
  const file=requests.findLast(x=>x.url.endsWith('/dispatches'))?.url.split('/').at(-2)
  return Response.json(url.endsWith('commits/main')?{sha:'a'.repeat(40)}:url.endsWith('dispatches')?{workflow_run_id:1}:url.includes('actions/runs/')?{id:1,head_sha:'a'.repeat(40),path:'.github/workflows/'+file,event:'workflow_dispatch',status:'completed',conclusion:'success'}:{id:'dummy'})
 })
 const p={to:'test@example.org',subject:'Test',text:'fixture'}
 await assert.rejects(act('send',p,{mailTo:[]}))
 await assert.rejects(act('draft',{...p,subject:'Test\nBcc: elsewhere'},{mailbox,mailTo:[p.to]}))
 await assert.rejects(act('browse',{url:'https://notallowed.test',steps:[]},{browserOrigins:[]}))
 await assert.rejects(act('app',{name:'untrusted',input:{}},{apps:{}}))
 await assert.rejects(act('aws',{target:'deploy',inputs:{}},{workflows:{}}))
 assert.equal(requests.length,0)
 await act('draft',p,{mailbox,mailTo:[p.to]})
 await act('send',p,{mailbox,mailTo:[p.to]})
 await assert.rejects(act('send',p,{mailbox,mailTo:[p.to]}),/receipt/)
 await assert.rejects(act('send',p,{mailbox:{...mailbox,email:'other@example.org'},mailTo:[p.to]}),/Wrong mailbox/)
 assert.equal(requests.length,2)
 assert.match(requests[0].url,/\/drafts$/)
 assert.match(Buffer.from(requests[1].body.raw,'base64url').toString(),/To: test@example.org/)
 for(const action of ['github','aws']){
  const workflows={deploy:{action,repo:'example/test',ref:'main',file:'test.yml',inputs:[]}}
  const inputs={}
  if(action==='aws'){
   await assert.rejects(act(action,{target:'deploy',inputs},{workflows}))
   Object.assign(workflows.deploy,{file:'deploy-ecs.yml',commit:'a'.repeat(40),environment:'staging',reviewedDigest:'sha256:'+'2'.repeat(64),inputs:['image_digest']})
   inputs.image_digest=workflows.deploy.reviewedDigest
   await assert.rejects(act(action,{target:'deploy',inputs:{image_digest:'sha256:'+'1'.repeat(64)}},{workflows}))
  }
  assert.match(await act(action,{target:'deploy',inputs},{workflows}),/succeeded/)
  await assert.rejects(act(action,{target:'deploy',inputs:{other:'x'}},{workflows}))
 }
 assert.match(await act('app',{name:'crm',input:{action:'test'}},{apps:{crm:{enabled:true,manifest:{operation:'crm',destination:'https://crm.example.test/',input:{action:'string'},output:{id:'string'},scopes:['read'],cost:'free',dataClass:'internal',audit:'receipt',rollback:'read only',secretAlias:''},url:'https://crm.example.test',agents:['Reporter']}}}),/dummy/)
})
test('Dedicated laptop folder forbids path escape, links and overwriting. Custom adapters get only supplied inputs.',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fh-'))
 try{
  const workspace={workspace:dir}
  await act('write',{file:'test.txt',text:'ok'},workspace)
  assert.equal(await act('read',{file:'test.txt'},workspace),'ok')
  await assert.rejects(act('write',{file:'test.txt',text:'no'},workspace))
  await assert.rejects(act('read',{file:'../no.txt'},workspace))
  await (process.platform==='win32'?link:symlink)(join(dir,'test.txt'),join(dir,'link.txt'))
  await assert.rejects(act('read',{file:'link.txt'},workspace))
  const item={...r,endpoint:'module',format:'Custom adapter'}
  const path=join(dir,'adapter.mjs')
  await writeFile(path,'export default ({model,files})=>model+"-"+files.length')
  assert.equal(await ask({...base,...item,files:testFiles},{agents:[item],adapters:{module:path}},'fixture'),'test-3')
 }finally{await rm(dir,{recursive:true,force:true})}
})
test('Slack, Telegram and WhatsApp send only role, category, business and a local reminder to configured destinations',async t=>{
 const {deliverNotice}=await import('../worker/worker.mjs')
 Object.assign(process.env,{FH_KEY_SLACK:'fake',FH_SLACK_CHANNEL:'D1234567',FH_TELEGRAM_CHAT:'123456',FH_KEY_TELEGRAM:'123:token',
  FH_WHATSAPP_PHONE_ID:'123456789',FH_WHATSAPP_TO:'11000000000',FH_WHATSAPP_TEMPLATE:'decision',FH_WHATSAPP_LANGUAGE:'en_US',FH_WHATSAPP_VERSION:'v1.0',FH_KEY_WHATSAPP:'fake'})
 const cfg={business:'test',whatsAppReview:{recipient:'11000000000',language:'en_US',template:'decision',price:0,maxCost:0,expires:new Date(Date.now()+60000)},notifications:['Slack','Telegram','WhatsApp']}
 const n={business:'test',company:'Example',task:'one',agent:'Analyst',label:'Clarification needed',question:'NEVER-IN-MESSAGE',memory:'NEVER-IN-MESSAGE'}
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  const body=JSON.parse(init.body)
  calls.push(body)
  assert.equal(init.redirect,'error')
  assert.doesNotMatch(init.body,/NEVER-IN-MESSAGE/)
  assert.match(init.body,/Open Founder Hub Local/)
  return Response.json({ok:true,ts:'1',result:{message_id:1},messages:[{id:'2'}]})
 })
 for(const channel of cfg.notifications)await deliverNotice({...n,channel},cfg)
 assert.equal(calls[0].channel,'D1234567')
 assert.equal(calls[1].chat_id,'123456')
 assert.equal(calls[2].template.components[0].parameters.length,2)
 await assert.rejects(deliverNotice({...n,channel:'Slack',business:'other'},cfg))
 await assert.rejects(deliverNotice({...n,channel:'Telegram'},{...cfg,notifications:[]}))
 assert.equal(calls.length,3)
})
import {computer,routine} from '../worker/desktop.mjs'
const sandboxPolicy={business:'A',desktop:{enabled:true,imageId:'sha256:'+'a'.repeat(64),maxSteps:8},agents:[{name:'Reporter',tools:['routine','computer']}]}
const sandboxJob={...base,action:'computer',params:{mode:'script',command:'printf 42'},files:[]}
const verify=async()=>{}
const imageFrame=(pixel=1)=>{
 const chunk=(name,b)=>{const size=Buffer.alloc(4);size.writeUInt32BE(b.length);return Buffer.concat([size,Buffer.from(name),b,Buffer.alloc(4)])}
 const header=Buffer.alloc(13);header.writeUInt32BE(1280);header.writeUInt32BE(800,4)
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',Buffer.of(pixel)),chunk('IEND',Buffer.alloc(0))])
}
const fakeEngine=(calls,engine='rootless')=>async(bin,args,opts={})=>{
 calls.push({bin,args,opts})
 const result=Buffer.from(args[0]==='info'?engine:args.includes('timeout')?'42':'')
 return {code:0,stderr:'',bytes:args.some(x=>x.includes('scrot '))?imageFrame():result}
}
test('Fixed action enforces platform policy and rejects program, role or folder changes.',async()=>{
 const policy={...sandboxPolicy,routines:{version:{program:process.execPath,args:['--version'],cwd:process.cwd(),agents:['Reporter']}}}
 const j={...base,action:'routine',params:{name:'version'}}
 if(process.platform==='win32'){
  // Windows accepts only the operator-reviewed native helper. Node is not that helper.
  await assert.rejects(perform(j,policy,verify),/signed native action/)
 }else assert.ok((await perform(j,policy,verify)).includes(process.version))
 for(const params of [{name:'other'},{name:'version',args:['other']},{name:'version',program:'b'},{name:'version',cwd:'/'},{name:'../other'}]){
  await assert.rejects(routine({...j,params},policy,verify))
 }
 await assert.rejects(routine({...j,agent:'Other'},policy,verify))
 await assert.rejects(routine(j,policy,async()=>{throw Error('cancelled')}),/cancelled/)
})
test('Docker command construction, temporary guest, attachment names, no host arguments, cleanup and policy checks',async()=>{
 const calls=[]
 const job={...sandboxJob,files:[{name:'../bad .txt',data:Buffer.from('one').toString('base64')}]}
 assert.match(await computer(job,sandboxPolicy,{verify,run:fakeEngine(calls)}),/Exit 0\n42/)
 const create=calls.find(c=>c.args[0]==='run')
 for(const arg of ['--user=10001:10001','--network=none','--rm','--cap-drop=ALL','--security-opt=no-new-privileges','--read-only','--pull=never'])assert.ok(create.args.includes(arg))
 assert.equal(create.args.at(-1),sandboxPolicy.desktop.imageId)
 assert.ok(!create.args.some(v=>v==='-v'||v.startsWith('--mount')||v.startsWith('--env')||v.includes('docker.sock')))
 assert.ok(calls.every(c=>c.bin==='docker'&&!c.args.join(' ').includes('printf 42')))
 assert.ok(calls.some(c=>c.opts.input==='printf 42\n'&&c.args.includes('/bin/bash')))
 assert.ok(calls.some(c=>c.args.at(-1).startsWith('input/1-')&&!c.args.at(-1).includes('../')))
 assert.deepEqual(calls.at(-1).args,['rm','-f',create.args[create.args.indexOf('--name')+1]])
 const denied=[]
 await assert.rejects(computer(job,{...sandboxPolicy,desktop:{enabled:false}},{verify,run:fakeEngine(denied)}))
 await assert.rejects(computer(job,sandboxPolicy,{verify,run:fakeEngine(denied,'Linux server')}))
 assert.equal(denied.length,1)
})
test('Vision model observes the guest alone, acts, stops on a final answer, and cannot invoke a host routine',async()=>{
 const job={...sandboxJob,analyse:true,format:'Responses',brief:'Prepare a note',params:{mode:'vision',steps:5}}
 const ops=[{op:'click',x:5,y:20},{op:'type',text:'hello'},{op:'key',key:'Return'},{op:'done',text:'Draft complete'}]
 const calls=[]
 const ask=async j=>{assert.equal(j.files.length,1);assert.equal(j.files[0].id,'screen');return JSON.stringify(ops.shift())}
 const out=await computer(job,sandboxPolicy,{verify,run:fakeEngine(calls),ask})
 assert.match(out,/Draft complete/)
 assert.equal(calls.filter(c=>c.args.includes('xdotool')).length,3)
 assert.ok(calls.every(c=>c.bin==='docker'))
 for(const bad of ['{"op":"routine","name":"version"}','{"op":"click","x":-1,"y":3}','oops']){
  const track=[]
  await assert.rejects(computer(job,sandboxPolicy,{verify,ask:async()=>bad,run:fakeEngine(track)}))
  assert.equal(track.at(-1).args[0],'rm')
 }
})
test('Agent turn limit, cancellation and guest failure do not silently complete the job',async()=>{
 const job={...sandboxJob,analyse:true,format:'Chat Completions',brief:'check',params:{mode:'terminal',steps:2}}
 const calls=[]
 const ask=async()=>JSON.stringify({op:'shell',text:'pwd'})
 assert.match(await computer(job,sandboxPolicy,{ask,verify,run:fakeEngine(calls)}),/^NEEDS_INPUT/)
 assert.equal(calls.filter(c=>c.args.includes('/bin/bash')).length,1)
 let checks=0
 const dropped=[]
 await assert.rejects(computer(job,sandboxPolicy,{ask,run:fakeEngine(dropped),verify:async()=>{if(++checks>2)throw Error('stopped')}}),/stopped/)
 assert.equal(dropped.at(-1).args[0],'rm')
 assert.ok(!dropped.some(c=>c.args.includes('/bin/bash')))
})
test('Workflow status cannot turn a lost reply, missing run or mismatched run into success or repeat the dispatch',async t=>{
 const home=process.cwd(),dir=await mkdtemp(join(tmpdir(),'fh-release-fixture-'))
 process.chdir(dir)
 t.after(async()=>{process.chdir(home);await rm(dir,{recursive:true,force:true})})
 const old=process.env.FH_KEY_GITHUB
 process.env.FH_KEY_GITHUB='fixture-only'
 t.after(()=>{if(old===undefined)delete process.env.FH_KEY_GITHUB;else process.env.FH_KEY_GITHUB=old})
 let sends=0
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  if(url.endsWith('/dispatches')){
   sends++
   assert(JSON.parse(options.body).return_run_details)
   if(sends===1)throw Error('Lost reply')
   if(sends===2)return new Response(null,{status:204})
   return Response.json({workflow_run_id:21})
  }
  return Response.json({id:22,event:'workflow_dispatch',path:'.github/workflows/check.yml',status:'completed',conclusion:'success'})
 })
 const workflows={ci:{action:'github',repo:'example/test',ref:'main',file:'check.yml',inputs:['sample']}}
 for(const sample of ['a','b','c']){
  const run=()=>act('github',{target:'ci',inputs:{sample}},{workflows})
  await assert.rejects(run(),/unconfirmed|Wrong run identity/)
  await assert.rejects(run(),/receipt/)
 }
 assert.equal(sends,3)
})

test('Human intervention or changed screenshot discards stale model input and takes another observation',async()=>{
 const {sameScreen}=await import('../worker/desktop.mjs')
 assert(!sameScreen('broken','broken'))
 const job={...sandboxJob,analyse:true,format:'Responses',brief:'Check a disposable guest',params:{mode:'vision',steps:4}}
 for(const reason of ['handoff','changed']){
  const calls=[],engine=fakeEngine(calls)
  let handoff=0,turns=0,shots=0
  const run=async(...args)=>{
   const res=await engine(...args)
   if(args[1].some(x=>x.includes('scrot '))&&++shots===2&&reason==='changed')res.bytes=imageFrame(9)
   return res
  }
  const ask=async()=>{
   if(++turns===1){if(reason==='handoff')handoff++;return JSON.stringify({op:'type',text:'must not execute'})}
   return JSON.stringify({op:'done',text:'Inspected updated guest'})
  }
  const report=await computer(job,sandboxPolicy,{verify:async()=>({handoff}),run,ask})
  assert.equal(turns,2);assert.match(report,/Inspected updated guest/)
  assert(!calls.some(c=>c.args.includes('xdotool')))
  assert.equal(calls.at(-1).args[0],'rm')
 }
})
