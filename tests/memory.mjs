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

test('Scoped fact history, index and reviewed remedy survive restart and retire on source change',async t=>{
 const {currentFacts,lessons,graph,findRelated}=await load('src/lib/intelligence.ts')
 const root=mkdtempSync(join(tmpdir(),'fh-knowledge-'))
 t.after(()=>{hub.close();rmSync(root,{recursive:true,force:true})})
 hub.init(root)
 const list=async()=> (await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 const submit=async(op,payload,index=0)=>{
  const c=(await list())[index]
  const res=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op,business:c.id,rev:c.rev,payload})}))
  const out=await res.json();assert.equal(res.status,200,out.error);return out.id
 }
 const source=await submit('task',{title:'Verified resolution',assignee:'Founder'})
 const incident=await submit('task',{title:'Orchid regression',assignee:'Engineer'})
 await submit('move',{id:incident,status:'Blocked',reason:'Orchid import failed'})
 const passage='Reimport the violet manifest after review.'
 await submit('move',{id:source,status:'In review',evidence:passage+' Confirm file sizes before retrying.'})
 const fact={key:'Orchid procedure',source,passage,incident,confidence:'Medium',expires:'2099-01-01'}
 await assert.rejects(submit('recordFact',fact))
 await submit('move',{id:source,status:'Done'})
 await assert.rejects(submit('recordFact',fact,1))
 await assert.rejects(submit('recordFact',{...fact,passage:'Unrelated claim'}))
 const id=await submit('recordFact',fact)
 await assert.rejects(submit('recordFact',fact))
 assert.equal(await submit('recordFact',{...fact,passage:'Confirm file sizes before retrying.',confidence:'High'}),id)
 hub.close();hub.init(root)
 const [c,b]=await list()
 assert.equal(c.studio.facts.length,2)
 assert.equal(lessons(c,'orchid')[0].version,2)
 assert.equal(currentFacts(c,'2099-01-01').length,0)
 assert.equal(currentFacts(b).length,0)
 assert.ok(graph(c).edges.some(e=>e.from===incident&&e.to===id))
 assert.equal(findRelated(c,'violet')[0].task.id,source)
 assert.equal(findRelated(b,'violet').length,0)
 await submit('move',{id:source,status:'To do'})
 const [updated]=await list()
 assert.equal(currentFacts(updated).length,0)
 assert.equal(lessons(updated,'orchid').length,0)
 assert.ok(!updated.studio.index.some(x=>x.id===source))
})

test('Feedback groups collapse repeats and retain redacted line references with fixture severity labels',async()=>{
 const {feedbackGroups}=await load('src/lib/intelligence.ts')
 const result=feedbackGroups('I was charged twice, email demo@example.org\n  I was CHARGED twice, email demo@example.org\nPlease add a new puzzle\nThe game crashes every day 123-456-7890\nGreat! https://demo.example/path')
 assert.equal(result.total,4)
 const labels={Pricing:'Urgent',Reliability:'Urgent',Request:'Normal',Positive:'Normal'}
 assert.deepEqual(Object.fromEntries(result.groups.map(x=>[x.tag,x.severity])),labels)
 assert.equal(result.groups.find(x=>x.tag==='Reliability').examples[0].line,4)
 assert.doesNotMatch(JSON.stringify(result),/demo|123-456/)
})

