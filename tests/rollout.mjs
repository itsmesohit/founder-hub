import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const run=promisify(execFile)
test('ECS rollout script probes prior and new revisions, restores bad rollout',{skip:process.platform==='win32'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'fh-release-'))
 const old='sha256:'+'0'.repeat(64),next='sha256:'+'1'.repeat(64)
 const script=await readFile('worker/deploy-ecs.yml','utf8')
 const production=await readFile('worker/deploy-production.yml','utf8')
 assert.equal(production,script.replaceAll('staging','production').replaceAll('STAGING_ROLE_ARN','PRODUCTION_ROLE_ARN'))
 const shell=script.slice(script.indexOf('          probe()'))
 const records=[]
 let revision='old',bad=false,high=false
 const s=createServer((req,res)=>{
  records.push([revision,req.url])
  res.end(JSON.stringify({errorRate:high&&revision==='new'?0.07:0.01,ok:!(bad&&req.url==='/smoke'&&revision==='new'),digest:revision==='old'?old:next}))
 })
 await new Promise(ok=>s.listen(0,'127.0.0.1',ok))
 t.after(async()=>{s.close();await rm(dir,{recursive:true,force:true})})
 const cmd=`
 set -euo pipefail
 service(){ cat revision; }
 aws(){
  if [[ "$2" == register-task-definition ]];then echo new; return 0;fi
  if [[ "$2" == update-service ]];then echo "$8" > revision; echo "$8" >> history; fi
  return 0
 }
 curl(){
  local rev
  rev=$(service)
  command curl -H "Revision: $rev" "$@"
 }
 echo old > revision
 old=old new=new
 `+shell
 s.prependListener('request',req=>{revision=req.headers.revision})
 const check=()=>run('bash',['-c',cmd],{cwd:dir,env:{PATH:process.env.PATH,prior:'example@'+old,ORIGIN:'http://127.0.0.1:'+s.address().port,DIGEST:next,CLUSTER:'test',SERVICE:'test',GITHUB_STEP_SUMMARY:join(dir,'summary')}})
 await check()
 assert.equal(revision,'new')
 bad=true
 await assert.rejects(check(),e=>e.code===1)
 assert.equal(revision,'old')
 assert.equal(await readFile(join(dir,'history'),'utf8'),'new\nnew\nold\n')
 bad=false;high=true
 await assert.rejects(check(),e=>e.code===1)
 assert.equal(revision,'old')
 assert.deepEqual(records.slice(-3),[['old','/health'],['old','/version'],['old','/smoke']])
})
