import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {mkdtemp,mkdir,readFile,writeFile,rm,realpath,symlink} from 'node:fs/promises'
import {codeJob,pullJob,testTree,git,checkCandidate} from '../worker/engineering.mjs'
import {perform} from '../worker/worker.mjs'
import {research} from '../worker/research.mjs'
import {review} from '../worker/review.mjs'

const role={name:'JS child',tools:['code','pull','research'],model:'fixture',format:'Chat Completions',endpoint:'https://example.test/chat',secret:''}
const verify=async()=>{}
const setup=async t=>{
 const old=process.cwd(),root=await realpath(await mkdtemp(join(tmpdir(),'fh-fixture-')))
 process.chdir(root)
 t.after(async()=>{process.chdir(old);await rm(root,{recursive:true,force:true})})
 const path=join(root,'original')
 await mkdir(join(path,'src'),{recursive:true})
 await git(path,['init','-b','main'])
 await writeFile(join(path,'src','add.mjs'),'export const add=(a,b)=>a-b\n')
 await writeFile(join(path,'test.mjs'),"import {add} from './src/add.mjs';import assert from 'node:assert/strict';assert.equal(add(3,2),5)")
 await git(path,['add','.'])
 await git(path,['-c','user.name=QA','-c','user.email=test@example.test','commit','-m','baseline'])
 const repo={repo:'example/fake',path,base:'main',agents:[role.name],paths:['src/','test.mjs'],imageId:'sha256:'+'9'.repeat(64),checks:[{name:'test',command:'node --test test.mjs'}],allowDraftPR:true}
 const c={business:'a',repositories:{web:repo},agents:[role]}
 const job={id:randomUUID(),business:'a',action:'code',params:{turns:7,project:'web',query:'',limit:3},agent:role.name,analyse:true,brief:'private-fixture',...role}
 await writeFile('worker.json',JSON.stringify(c))
 return {c,job,root,repo}
}
const turns=(...steps)=>async()=>JSON.stringify(steps.shift())
const change=[{op:'read',path:'src/add.mjs'},{op:'replace',path:'src/add.mjs',before:'a-b',after:'a+b'},{op:'finish'}]
const ok=async()=>[{name:'test',exit:0,digest:'ok',log:'passed'}]
const candidateJob=async t=>{
 const f=await setup(t)
 await codeJob(f.job,f.c,{verify,ask:turns(...change),checks:ok})
 process.env.FH_KEY_PULL='fixture-test'
 const v=f.job.candidate
 const pull={...f.job,id:randomUUID(),action:'pull',analyse:false,params:{title:'Fix sum',candidate:v}}
 return {...f,pull,v}
}
test('Real Git clones, edits, stages, tests a fixed fixture, repairs and opens a review without touching the source',async t=>{
 const {job,c,repo,root}=await setup(t)
 // Only this fixed, synthetic Node fixture runs here. Stand in for the Docker CLI.
 const exits=[]
 const checks=(cwd,tree,r,verify)=>testTree(cwd,tree,r,verify,async(bin,args,options)=>{
  assert.equal(bin,'docker')
  if(args[0]!=='run')return {code:0,bytes:Buffer.from('rootless')}
  assert.ok(args.includes('--network=none')&&args.includes('--read-only')&&!args.includes('-v'))
  assert.ok(args.includes(repo.imageId))
  const tmp=await mkdtemp(join(root,'archive-'))
  execFileSync('tar',['-xf','-'],{cwd:tmp,input:options.input})
  assert.match(await readFile(join(tmp,'src/add.mjs'),'utf8'),/^export const add=\(a,b\)=>a[-+]b\n+$/)
  let code=0,bytes
  try{bytes=execFileSync(process.execPath,['--test','test.mjs'],{cwd:tmp,env:{PATH:process.env.PATH},stdio:'pipe'})}catch(e){code=e.status;bytes=e.stdout}
  exits.push(code)
  return {code,bytes}
 })
 const report=await codeJob(job,c,{verify,checks,ask:turns(change[0],{op:'write',path:'src/add.mjs',text:'export const add=(a,b)=>a-b\n\n'},{op:'test'},change[1],change[2])})
 assert.deepEqual(exits,[1,0])
 assert.match(report,/Ready for local review/)
 assert.doesNotMatch(report,/private-fixture/)
 assert.equal(await git(repo.path,['status','--porcelain']),'')
 const {cwd,branch}=await checkCandidate(c,job.candidate)
 assert.equal(await git(cwd,['rev-parse',branch]),job.candidate.sha)
 assert.equal(await git(cwd,['remote']),'')
 assert.match(await git(cwd,['diff','--cached']),/a\+b/)
 await review('status',job.id)
 await writeFile(join(cwd,'src/add.mjs'),'changed')
 await assert.rejects(checkCandidate(c,job.candidate),/Local changes/)
})
test('Coding rejects arbitrary commands, unsafe paths, symlinks and role changes',async t=>{
 const {c,job,repo}=await setup(t)
 for(const path of ['../worker.json','.git/config','src/.env','src/../../abc','src/.github/workflows/deploy.yml','src/secret.pem','elsewhere.txt']){
  await assert.rejects(codeJob({...job,id:randomUUID()},c,{verify,ask:turns({op:'write',path,text:'bad'})}),/outside/)
 }
 await assert.rejects(codeJob({...job,id:randomUUID()},c,{verify,ask:turns({op:'shell',text:'exit 1'})}),/supported/)
 await assert.rejects(codeJob({...job,agent:'other'},c,{verify}),/Enable this role/)
 if(process.platform==='win32'){
  // A tracked symlink has mode 120000 even on Windows checkouts without link privileges.
  const object=await git(repo.path,['hash-object','-w','--stdin'],{input:'../worker.json'})
  await git(repo.path,['update-index','--add','--cacheinfo','120000,'+object+',src/pointer'])
 }else{
  await symlink('../worker.json',join(repo.path,'src','pointer'))
  await git(repo.path,['add','.'])
 }
 await git(repo.path,['-c','user.name=QA','-c','user.email=test@example.test','commit','-m','link'])
 await assert.rejects(codeJob(job,c,{verify}),/symlinks/)
})
test('No candidate on failed checks, empty diff or lost authorization',async t=>{
 const {c,job}=await setup(t)
 const checks=async()=>[{name:'test',exit:1,log:'failed'}]
 job.params.turns=3
 assert.match(await codeJob(job,c,{verify,ask:turns(...change),checks}),/^NEEDS_INPUT Check test failed/)
 assert.equal(job.candidate,undefined)
 await assert.rejects(codeJob({...job,id:randomUUID()},c,{verify:async()=>{throw Error('stopped')}}),/stopped/)
 assert.match(await codeJob({...job,id:randomUUID()},c,{verify,ask:turns(change[2],change[2],change[2]),checks:ok}),/^NEEDS_INPUT/)
})
test('Only a matching, clean, locally authorized commit can become a GitHub draft. No replay.',async t=>{
 const {c,pull,v}=await candidateJob(t)
 const calls=[]
 let head=''
 const remote=async(cwd,name,ref,auth,push)=>{
  assert.equal(name,v.repo)
  if(ref==='main')return v.baseSha
  assert.equal(ref,'founder/'+v.job)
  if(push){assert.equal(push,v.sha);head=push;calls.push('push')}
  return head
 }
 const request=async(url,options)=>{
  assert.equal(url,'https://api.github.com/repos/example/fake/pulls')
  const data=JSON.parse(options.body)
  assert.equal(data.draft,true)
  assert.equal(data.base,v.base)
  assert.doesNotMatch(options.body,/private-fixture/)
  calls.push('draft')
  return Response.json({number:12,html_url:'https://github.com/example/fake/pull/12',draft:true,head:{sha:v.sha,ref:'founder/'+v.job,repo:{full_name:v.repo}},base:{sha:v.baseSha,ref:v.base}},{status:201})
 }
 const checks=async()=>{calls.push('retest');return ok()}
 const text=await pullJob(pull,c,{verify,remote,request,checks})
 assert.match(text,/fake\/pull\/12/)
 assert.deepEqual(calls,['retest','push','draft'])
 head=''
 await assert.rejects(pullJob(pull,c,{verify,remote,request,checks}),/publication record/)
 assert.deepEqual(calls,['retest','push','draft','retest'])
})
test('PR stops on stale SHA, stale base, changed policy, disabled permission or failed retest',async t=>{
 const {c,pull,v,repo}=await candidateJob(t)
 const opts={verify,checks:ok,remote:async()=>''}
 await assert.rejects(pullJob({...pull,params:{...pull.params,candidate:{...v,sha:'0'.repeat(40)}}},c,opts),/Candidate/)
 await assert.rejects(pullJob(pull,c,opts),/base has moved/)
 await assert.rejects(pullJob(pull,c,{...opts,checks:async()=>[]}),/Recheck failed/)
 repo.allowDraftPR=false
 await assert.rejects(pullJob(pull,c,opts),/Enable draft/)
 repo.checks[0].command='changed'
 await assert.rejects(pullJob(pull,c,opts),/checks changed/)
})
test('Search never sends private brief, cookies or repo content and labels snippets separately',async()=>{
 process.env.FH_KEY_SEARCH='search-test'
 const job={business:'a',agent:role.name,brief:'very-private',action:'research',params:{query:'JS version',limit:3}}
 const c={business:'a',agents:[role],researchOrigins:['https://allowed.example']}
 const request=async(url,opts)=>{
  assert.equal(new URL(url).searchParams.get('q'),job.params.query)
  assert.doesNotMatch(url+JSON.stringify(opts),/very-private/)
  return Response.json({web:{results:[{url:'file:///etc/passwd'},{url:'https://other.example',description:'text'},{url:'https://allowed.example/page',title:'Title'},{url:'https://allowed.example/page#also'}]}})
 }
 const read=async pages=>{assert.equal(pages.length,1);assert.equal(pages[0].url,'https://allowed.example/page');pages[0].extract='content'}
 const r=await research(job,c,{verify,request,read})
 assert.match(r.report,/Page read/);assert.match(r.report,/Search snippet only/);assert.doesNotMatch(r.report,/passwd/)
 await assert.rejects(perform({...job,business:'b'},c,verify),/Incorrect business/)
 await assert.rejects(research(job,{...c,agents:[]},{verify,request,read}),/not enabled/)
})
test('Agent with combined research and code receives sources and retains evidence. The checkout is isolated per job.',async t=>{
 const {job,c}=await setup(t)
 job.params.query='Public arithmetic docs'
 const search=async()=>({context:'untrusted-evidence',sources:'[1] Search snippet only https://example.test'})
 async function candidate(j){
  const commands=turns(...change)
  const text=await codeJob(j,c,{verify,search,checks:ok,ask:async(a,b,prompt)=>{
   assert.match(prompt,/untrusted-evidence/)
   return commands()
  }})
  assert.match(text,/Search snippet only/)
  return (await checkCandidate(c,j.candidate)).cwd
 }
 const [one,two]=await Promise.all([candidate(job),candidate({...job,id:randomUUID()})])
 assert.notEqual(one,two)
})
test('PR interrupted after push reports ambiguity and never posts a PR',async t=>{
 const {c,pull,v}=await candidateJob(t)
 let pushed=false
 const remote=async(cwd,name,ref,auth,push)=>{if(push)pushed=true;return ref==='main'?v.baseSha:''}
 await assert.rejects(pullJob(pull,c,{checks:ok,remote,request:async()=>assert.fail('No POST'),verify:async()=>{if(pushed)throw Error('revoked')}}),/Publication unconfirmed/)
 assert.equal(pushed,true)
})
import {selectChecks} from '../worker/engineering.mjs'
test('Affected tests and changed paths add fixed checks without replacing required checks',()=>{
 const repo={checks:[{name:'baseline'}],testRules:[{name:'cart',paths:['tests/cart.js'],command:'test cart'},{name:'web',paths:['src/'],command:'test web'}]}
 assert.deepEqual(selectChecks(repo,['src/cart.js'],['tests/cart.js']).checks.map(x=>x.name),['baseline','cart','web'])
 assert.deepEqual(selectChecks(repo,['src-old/foo']).checks,repo.checks)
 assert.throws(()=>selectChecks({...repo,testRules:[{name:'baseline',paths:['tests/'],command:'true'}]},[]))
})
test('Independent review sees only diff and assignment, blocks changes, verifies identity and reuses checks for PR',async t=>{
 const {job,c,repo}=await setup(t)
 repo.requireReview=true
 repo.reviewers=['QA']
 repo.testRules=[{name:'targeted',paths:['src/'],command:'node test.mjs'}]
 c.agents.push({...role,name:'QA',tools:['review']})
 await assert.rejects(codeJob(job,c,{verify}),/reviewer/)
 job.reviewer={agent:'QA',brief:'Review role',assignment:'Fix sum',format:role.format,model:'review'}
 job.params.reviewer='QA'
 job.files=[{data:'hidden-file'}]
 const checks=async(cwd,tree,r)=>r.checks.map(k=>({name:k.name,log:'private-output',digest:'result',exit:0}))
 for(const verdict of ['changes','pass']){
  const write=turns(...change)
  const ask=async(a,b,prompt)=>{
   if(a.agent!==job.reviewer.agent)return write()
   assert.doesNotMatch(prompt+JSON.stringify(a),/private-fixture|private-output|hidden-file/)
   assert.match(prompt,/a\+b/)
   assert.match(prompt,/targeted/)
   return JSON.stringify({verdict,findings:verdict==='changes'?['fix edge case']:[]})
  }
  job.id=randomUUID()
  const report=await codeJob(job,c,{verify,checks,ask})
  if(verdict==='changes'){assert.match(report,/^NEEDS_INPUT .*fix edge case/s);assert.equal(job.candidate,undefined)}
  else{
   assert.match(report,/Independent review passed/)
   assert.equal(job.candidate.reviewer,'QA')
   const reviewed=await checkCandidate(c,job.candidate,job.agent,'pull')
   assert.deepEqual(reviewed.repo.checks.map(x=>x.name),['test','targeted'])
   await assert.rejects(checkCandidate(c,{...job.candidate,reviewer:'Else'}),/Candidate/)
  }
 }
})
test('Mapped coding job loads only allowed guides and requires a map entry for new code',async t=>{
 const {job,c,repo}=await setup(t)
 repo.maintenance=true
 repo.paths.push('AGENTS.md','PROJECT.json')
 const a={id:'sum',goal:'Addition',entry:'src/add.mjs',files:[],tests:['test.mjs'],checks:['test'],guide:'restricted.md',risk:'precision',rollback:'git revert'}
 const map={version:1,product:'Fixture',users:'testers',areas:[a]}
 for(const [file,data] of [['AGENTS.md','Maintenance fixture'],['PROJECT.json',JSON.stringify(map)],['restricted.md','HIDDEN-GUIDE']])await writeFile(join(repo.path,file),data)
 await git(repo.path,['add','.'])
 await git(repo.path,['-c','user.name=Test','-c','user.email=test@example.test','commit','-m','map'])
 const script=turns({op:'write',path:'src/util.mjs',text:'export const n=1'},change[2],{op:'read',path:'PROJECT.json'},{op:'write',path:'PROJECT.json',text:JSON.stringify({...map,areas:[{...a,files:['src/util.mjs']}]})},change[2])
 let caught=false
 const report=await codeJob(job,c,{verify,checks:ok,ask:async(a,b,prompt)=>{
  assert.match(prompt,/Maintenance fixture/)
  assert.doesNotMatch(prompt,/HIDDEN-GUIDE/)
  if(prompt.includes('Add changed files'))caught=true
  return script()
 }})
 assert.equal(caught,true)
 assert.match(report,/Maintenance map checked/)
})

