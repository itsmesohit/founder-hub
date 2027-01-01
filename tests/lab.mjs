import {test} from 'node:test'
import assert from 'node:assert/strict'
import {worktree,investigate,reproduce} from '../buildtools/engineering-lab.mjs'
import studio from '../app/studio-host.cjs'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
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