test('Fifty bilingual retrieval questions compare top-five recall with literal matching and exclude stale or foreign content',async()=>{
 const {findRelated,indexCompany}=await load('src/lib/intelligence.ts')
 const cases=[
  ['Revenue June','Where is June income?','जून की कमाई कितनी थी?'],
  ['Summer costs expense','How much did we spend?','गर्मी का खर्च क्या था?'],
  ['Traffic monthly','Monthly visitors?','महीने के आगंतुक कितने थे?'],
  ['Campaign growth','Which advertising worked?','प्रचार कैसा रहा?'],
  ['Mobile failure','Mobile regression?','मोबाइल की खराबी क्या है?'],
  ['Payment tests','Where are billing checks?','भुगतान की जांच हुई?'],
  ['Wholesale clients','Who are wholesale buyers?','थोक ग्राहक कौन हैं?'],
  ['Catalog pricing','What is the catalog price?','सूची की कीमत क्या है?'],
  ['Organic discovery','What was search ranking?','खोज रैंकिंग क्या थी?'],
  ['Release August','Which rollout shipped?','तैनाती कब हुई?'],
  ['Customer consent','Who has authorization?','किसको अनुमति है?'],
  ['Refund totals','Which reversals need a refund?','रिफंड कितने थे?'],
  ['Weekly retention','Are players returning?','लोग दोबारा आए?'],
  ['Orders daily','How many purchases?','कितनी खरीद हुई?'],
  ['Backup snapshot','How to restore?','बहाली कैसे करें?'],
  ['Search traffic','How many organic visitors?','खोज से आगंतुक कितने थे?'],
  ['Campaign revenue','Advertising income?','अभियान से कितनी बिक्री हुई?'],
  ['Deployment error','Release failure?','रिलीज की त्रुटि क्या थी?'],
  ['Verification privacy','Where are permission checks?','गोपनीयता का परीक्षण हुआ?'],
  ['Refund failure','Reversal bug?','रिफंड में गलती हुई?'],
  ['Cost rollout','What did deployment cost?','तैनाती की लागत कितनी है?'],
  ['Customers returning','Which clients show retention?','ग्राहक दोबारा आए?'],
  ['Billing error','Which payment failed?','भुगतान की विफलता क्या थी?'],
  ['Orders income','What sales came from purchases?','ऑर्डर से कितनी कमाई हुई?'],
  ['Backup checks','Which recovery tests ran?','बैकअप का सत्यापन हुआ?']
 ]
 const row=(title,id)=>({id,title,status:'Done',evidence:'',updated:'2026-01-01'})
 const c={tasks:cases.map(([title],i)=>row(title,String(i))),studio:{}}
 for(let i=0;i<45;i++)c.tasks.push(row('Unrelated archive '+i,'other'+i))
 const old=row('Visits traffic visitors','retired')
 c.tasks.push(old)
 c.studio.index=indexCompany(c)
 old.status='To do'
 const other={tasks:[row('Sales and payments','private')]}
 other.studio={index:indexCompany(other)}
 let literal=0,hits=0,stale=0,foreign=0
 const words=v=>new Set(v.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]+/gu)||[])
 for(const [i,[,en,hi]] of cases.entries())for(const q of [en,hi]){
  const terms=words(q)
  const base=c.tasks.filter(t=>t.status==='Done').map(t=>({t,n:[...words(t.title)].filter(x=>terms.has(x)).length}))
   .filter(v=>v.n).sort((x,y)=>y.n-x.n).slice(0,5)
  if(base.some(v=>v.t.id===String(i)))literal++
  const top=findRelated(c,q).slice(0,5).map(r=>r.task.id)
  if(top.includes(String(i)))hits++
  if(top.includes('retired'))stale++
  if(top.includes('private')||findRelated(other,q).some(r=>r.task.id!=='private'))foreign++
 }
 console.log('RETRIEVAL @5',JSON.stringify({queries:cases.length*2,literal,hits,stale,foreign}))
 assert.equal(cases.length,25);assert.ok(hits>literal&&hits>=40);assert.equal(stale+foreign,0)
 assert.equal(findRelated(c,'!!').length,0)
 c.studio.index=[{id:'wrong',tokens:[],label:'Outcome'}]
 assert.ok(findRelated(c,'बिक्री').length)
})

