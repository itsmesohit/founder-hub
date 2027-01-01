import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import hub from '../app/local.cjs'
import {build} from '../src/node_modules/esbuild/lib/main.js'
const load=async file=>{
 const r=await build({entryPoints:[file],bundle:true,format:'esm',platform:'node',write:false,minify:true})
 return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].contents).toString('base64'))
}
const {scopedSearch,normalizeEntries,roleId}=await load('src/lib/role-memory.ts')
const entry=(category,body)=>({category,body,updated:new Date().toISOString(),source:'Founder',id:randomUUID(),expires:null,include:true})
test('Scoped index forgets replaced, deleted and expired entries. Copied companies and sibling roles have independent identities',()=>{
 const stamp=Date.now()
 const rows=normalizeEntries([entry('Fact','orchid quartz'),entry('Scratch','spare quartz')],[],stamp)
 assert.equal(scopedSearch(rows,'Quartz orchid').length,1)
 assert.notEqual(roleId('A','B'),roleId('B','A'))
 assert.notEqual(roleId('A','B'),roleId('A','b'))
 const changed=normalizeEntries([{...rows[0],body:'blue finch'},rows[1]],rows,stamp+86400001)
 assert.equal(changed.length,1)
 assert(!scopedSearch(changed,'quartz').length)
 assert(!scopedSearch([],'finch').length)
 assert.equal(scopedSearch(changed,'blue')[0].body,'blue finch')
})
test('Private notes never reach the model. Role context stays out of parent, reviewer, sibling, other business, evidence and logs.',async t=>{
 const root=mkdtempSync(join(tmpdir(),'hub-memory-'))
 t.after(()=>{hub.close();rmSync(root,{recursive:true,force:true})});hub.init(root)
 const list=async()=> (await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 const [a,b]=await list()
 const save=async(c,op,payload)=>{
  const rev=(await list()).find(x=>x.id===c.id).rev
  const res=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op,business:c.id,rev,payload})}))
  const r=await res.json();assert.equal(res.status,200,r.error);return r.id
 }
 const phrase='unique orchard quartz phrase',hidden='owner-only checkphrase'
 const profile=a.studio.profiles[2]
 await save(a,'profile',{...profile,edit:true,entries:[entry('Fact',phrase),entry('Private note',hidden)]})
 await save(a,'profile',{...profile,name:'Junior',parent:profile.name})
 const run=async(c,assignee)=>{
  const id=await save(c,'task',{assignee,title:'Check memory',startDraft:true})
  const {job}=await(await hub.work(c.id,'next',{},['FH_KEY_APICLAW'])).json()
  const msg=assignee===profile.name&&c===a?'result '+phrase+' '+hidden:'ordinary'
  const res=await hub.work(c.id,'finish',{job:job.id,report:msg,blocked:false})
  assert(res.ok)
  const after=(await list()).find(x=>x.id===c.id)
  assert(!after.tasks.find(x=>x.id===id).evidence.includes(phrase))
  assert(!after.tasks.find(x=>x.id===id).evidence.includes(hidden))
  assert(!JSON.stringify(after.log).includes(phrase))
  return job.brief
 }
 const own=await run(a,profile.name)
 assert(own.includes(phrase)&&!own.includes(hidden))
 for(const role of ['Junior','General Manager','Reviewer','Product & Growth'])assert(!(await run(a,role)).includes(phrase))
 assert(!(await run(b,profile.name)).includes(phrase))
 assert(!JSON.stringify(hub.database().prepare('SELECT * FROM run_log').all()).includes(phrase))
})
