// Builds a synthetic passing candidate without Docker, network, a model or shared state.
// Only the fixed example below is executed by Node. Do not use untrusted input.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const {randomUUID}=require('node:crypto')
async function stage(dir){
 const {git,codeJob}=await import('../worker/engineering.mjs')
 const cfg=JSON.parse(fs.readFileSync(path.join(dir,'worker.json')))
 const agent=cfg.agents[0]
 const original=path.join(path.dirname(path.dirname(dir)),'fixture-source')
 fs.mkdirSync(path.join(original,'src'),{recursive:true})
 await git(original,['init','-b','main'])
 fs.writeFileSync(path.join(original,'src/add.mjs'),'export function add(a, b) { return a - b }\n')
 await git(original,['add','.'])
 await git(original,['-c','user.name=Offline QA','-c','user.email=demo@example.invalid','commit','-m','Base'])
 const repo={repo:'sample/calculator',path:original,base:'main',agents:[agent.name],paths:['src/'],imageId:'sha256:'+'0'.repeat(64),checks:[{name:'sum',command:'node test.mjs'}],allowDraftPR:false}
 cfg.repositories={web:repo}
 fs.writeFileSync(path.join(dir,'worker.json'),JSON.stringify(cfg))
 const job={...agent,id:randomUUID(),business:cfg.business,action:'code',params:{turns:7,project:'web',query:'',limit:3},agent:agent.name,analyse:true,brief:'Fix addition'}
 const turns=[{op:'read',path:'src/add.mjs'},{op:'replace',path:'src/add.mjs',before:'return a - b',after:'return a + b'},{op:'finish'}]
 const cwd=process.cwd()
 process.chdir(dir)
 try{
  await codeJob(job,cfg,{verify:async()=>{},ask:async()=>JSON.stringify(turns.shift()),checks:async where=>{
    const log=cp.execFileSync(process.execPath,['--input-type=module','-e',"import {add} from './src/add.mjs';if(add(3,2)!==5)process.exit(1); console.log('passed')"],{cwd:where,encoding:'utf8'})
    return [{name:'sum',exit:0,digest:'demo',log}]
   }})
   if(!job.candidate)throw Error('Missing candidate')
   console.log('Passed staged review fixture')
 }finally{process.chdir(cwd)}
}
stage(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