import {register} from '../buildtools/sample-studio.mjs'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
test('Sample Studio offline round regression fails first, retry and conflict pass in a detached tested tree, original edits survive',async t=>{
 const {job,c,root}=await setup(t)
 const project=await register(join(root,'synthetic'),'sha256:'+'1'.repeat(64))
 project.agents=[role.name]
 c.repositories.web=project
 const ts=fileURLToPath(new URL('../src/node_modules/typescript/bin/tsc',import.meta.url))
 // Never execute generated commands. These inputs are the built-in synthetic files only.
 const run=(cwd,args)=>spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:20000,env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot}})
 assert.equal(run(project.path,['unit.mjs']).status,0)
 const first=run(project.path,['integration.mjs'])
 assert.equal(first.status,1)
 assert.match(first.stderr,/duplicate round import/)
 const local=join(project.path,'src/save.mts')
 await writeFile(local,'// owner edit')
 const checks=async(cwd,tree,policy)=>{
  assert.notEqual(cwd,project.path)
  assert.equal(tree,await git(cwd,['write-tree']))
  const results=[]
  const commands=[['unit.mjs'],['integration.mjs'],[ts,'--strict','--noEmit','--target','es2022','src/save.mts'],[ts,'--target','es2022','--outDir',join(root,'dist'),'src/save.mts']]
  for(const [i,args] of commands.entries()){
   const res=run(cwd,args)
   assert.equal(res.status,0,res.stderr+res.stdout)
   results.push({name:policy.checks[i].name,exit:res.status,log:res.stdout,digest:'fixture'})
  }
  assert.equal(run(cwd,['--check',join(root,'dist/save.mjs')]).status,0)
  return results
 }
 const patch={op:'replace',path:'src/save.mts',before:'rows.push',after:"const old=rows.find(r=>r.id===round.id)\n  if(old)return old.score===round.score?'duplicate':'conflict'\n  rows.push"}
 const ask=()=>turns({op:'read',path:patch.path},patch,{op:'finish'})
 await codeJob(job,c,{ask:ask(),checks,verify})
 const {cwd,tree,dir}=await checkCandidate(c,job.candidate)
 assert.equal(await readFile(local,'utf8'),'// owner edit')
 const review=JSON.parse(await readFile(join(dir,'review.json')))
 assert.equal(review.tree,tree)
 assert.equal(review.checks.length,4)
 if(process.env.FOUNDER_BROWSER_LAB==='1'||process.env.FH_BROWSER_LAB==='1'){
  const {roundTrip}=await import('../buildtools/round-trip.mjs')
  // This lab compiles and runs only the fixed sample generated in this test.
  await roundTrip(join(root,'dist/save.mjs'))
  assert.equal((await checkCandidate(c,job.candidate)).tree,tree)
 }
 await writeFile(join(cwd,patch.path),'// edited')
 await assert.rejects(checkCandidate(c,job.candidate),/Local changes/)
 project.baseSha='2'.repeat(40)
 await assert.rejects(codeJob({...job,id:randomUUID()},c,{ask:ask(),checks,verify}),/base has moved/)
})
test('Dropped push or PR response reconciles by exact branch, SHA and GitHub link with no duplicate posting',async t=>{
 const {c,pull,v}=await candidateJob(t)
 let tip='',pushes=0,gets=0,rows=[]
 const remote=async(cwd,name,ref,auth,push)=>{
  if(push){tip=push;pushes++;throw Error('lost response')}
  return ref===v.base?v.baseSha:tip
 }
 const request=async(url,o)=>{
  assert.equal(o.method,'GET');gets++
  assert.equal(new URL(url).searchParams.get('head'),'example:founder/'+v.job)
  return Response.json(rows)
 }
 const run=()=>pullJob(pull,c,{verify,remote,request,checks:ok})
 await assert.rejects(run(),/unconfirmed/)
 await assert.rejects(run(),/unconfirmed/)
 rows=[{number:8,html_url:'https://github.com/example/fake/pull/8',state:'open',draft:true,head:{ref:'founder/'+v.job,sha:'0'.repeat(40),repo:{full_name:v.repo}},base:{ref:v.base,sha:v.baseSha}}]
 await assert.rejects(run(),/unconfirmed/)
 rows[0].head.sha=v.sha
 assert.match(await run(),/Existing draft verified/)
 assert.equal(pushes,1)
 assert.equal(gets,3)
})

