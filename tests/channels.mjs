import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm,realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {channels,social} from '../worker/social.mjs'
import {once,hash,mailBody} from '../worker/effects.mjs'
import {contract} from '../worker/contracts.mjs'
import {build} from '../src/node_modules/esbuild/lib/main.js'
const verify=async()=>{}
async function fixture(t){
 const before=process.cwd(),dir=await realpath(await mkdtemp(join(tmpdir(),'fh-post-')))
 process.chdir(dir)
 t.after(async()=>{process.chdir(before);await rm(dir,{recursive:true,force:true})})
 return dir
}
test('Four offline captions use one brief and do not require accounts',async()=>{
 const result=await build({entryPoints:['src/app/campaign.tsx'],format:'cjs',bundle:true,write:false,platform:'node'})
 const exports={}
 new Function('module',result.outputFiles[0].text)(exports)
 const deck=exports.exports.previews('Synthetic launch')
 assert.equal(new Set(deck.map(d=>d[1])).size,4)
})
test('Attachment disposition, sender timeout and identity changes are handled without replay',async t=>{
 await fixture(t)
 const body={to:'test@example.org',text:'ok',subject:'Example'}
 const f={name:'report.txt',mime:'text/plain',data:'aGk=',size:2}
 assert.match(Buffer.from(mailBody(body,[f]),'base64url').toString(),/filename="report.txt"/)
 assert.throws(()=>mailBody(body,[{...f,name:'bad\nname'}]))
 let sent=0
 const send=()=>once('biz',body,verify,async()=>{sent++;throw Error('timeout')})
 await assert.rejects(send(),/unconfirmed/)
 await assert.rejects(send(),/receipt/)
 assert.equal(sent,1)
})
for(const [channel,rule] of Object.entries(channels))test(channel+' exact consent, ownership, account expiry, lost response and duplicate',async t=>{
 await fixture(t)
 const c={business:'company'}
 const d={channel,operation:'publish',account:'42',caption:'demo',price:'free',quota:'3',goal:'Test',claims:'none',license:'own',zone:'Asia/Kolkata'}
 if(['Instagram','YouTube'].includes(channel))Object.assign(d,{mediaId:'111',alt:'demo'})
 const target={...c,enabled:true,owned:true,version:channel==='LinkedIn'?'202611':'v22.0',scope:rule.scope,agents:['QA'],approvedHash:hash(d),account:'42',channel,operation:'publish',units:1,key:'FH_KEY_SOCIAL_TEST',mediaId:d.mediaId,captionHash:hash(d.caption),price:'free',expires:new Date(Date.now()+30000)}
 process.env[target.key]='test'
 let sent=0,lost=false,owner='42'
 const provider=async(url,o)=>{
  assert.equal(new URL(url).origin,new URL(rule.origin).origin)
  assert.equal(o.redirect,'error')
  if(o.method!=='GET'){
   sent++;if(lost)throw Error('timeout')
   return Response.json({id:channel==='LinkedIn'?'urn:li:share:4':'111',data:{id:'22',text:d.caption},status:{privacyStatus:'public'}})
  }
  return Response.json({id:'111',permalink:'https://www.instagram.com/p/example',caption:d.caption,user_id:owner,status_code:'FINISHED',sub:owner,author:'urn:li:person:'+owner,visibility:'PUBLIC',lifecycleState:'PUBLISHED',data:{id:owner,protected:false},items:[{id:owner,snippet:{channelId:owner,description:d.caption},status:{privacyStatus:'private'}}]})
 }
 const run=(input=d,t=target)=>social({...c,agent:'QA',params:{input}},c,t,verify,provider)
 for(const change of [{account:'different'},{caption:'edited'},{license:''},{operation:'schedule'},{quota:'0'}])await assert.rejects(run({...d,...change}))
 for(const change of [{enabled:false},{expires:'2020-01-01'},{owned:false}])await assert.rejects(run(d,{...target,...change}))
 owner='43';await assert.rejects(run());owner='42'
 const revoking={...target}
 await assert.rejects(social({...c,agent:'QA',params:{input:d}},c,revoking,verify,async(...args)=>{
  const response=await provider(...args)
  revoking.expires='2020-01-01'
  return response
 }))
 assert.equal(sent,0)
 assert.match(await run(),new RegExp(channel))
 await assert.rejects(run(),/receipt/)
 lost=true
 d.caption='second'
 target.approvedHash=hash(d);target.captionHash=hash(d.caption)
 await assert.rejects(run(),/unconfirmed/)
 await assert.rejects(run(),/receipt/)
 assert.equal(sent,2)
})
test('Typed connectors reject changed code, extra fields, missing outputs and wrong destinations',async t=>{
 const dir=await fixture(t),file=join(dir,'adapter.mjs')
 const m={operation:'lookup',input:{item:'string'},output:{exists:'boolean'},scopes:['read'],cost:'free',audit:'receipt',dataClass:'public',secretAlias:'',rollback:'read only',destination:'https://example.org/'}
 const target={enabled:true,manifest:m,url:m.destination}
 const run=(o={},input={item:'test'})=>contract({...target,...o},'lookup',input)
 const accept=await run()
 assert.throws(()=>accept({}))
 assert.deepEqual(accept({exists:true}),{exists:true})
 await assert.rejects(run({enabled:false}))
 await assert.rejects(run({url:'https://other.example'}))
 await assert.rejects(run({},{item:'x',command:'anything'}))
 await writeFile(file,'original')
 m.destination='local';m.sha256=createHash('sha256').update('original').digest('hex')
 await run({module:file,url:''})
 await writeFile(file,'modified')
 await assert.rejects(run({module:file,url:''}))
})
test('Typed API requires declared scopes and finite numeric input',async()=>{
 const target={enabled:true,url:'https://example.invalid/',manifest:{operation:'test',destination:'https://example.invalid/',input:{n:'number'},output:{ok:'boolean'},cost:'none',dataClass:'public',audit:'receipt',secretAlias:'',rollback:'local',scopes:'read'}}
 await assert.rejects(contract(target,'test',{n:1}))
 target.manifest.scopes=['read']
 await assert.rejects(contract(target,'test',{n:NaN}))
 const accept=await contract(target,'test',{n:1})
 assert.deepEqual(accept({ok:true}),{ok:true})
})
