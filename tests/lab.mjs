import {test} from 'node:test'
import assert from 'node:assert/strict'
import {worktree,investigate,reproduce,patchLeaf,undoLeaf} from '../buildtools/engineering-lab.mjs'
import studio from '../app/studio-host.cjs'
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
test('Separate worktrees share a head without changing the active branch and the incident parser omits log text',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'fh-lab-'))
 t.after(()=>rmSync(cwd,{force:true,recursive:true}))
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim()
 git('init','-q','-b','main')
 writeFileSync(join(cwd,'input.txt'),'before')
 git('add','.');git('-c','user.email=local@example.invalid','-c','user.name=Test','commit','-qm','initial')
 const a=worktree(cwd),b=worktree(cwd)
 t.after(()=>{for(const job of [a,b])rmSync(dirname(job.path),{recursive:true,force:true})})
 assert.equal(a.head,b.head);assert.notEqual(a.branch,b.branch);assert.equal(git('branch','--show-current'),'main')
 assert.equal(git('status','--porcelain'),'')
 const finding=investigate('TS\nerror TS2345 secret\nAssertionError\n500')
 assert.deepEqual(finding.findings.map(f=>f.cause),['build','test','service'])
 assert(!JSON.stringify(finding).includes('secret'))
})
test('Guest input stays inside the guest screen and uses a fixed command list',()=>{
 assert.throws(()=>studio.action({op:'click',x:1280,y:0}))
 assert.throws(()=>studio.action({op:'shell',text:'test'}))
 assert.throws(()=>studio.action({op:'key',key:'ctl+s;id'}))
 assert.deepEqual(studio.action({op:'click',x:3,y:7}),['xdotool','mousemove','3','7','click','1'])
})
if(process.env.FH_CHROMIUM)test('Chromium replays a local interaction and catches an intentional screenshot regression',async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'fh-render-'))
 let color='green'
 const server=createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end('<title>Test</title><h1 style="color:'+color+'">Form</h1><button onclick="this.textContent=123">Press</button>')})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 t.after(()=>{server.close();rmSync(cwd,{recursive:true,force:true})})
 const input={url:'http://127.0.0.1:'+server.address().port,steps:[{css:'button',action:'click'},{css:'button',action:'expect',text:'123'}]}
 const path=join(cwd,'base.png')
 const note=await reproduce(input,path,true)
 assert.equal(note.seo.h1,1);assert.equal(note.seo.description,false)
 assert((await reproduce(input,path)).match)
 color='red'
 assert.equal((await reproduce(input,path)).match,false)
})


test('A disconnected Studio keeps the checkpoint held and another window must reclaim before explicitly resuming',()=>{
 const job={owned:'',held:false}
 const act=(who,operation)=>studio.handoff(job,who,operation)
 assert.ok(act('a','take'))
 assert.ok(!act('b','take'))
 assert.ok(act('a','disconnect'))
 assert.ok(job.owned)
 job.held=true
 assert.ok(!act('a','resume'));assert.ok(!act('b','resume'))
 assert.ok(act('b','take'))
 job.inputPending=true
 assert.ok(!act('b','resume'))
 assert.ok(!act('a','disconnect'))
 job.inputPending=false
 assert.ok(act('b','resume'))
 assert.equal(job.owned,'')
})

test('Guest frames expire after five seconds and authorize a single action by the current input owner only',()=>{
 let now=100
 const frames=studio.guestFrames(()=>now)
 const c={held:true,owned:'a',abort:new AbortController()}
 const create=(held=true)=>frames.record(c,'a','guest',now,held).token
 const action=token=>frames.consume(c,'a','guest',token)
 const valid=create()
 assert.equal(action(valid),true);assert.equal(action(valid),false)
 const old=create();now+=5000
 assert.equal(action(old),false)
 assert.equal(action(create(false)),false)
 assert.equal(frames.consume(c,'b','guest',create()),false)
 assert.equal(frames.consume(c,'a','changed',create()),false)
 const disconnected=create()
 studio.handoff(c,'a','disconnect')
 assert.equal(action(disconnected),false)
 studio.handoff(c,'b','take')
 const takeover=frames.record(c,'b','guest',now,true)
 c.abort.abort()
 assert.equal(frames.consume(c,'b','guest',takeover.token),false)
 assert.throws(()=>create())
})

test('A reviewed dependency patch changes one direct leaf, rejects drift and restores the original bytes',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'fh-update-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim()
 git('init','-q','-b','main')
 git('config','core.autocrlf','false')
 const pkg={name:'fixture',version:'1.0.0',dependencies:{sample:'~1.2.0'}}
 const item=n=>({version:'1.2.'+n,license:'MIT',resolved:'https://registry.npmjs.org/sample/-/sample-1.2.'+n+'.tgz',integrity:'sha512-'+Buffer.alloc(64,n).toString('base64')})
 const key='node_modules/sample',before={lockfileVersion:3,packages:{'':pkg,[key]:item(1)}}
 const text=JSON.stringify(before,null,2)+'\n'
 writeFileSync(join(cwd,'package.json'),JSON.stringify(pkg))
 writeFileSync(join(cwd,'package-lock.json'),text)
 git('add','.');git('-c','user.email=local@example.invalid','-c','user.name=Lab','commit','-qm','initial')
 const after=structuredClone(before)
 after.packages[key]=item(2)
 for(const edit of [
  d=>d.packages[key].license='UNKNOWN',d=>d.packages[key]=item(0),
  d=>d.packages[key].version='1.3.1',d=>d.packages[key].hasInstallScript=true,
  d=>d.packages[key].integrity=before.packages[key].integrity,d=>d.packages[''].version='2.0.0'
 ]){
  const bad=structuredClone(after);edit(bad);assert.throws(()=>patchLeaf(cwd,bad))
 }
 const result=patchLeaf(cwd,after)
 t.after(()=>rmSync(dirname(result.path),{recursive:true,force:true}))
 assert.equal(result.license,'MIT')
 const file=join(result.path,'package-lock.json')
 const changed=readFileSync(file,'utf8')
 assert.deepEqual(JSON.parse(changed),after)
 assert.equal(git('-C',result.path,'diff','--name-only'),'package-lock.json')
 assert.equal(git('status','--porcelain'),'')
 assert.throws(()=>undoLeaf(cwd,result),/branch/)
 writeFileSync(file,changed+'\n')
 assert.throws(()=>undoLeaf(result.path,result),/changed since/)
 assert.equal(readFileSync(file,'utf8'),changed+'\n')
 writeFileSync(file,changed)
 assert.equal(undoLeaf(result.path,result).restored,result.original)
 assert.equal(readFileSync(file,'utf8'),text)
 assert.equal(git('-C',result.path,'status','--porcelain'),'')
 assert.equal(git('branch','--show-current'),'main')
})

test('Developer preview is restricted to the authorized loopback port and read requests',()=>{
 for(const x of ['80','-1','65536','3000/path','3000@host','03000',3000])assert.throws(()=>studio.projectOrigin(x))
 const origin=studio.projectOrigin('5173')
 const ok={url:origin+'/api/items',method:'GET',resourceType:'xhr'}
 assert(studio.allowProject(origin,ok))
 for(const change of [{method:'POST'},{resourceType:'subFrame'},{url:'http://127.0.0.1:3000/'},{url:'file:///x'},{url:'http://other@127.0.0.1:5173/'},{url:'ws://127.0.0.1:5173'}])
  assert(!studio.allowProject(origin,{...ok,...change}))
})