test('Support drafts quote only a current opted-in public answer. Unknown, ambiguous and protected requests require a human',async t=>{
 const {supportDraft}=await load('src/lib/intelligence.ts')
 const root=mkdtempSync(join(tmpdir(),'fh-help-'))
 t.after(()=>{hub.close();rmSync(root,{recursive:true,force:true})})
 hub.init(root)
 const list=async()=> (await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 const submit=async(op,payload)=>{
  const c=(await list())[0]
  const res=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op,business:c.id,rev:c.rev,payload})}))
  const out=await res.json();assert.equal(res.status,200,out.error);return out.id
 }
 const source=await submit('task',{title:'Public guide',assignee:'Founder'})
 const passage='Click the practice button to start a round.'
 await submit('move',{id:source,status:'In review',evidence:passage+' Contact personal@example.invalid for help.'})
 await submit('move',{id:source,status:'Done'})
 const fact={key:'How do I practice?',source,passage,confidence:'High',expires:'2099-01-01'}
 await submit('recordFact',fact)
 assert.ok(supportDraft((await list())[0],fact.key).reason)
 await assert.rejects(submit('recordFact',{...fact,faq:true,confidence:'Low'}),/high confidence/)
 await submit('recordFact',{...fact,faq:true})
 await submit('recordFact',{...fact,key:'Where is help?',passage:'Contact personal@example.invalid for help.',faq:true})
 await submit('recordFact',{...fact,key:'How do I get a refund?',faq:true})
 hub.close();hub.init(root)
 const [one,two]=await list()
 const draft=supportDraft(one,'  how do I  practice ')
 assert.equal(draft.source.passage,passage)
 assert.equal(draft.source.version,2)
 await hub.chatWrite(one.id,'incoming',{id:'b'.repeat(64),recipient:'1',thread:'2',channel:'Telegram',at:Date.now(),text:fact.key})
 const [proposed]=await hub.conversation(one.id)
 assert.equal(proposed.faq,2);assert.equal(proposed.draft,passage)
 assert.equal(proposed.status,undefined)
 assert.deepEqual(await hub.conversation(two.id),[])
 assert.ok(supportDraft(two,fact.key).reason)
 assert.ok(supportDraft(one,fact.key,'2099-01-01').reason)
 for(const text of ['Where is help?','How do I get a refund?','How do I practice? and where?','My password','मुझे रिफंड चाहिए','Please share details','How do I practice?\n'])assert.ok(supportDraft(one,text).reason)
 const request={assignee:'Engineer',reference:'demo-42',reason:'Sensitive or financial request'}
 await assert.rejects(submit('supportCase',request),/human owner/)
 request.assignee='Founder'
 await submit('supportCase',request)
 await assert.rejects(submit('supportCase',{...request,reference:'DEMO-42'}),/already has a task/)
 assert.deepEqual(await hub.automaticQueue(),[])
 await submit('recordFact',{...fact,faq:true,key:'How do I practice'})
 assert.ok(supportDraft((await list())[0],fact.key).reason)
 await submit('move',{id:source,status:'To do'})
 assert.ok(supportDraft((await list())[0],fact.key).reason)
})

test('Owner can search older semantic vectors, including long evidence, with eviction on edit and no cross-company results',async t=>{
 const root=mkdtempSync(join(tmpdir(),'archive-test-'))
 t.after(()=>{hub.close();rmSync(root,{recursive:true,force:true})})
 hub.init(root)
 const list=async()=> (await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 const [a,b]=await list(),db=()=>hub.database()
 const archive={...a,tasks:Array.from({length:240},(_,i)=>({id:'t'+i,title:'Old entry',status:'Done',assignee:'Founder',priority:'Medium',details:'',due:'',evidence:i?'routine':'paper '.repeat(600)+' business revenue',reason:'',updated:new Date(i*1000).toISOString()}))}
 archive.tasks[7].evidence='confidentialAlpha';archive.tasks[7].internalCycle=true
 db().prepare('UPDATE portfolio SET data=? WHERE id=?').run(JSON.stringify(archive),a.id)
 const lookup=(c,query='कमाई',headers={'x-founder-hub':'1'})=>hub.dispatch(new Request('fh://workspace/api/knowledge',{method:'POST',headers,body:JSON.stringify({query,business:c.id,rev:c.rev})}))
 assert.equal((await lookup(a,'revenue',{})).status,403)
 const result=await (await lookup(a)).json()
 assert.equal(result.total,239);assert.equal(result.results[0].id,'t0');assert(result.results[0].offset>1400)
 assert.deepEqual((await (await lookup(b)).json()).results,[])
 assert.deepEqual((await (await lookup(a,'confidentialAlpha')).json()).results,[])
 hub.close();hub.init(root)
 assert.equal((await (await lookup(a)).json()).results[0].id,'t0')
 assert(db().prepare('SELECT count(*) AS n FROM knowledge_vectors WHERE business=?').get(a.id).n>239)
 db().prepare('UPDATE portfolio SET data=? WHERE id=?').run(JSON.stringify(a),a.id)
 assert.equal(db().prepare('SELECT count(*) AS n FROM knowledge_vectors WHERE business=?').get(a.id).n,0)
 assert.deepEqual((await (await lookup(a)).json()).results,[])
})
