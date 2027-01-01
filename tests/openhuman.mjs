import test from 'node:test'
// Historical customer migration fixtures are kept in the private acceptance suite.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readdirSync,mkdtempSync,rmSync,writeFileSync,readFileSync,existsSync,symlinkSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
import {authorized,definitionHash,openHuman,runtime,searchOpenHuman,scopeId,searchRows,specialist} from '../worker/openhuman.mjs'
import {perform} from '../worker/worker.mjs'
import {research} from '../worker/research.mjs'
import {runPlan} from '../worker/plan.mjs'
import hub from '../app/local.cjs'
const require=createRequire(import.meta.url)
const {credentials,resources,flags}=require('../app/safety.cjs')
const {policyVersion}=require('../app/policy-version.cjs')
const {publicState}=require('../app/core.cjs')
const {openProfile,checkSnapshot}=require('../app/upgrade.cjs')
const {stopSwitch}=require('../app/safety.cjs')
const sha=data=>createHash('sha256').update(data).digest('hex')
const def={id:'advisor',tool_scope:{named:[]},subagents:[],sandbox_mode:'read_only'}
const permit={mode:'delegate',confirmed:true,specialist:def.id,prompt:'Summarize public fixture',definition:definitionHash(def),delegate:true}
const role={name:'Engineer',tools:['code','research','openhuman']}
const grant={business:'abc',agents:[role],openhuman:{enabled:true,allowDelegate:true}}
const job=(params,action='openhuman')=>({action,business:'abc',agent:'Engineer',params})
const search={engine:'openhuman',limit:2,query:'public test'}
const cat={mode:'catalog',confirmed:true}
const yes=async()=>{}
function folder(t){const dir=mkdtempSync(join(tmpdir(),'fh-oh-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir}
function fixtureProgram(){
 return '#!'+process.execPath+'\n'+String.raw`
 const rl=require('node:readline').createInterface({input:process.stdin})
 const spec=DEFINITION
 if(process.argv[2]!=='mcp'||process.argv.length!==3||process.cwd()!==process.env.OPENHUMAN_WORKSPACE||Object.keys(process.env).some(x=>x.startsWith('FH_')))process.exit(10)
 rl.on('line',line=>{
  const {id,method,params:p}=JSON.parse(line)
  let result
  if(method==='initialize')result={serverInfo:{name:'openhuman-core',version:'fixture'},protocolVersion:'2025-06-18',capabilities:{tools:{},resources:{}}}
  else if(method==='notifications/initialized')return
  else if(method==='tools/list')result={tools:['agent.list_subagents','agent.run_subagent','searxng_search'].map(name=>({name,inputSchema:{type:'object',properties:{prompt:{},agent_id:{},query:{},max_results:{}}}}))}
  else if(method==='resources/read')result={contents:[{uri:p.uri,text:'Review this guide first.'}]}
  else if(method==='tools/call'){
   if(p.name==='agent.list_subagents')result={structuredContent:{definitions:[spec,{id:'unsafe',tool_scope:'wildcard',subagents:[]}]},content:[{type:'text',text:'private path'}]}
   else if(p.name==='agent.run_subagent'&&p.arguments.prompt==='Summarize public fixture')result={structuredContent:{agent_id:'advisor',response:'Draft fixture'}}
   else if(p.name==='searxng_search'&&p.arguments.query==='public test'&&process.env.OPENHUMAN_SEARXNG_BASE_URL==='http://127.0.0.1:8080')result={content:[{type:'text',text:JSON.stringify({logs:['local only'],result:{provider_id:'searxng',status:'ok',fallback_from:[],results:[{url:'https://example.org/page',title:'Fixture',snippet:'Lead only'}]}})}]}
  }
  if(!result)process.exit(11)
  process.stdout.write(JSON.stringify({id,jsonrpc:'2.0',result})+'\n')
 })
`.replace('DEFINITION',JSON.stringify(def))
}
function setup(t){
 const old=process.cwd();t.after(()=>process.chdir(old))
 const folderPath=folder(t),command=join(folderPath,process.platform==='win32'?'openhuman-core.exe':'openhuman-core')
 process.chdir(folderPath)
 const payload=fixtureProgram()
 if(process.platform==='win32'){
  // Windows cannot launch the Unix shebang fixture. Package the identical
  // script as a disposable Node single-executable application.
  writeFileSync('fixture.cjs',payload.slice(payload.indexOf('\n')+1))
  writeFileSync('fixture.json',JSON.stringify({main:'fixture.cjs',output:command}))
  execFileSync(process.execPath,['--build-sea','fixture.json'],{stdio:'pipe',timeout:30000})
 }else writeFileSync(command,payload,{mode:0o700})
 return {...grant,openhuman:{...grant.openhuman,command,sha256:sha(readFileSync(command))}}
}
test('OpenHuman refuses cross-company, stale, automatic, wrong scope and unsupported work',async()=>{
 const invalid=[{...job(cat),business:'def'},{...job(cat),agent:'Reviewer'},{...job(cat),automatic:true},job({...cat,command:'other'}),job({...cat,confirmed:false}),job({...permit,specialist:'../bad'}),job({...permit,delegate:false}),job({...permit,prompt:'x'.repeat(4001)}),job({...cat,mode:'memory.learn'}),job({...search,region:'IN'},'code')]
 for(const bad of invalid)assert.throws(()=>authorized(bad,grant))
 assert.throws(()=>authorized(job(permit),{...grant,openhuman:{enabled:true}}))
 assert.throws(()=>authorized(job(cat),{...grant,agents:[{...role,tools:['research']}]}))
 await assert.rejects(searchOpenHuman(job(search,'research'),grant,yes,'different',2))
 assert.deepEqual(credentials(grant,{FH_KEY_SEARCH:'no'},job(search,'research')),{})
 assert.deepEqual(credentials(grant,{FH_KEY_SEARCH:'no'},job(search,'code')),{})
 const meta={provider_id:'searxng',status:'ok',fallback_from:[]}
 for(const bad of [{provider_id:'other'},{status:'failed'},{fallback_from:['other']}]){
  assert.throws(()=>searchRows({result:{...meta,...bad,results:[]}},5))
 }
 assert.deepEqual(searchRows({...meta,results:[{url:'file:///secret'},{url:'http://bad.test'},{url:'https://example.org/path#foo'},{url:'https://example.org/path'}]},5),[{title:'',url:'https://example.org/path',description:''}])
})
test('Pinned Core and fresh stdio sessions isolate the role environment for catalog, guide, draft, research and code',async t=>{
 const c=setup(t)
 process.env.FH_KEY_SEARCH='fixture-secret';t.after(()=>delete process.env.FH_KEY_SEARCH)
 const spec=await runtime(job(cat),c)
 assert(!('FH_KEY_SEARCH' in spec.env))
 const seed=readFileSync(join(spec.env.HOME,'.openhuman','config.toml'),'utf8')
 assert.equal(seed,readFileSync(new URL('../worker/openhuman-defaults.toml',import.meta.url),'utf8'))
 for(const key of ['analytics_enabled','share_usage_data','capture_content','allow_download','auto_proactive'])assert(seed.includes(key+' = false'))
 const list=await perform(job(cat),c,yes)
 assert(list.includes(permit.definition));assert(list.includes('unsafe · Guide only'));assert(!list.includes('private path'))
 assert.equal(await perform(job({mode:'guide',specialist:'advisor',confirmed:true}),c,yes),'OpenHuman guide · advisor\nReview this guide first.')
 const phases=[]
 assert.equal(await perform(job(permit),c,async p=>phases.push(p)),'OpenHuman draft · advisor\nDraft fixture')
 assert.equal(phases.filter(x=>x?.externalModel).length,1)
 for(const action of ['research','code']){
  const r=await research(job(search,action),c,{verify:yes,request:()=>assert.fail('No Brave fallback')})
  assert.equal(r.pages,0);assert.equal(r.snippets,1);assert.match(r.report,/OpenHuman · SearXNG/);assert.match(r.report,/snippet only/)
 }
 const j=job({kind:'plan',queries:['public test'],origins:['https://example.org'],limit:2,cap:1,target:1,region:'ALL',retain:true,grant:true,engine:'openhuman'},'research')
 const policy={...c,researchOrigins:['https://example.org']}
 let saved
 await runPlan(j,policy,{verify:yes,save:async v=>{saved=v},search:(...a)=>searchOpenHuman(j,c,yes,...a),read:async()=>({engine:'HTTPS',extract:'Fixture body that was read from an authorized synthetic page. '.repeat(8)})})
 assert.equal(saved.rows.length,1);assert.equal(saved.rows[0].method,'HTTPS')
 writeFileSync(c.openhuman.command,'changed');await assert.rejects(openHuman(job(cat),c,yes),/changed/)
})
test('No second dispatch after revocation, changed specialist, nested tools or wrong result identity',async()=>{
 const attempts=[]
 const client=d=>({call:async(name,p)=>{attempts.push([name,p]);return name==='agent.list_subagents'?{definitions:[d]}:{agent_id:'other',response:'Do not accept'}}})
 for(const d of [{...def,id:'changed'},{...def,tool_scope:{named:['write']}},{...def,subagents:['child']},{...def,extra:true}]){
  await assert.rejects(specialist(job(permit),grant,yes,client(d)))
 }
 await assert.rejects(specialist(job(permit),grant,async p=>{if(p?.model)throw Error('revoked')},client(def)),/revoked/)
 assert(!attempts.some(a=>a[0]==='agent.run_subagent'))
 await assert.rejects(specialist(job(permit),grant,yes,client(def)),/incomplete/)
 assert.deepEqual(attempts.at(-1),['agent.run_subagent',{agent_id:'advisor',prompt:'Summarize public fixture'}])
})
test('Every business, all starter profiles and added subagents have distinct scope and no implied permission',async t=>{
 t.after(()=>hub.close());const d=folder(t);hub.init(d)
 const all=(await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 const ids=new Set()
 assert.equal(all.length,9)
 for(const c of all){
  assert.equal(c.studio.profiles.length,4)
  for(const a of [...c.studio.profiles,{name:'Nested specialist',tools:[]}]){
   ids.add(scopeId(c.id,a.name))
   assert(!a.tools.includes('openhuman'))
   const active={business:c.id,agents:[{...a,tools:['openhuman']}],openhuman:{enabled:true}}
   authorized({...job(cat),agent:a.name,business:c.id},active)
   assert(!JSON.stringify(publicState(active)).includes('command'))
  }
 }
 assert.equal(ids.size,45)
})
test('OpenHuman grants bind the connection to the operator, preserve other tools and avoid executing on change',t=>{
 const base=folder(t),cfg={c:structuredClone(grant)}
 const version=op=>policyVersion(base,()=>cfg,'abc',role.name,op)
 const first=version('openhuman');assert(first)
 cfg.c.openhuman.sha256='d'.repeat(64)
 assert.notEqual(first,version('openhuman'))
 cfg.c.openhuman.enabled=false;assert.equal(version('openhuman'),'')
})
test('Desktop permission flags allow exactly the reviewed executable and job state in addition to normal worker reads',async t=>{
 const entry=resolve('worker/desktop-child.mjs')
 const root=folder(t)
 const previous=process.cwd()
 const c=setup(t),dir=process.cwd()
 writeFileSync(join(dir,'worker.json'),JSON.stringify(c))
 const scope=resources(dir,c,job(cat),root)
 try{
  assert(scope.spawn)
  assert.deepEqual(scope.reads,[c.openhuman.command])
  const command="import {openHuman} from "+JSON.stringify(new URL('../worker/openhuman.mjs',import.meta.url).href)+";console.log(await openHuman("+JSON.stringify(job(cat))+","+JSON.stringify(c)+",async()=>{}))"
  const result=execFileSync(process.execPath,[...flags(entry,dir,scope),'--input-type=module','-e',command],{cwd:dir,encoding:'utf8',timeout:18000})
  assert(result.includes(permit.definition))
 }finally{scope.dispose();process.chdir(previous)}
})
test('Single grant, no private assignment context, quota accounting, review and no automatic delegates',async t=>{
 t.after(()=>hub.close());const d=folder(t);hub.init(d)
 const get=async()=>(await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies[0]
 const post=async(op,payload,pass=true)=>{
  const c=await get()
  const res=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({business:c.id,rev:c.rev,op,payload})}))
  const body=await res.json()
  assert.equal(res.ok,pass,body.error);return body.id
 }
 const c=await get(),a=c.studio.profiles[0]
 await post('profile',{...a,edit:true,memory:'private input',tools:['openhuman','research']})
 const id=await post('task',{title:'Do not forward',assignee:a.name})
 await post('queue',{action:'openhuman',id,params:permit,analyse:true},false)
 await post('queue',{action:'openhuman',id,params:permit,toolAuto:true},false)
 await post('queue',{action:'openhuman',id,params:{...permit,secret:'leak'}},false)
 await post('queue',{action:'openhuman',id,params:permit})
 assert.deepEqual(await hub.automaticQueue(),[])
 const {job:r}=await(await hub.work(c.id,'next')).json()
 assert(r&&!r.brief&&!r.files&&!r.attachments)
 assert(!JSON.stringify(r).includes('private input'))
 assert(!JSON.stringify(r).includes('Do not forward'))
 assert.equal((await hub.work(c.id,'check',{job:r.id,reserveModel:true})).status,200)
 assert.equal((await hub.work(c.id,'check',{job:r.id,reserveModel:true})).ok,false)
 assert.equal((await hub.work(c.id,'finish',{job:r.id,blocked:false,report:'Synthetic specialist response'})).status,200)
 assert.equal((await get()).tasks.find(t=>t.id===id).status,'In review')
 await post('move',{id,status:'Done'})
 assert.equal((await get()).tasks.find(t=>t.id===id).openHumanGuide,undefined)
 const guideId=await post('task',{title:'Planner guide',assignee:a.name})
 await post('queue',{action:'openhuman',id:guideId,params:{mode:'guide',specialist:'planner',confirmed:true}})
 const {job:g}=await(await hub.work(c.id,'next')).json()
 const report='OpenHuman guide · planner\nTrusted example after review'
 assert.equal((await hub.work(c.id,'finish',{job:g.id,blocked:false,report})).status,200)
 await post('move',{id:guideId,status:'Done'})
 const reviewed=(await get()).tasks.find(t=>t.id===guideId)
 assert.deepEqual(reviewed.openHumanGuide,{id:'planner',role:a.name})
 const profile=(await get()).studio.profiles[0]
 assert.deepEqual(profile.history,[])
 const skills=[{name:'Planner guide',body:report.split('\n')[1],origin:'OpenHuman '+guideId,enabled:true,jobs:['code','review']}]
 const save=async()=>{await post('profile',{...profile,edit:true,skills});return (await get()).studio.profiles[0].skills[0]}
 assert.equal((await save()).enabled,false)
 assert.equal((await save()).enabled,true)
 skills[0].body+=' changed'
 assert.equal((await save()).enabled,false)
 assert.equal((await get()).studio.profiles[1].skills?.length||0,0)
 const plan={kind:'plan',queries:['public test'],origins:['https://example.org'],limit:2,cap:1,target:1,region:'ALL',retain:true,grant:true,engine:'openhuman',assisted:false,modelQueries:false,resume:false,render:false}
 const searchId=await post('task',{title:'Search',assignee:a.name})
 await post('queue',{action:'research',id:searchId,params:{...plan,region:'IN'}},false)
 await post('queue',{action:'research',id:searchId,params:plan,toolAuto:true})
 const q=await hub.automaticQueue()
 assert.equal(q.length,1);assert(!q[0].research)
})
if(process.platform==='win32')test('Windows WSL launch descriptor fixes the interpreter, scope, distro and archive pin',async()=>{
 const command=join(process.env.SystemRoot,'System32','wsl.exe')
 const sha256='4788efd57d66ee43ae398c99875a2c84e006691e9fbefab60e5a22c0fb7fefce'
 const run=options=>runtime(job(cat),{...grant,openhuman:{...grant.openhuman,command,sha256,distro:'Demo01',...options}})
 const output=await run({})
 assert.equal(output.command,command)
 assert.deepEqual(output.args.slice(0,8),['--distribution','Demo01','--cd','/','--exec','/usr/bin/python3','-I','-c'])
 assert.equal(output.args[8],readFileSync('worker/openhuman-wsl.py','utf8'))
 assert.deepEqual(output.args.slice(9,11),['specialist',scopeId('abc','Engineer')])
 assert.equal(output.env.PATH,undefined)
 for(const invalid of [{command:'wsl.exe'},{sha256:'0'.repeat(64)},{distro:'-u root'}])await assert.rejects(run(invalid),/Re-register/)
})
else test('WSL launcher rejects an unverified archive, unexpected trees, linked folders and invalid scopes',t=>{
 const d=folder(t)
 const code=[
  "import runpy,io,sys,os",
  "from pathlib import Path",
  "m=runpy.run_path(sys.argv[1])",
  "root=Path(sys.argv[2]).resolve()",
  "dest=root/'0.64.15'",
  "def denied(fn):",
  " try: fn()",
  " except (ValueError,FileExistsError): return",
  " raise AssertionError('Accepted unsafe input')",
  "denied(lambda:m['install'](root,dest,io.BytesIO(b'not a release')))",
  "assert not dest.exists()",
  "dest.mkdir()",
  "(dest/'openhuman-core').write_text('synthetic')",
  "denied(lambda:m['verify'](dest))",
  "link=root/'linked'",
  "link.symlink_to(dest, target_is_directory=True)",
  "denied(lambda:m['folder'](link))",
  "denied(lambda:m['main'](root,['search','../other','YQ==']))",
  "assert not (root/'.founder-hub-core'/'profiles').exists()"
 ].join('\n')
 execFileSync('python3',['-I','-c',code,resolve('worker/openhuman-wsl.py'),d],{timeout:5000})
})

// Optional release qualification. Use a dedicated Linux x64 test user and the
// exact official archive. No installed Core, keys or account required.
if(process.env.FH_OPENHUMAN_ARCHIVE)test('Verified 0.64.15 Linux payload installs, lists specialists, reads guides and queries a synthetic SearXNG service',async t=>{
 const {session}=await import('../worker/openhuman.mjs')
 const {openSync,closeSync}=await import('node:fs')
 const {createServer}=await import('node:http')
 const home=folder(t)
 const loader=readFileSync('worker/openhuman-wsl.py','utf8').replace("Path(pwd.getpwuid(os.getuid()).pw_dir)","Path(sys.argv.pop(1))")
 assert(loader.includes('Path(sys.argv.pop(1))'))
 const launcher=['-I','-c',loader,home],command='/usr/bin/python3',env={LANG:'C.UTF-8'}
 const archive=openSync(process.env.FH_OPENHUMAN_ARCHIVE,'r')
 try{
  const result=execFileSync(command,[...launcher,'install'],{env,timeout:120000,stdio:[archive,'pipe','pipe']})
  assert.equal(result.toString().trim(),'FH-CORE-READY')
 }finally{closeSync(archive)}
 let requests=0
 const service=createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1:8080')
  if(req.method!=='GET'||u.pathname!=='/search'||u.searchParams.get('q')!=='synthetic fixture'){
   res.writeHead(404);res.end();return
  }
  requests++
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify({query:'synthetic fixture',number_of_results:1,results:[{title:'Fixture',url:'https://example.org/evidence',content:'Loopback evidence',engine:'fixture',engines:['fixture'],score:1}],unresponsive_engines:[]}))
 })
 await new Promise((ok,fail)=>service.once('error',fail).listen(8080,'127.0.0.1',ok))
 t.after(()=>{service.close();service.closeAllConnections()})
 const defaults=readFileSync('worker/openhuman-defaults.toml').toString('base64')
 const scope=scopeId('abc','Engineer')
 const run=(mode,fn)=>session({command,args:[...launcher,mode,scope,defaults],cwd:home,env},fn)
 await run('specialist',async client=>{
  const list=await specialist(job(cat),grant,yes,client)
  assert.match(list,/OpenHuman specialists · 14\n/)
  assert.match(list,/planner · Guide only/)
  for(const name of ['planner','critic']){
   const guide=await specialist(job({mode:'guide',specialist:name,confirmed:true}),grant,yes,client)
   assert(guide.startsWith('OpenHuman guide · '+name+'\n')&&guide.length>200)
  }
 })
 await run('search',async({call})=>{
  const page=await call('searxng_search',{query:'synthetic fixture',max_results:3})
  assert.deepEqual(searchRows(page,3),[{url:'https://example.org/evidence',description:'Loopback evidence',title:'Fixture'}])
 })
 assert.equal(requests,1)
 const settings=readFileSync(join(home,'.founder-hub-core','profiles',scope,'.openhuman','config.toml'),'utf8')
 for(const key of ['analytics_enabled','share_usage_data','allow_download'])assert(settings.includes(key+' = false'))
})