test('A candidate pins the exact review evidence and rejects edited check results before a draft',async t=>{
 const {c,v,pull}=await candidateJob(t)
 const {dir,cwd}=await checkCandidate(c,v)
 const file=join(dir,'review.json'),original=await readFile(file,'utf8'),entry=JSON.parse(original)
 assert.match(entry.receipt,/^[a-f0-9]{64}$/)
 assert.ok((await git(cwd,['show','-s','--format=%B',v.sha])).endsWith(entry.receipt))
 for(const change of [r=>{r.checks[0].digest='another'},r=>{r.affected=['unrelated']},r=>{delete r.receipt}]){
  const revised=structuredClone(entry)
  change(revised)
  await writeFile(file,JSON.stringify(revised))
  let writes=0
  await assert.rejects(pullJob(pull,c,{verify,checks:ok,remote:async()=>{writes++},request:async()=>{writes++}}),/Review evidence changed/)
  assert.equal(writes,0)
 }
 await writeFile(file,original)
 assert.equal((await checkCandidate(c,v)).cwd,cwd)
})

test('Reciprocal frontend and API policies pin the shared contract and hold both reviews after drift',async t=>{
 const {c,repo,job,root}=await setup(t)
 const api=join(root,'api')
 await git(root,['clone','--no-local',repo.path,api])
 const commit=async(path,version)=>{
  await writeFile(join(path,'src/contract.json'),JSON.stringify({version}))
  await git(path,['add','src/contract.json'])
  await git(path,['-c','user.email=local@example.invalid','-c','user.name=Local','commit','-m','contract '+version])
  return git(path,['rev-parse','HEAD'])
 }
 const file='src/contract.json'
 repo.baseSha=await commit(repo.path,1)
 const peer=c.repositories.api={...repo,repo:'example/api',path:api,baseSha:await commit(api,1)}
 repo.contract={project:'api',file,peerSha:peer.baseSha}
 peer.contract={project:'web',file,peerSha:repo.baseSha}
 const build=async(project,steps=change)=>{
  const next={...job,id:randomUUID(),params:{...job.params,project}}
  await codeJob(next,c,{verify,ask:turns(...steps),checks:ok})
  return next.candidate
 }
 const web=await build('web'),service=await build('api')
 for(const v of [web,service])assert.ok((await checkCandidate(c,v)).tree)
 await assert.rejects(build('api',[{op:'read',path:file},{op:'replace',path:file,before:'1',after:'2'},{op:'finish'}]),/contract differs/)
 await commit(api,2)
 for(const v of [web,service])await assert.rejects(checkCandidate(c,v),/contract base has moved/)
})
