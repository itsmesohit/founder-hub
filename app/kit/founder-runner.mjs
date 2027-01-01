// Founder Hub companion. Requires Node.js 24. No packages or stored service keys.
import { readFile, writeFile, mkdtemp, rm, open, appendFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile,spawn } from 'node:child_process'
import { promisify } from 'node:util'
const run=promisify(execFile)
const safeId=v=>typeof v==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v)
const check=(cond,msg)=>{if(!cond)throw Error(msg)}
const load=async path=>JSON.parse(await readFile(path,'utf8'))
const printable=s=>JSON.stringify(s).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'')
const [path,mode='--preview',target,...extra]=process.argv.slice(2)
const checkJobs=pack=>{
 check(pack.schema==='founder-jobs-1'&&safeId(pack.business)&&typeof pack.name==='string','Unknown pack')
 check(Array.isArray(pack.jobs)&&pack.jobs.length&&pack.jobs.length<=20,'Expected 1–20 jobs')
 const seen=new Set()
 for(const job of pack.jobs){
   check(safeId(job.id)&&!seen.has(job.id)&&Number.isFinite(Date.parse(job.updated)),'Invalid or duplicate ID')
   check(typeof job.title==='string'&&job.title.trim().length<=140&&typeof job.role==='string'&&typeof job.brief==='string'&&job.brief.length<=95000,'Invalid brief')
   seen.add(job.id)
 }
}
async function draft(job){
 const dir=await mkdtemp(join(tmpdir(),'founder-job-'))
 try{
  const answer=join(dir,'draft.txt')
  await new Promise((resolve,reject)=>{
    const p=spawn('codex',['exec','--sandbox','read-only','--ignore-user-config','--ephemeral','--skip-git-repo-check','--output-last-message',answer,'-'],{cwd:dir,timeout:900000,stdio:['pipe','ignore','ignore']})
    p.on('error',reject)
    p.stdin.on('error',reject)
    p.on('close',code=>code===0?resolve():reject(Error('Codex failed')))
    p.stdin.end('Produce an internal text draft under 12000 characters. Work from the brief alone. Do not use external services, browse, read local files or run commands. Label unknowns and proposed checks.\n\n'+job.brief)
  })
  const evidence=(await readFile(answer,'utf8')).trim()
  check(evidence.length>0&&evidence.length<17750,'Empty or oversized result')
  return {id:job.id,updated:job.updated,evidence:'Codex draft • '+job.role+'\n\n'+evidence}
 }finally{await rm(dir,{force:true,recursive:true})}
}
async function paperclip(pack){
 check(safeId(target),'Specify the exact target company ID.')
 const cli=async(...args)=>JSON.parse((await run('paperclipai',[...args,'--json'],{timeout:60000,maxBuffer:16777216})).stdout)
 const companies=await cli('company','list')
 check(companies.some(c=>c.id===target&&c.name===pack.name),'Target ID or company name does not match the job pack.')
 const receipt='paperclip-receipts.jsonl'
 const previous=await readFile(receipt,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e})
 const remote=await cli('issue','list','-C',target)
 check(Array.isArray(remote),'Cannot check remote tasks.')
 for (const job of pack.jobs){
  const ref='[FH-'+job.id+']'
  if(previous.includes(ref)||remote.some(t=>t.title?.includes(ref))){console.log('Already sent or pending reconciliation',ref);continue}
  // Reserve the reference before issuing the write. Reconcile an ambiguous result manually.
  await appendFile(receipt,JSON.stringify({ref,status:'attempt',target})+'\n',{mode:0o600})
  const issue=await cli('issue','create','-C',target,'--title',ref+' '+job.title,'--status','backlog','--description',job.brief)
  check(issue.id&&issue.companyId===target,'Verify the remote write before proceeding')
  await appendFile(receipt,JSON.stringify({ref,issue:issue.id,target,status:'created'})+'\n',{mode:0o600})
  console.log('Backlog issue created',ref)
 }
}
async function main(){
 check(path&&!extra.length&&['--preview','--paperclip','--run'].includes(mode)&&(!target||mode==='--paperclip'),'Use node founder-runner.mjs jobs.json [--run | --paperclip COMPANY_ID]')
 const pack=await load(path);checkJobs(pack)
 console.log('Company',printable(pack.name),'Jobs',pack.jobs.length)
 for(const j of pack.jobs)console.log(printable(j.role),printable(j.title))
 if(mode==='--preview'){console.log('Preview only. Check each brief before dispatch.');return}
 if(mode==='--paperclip'){await paperclip(pack);return}
 const out=await open('results.json','wx',0o600)
 const results=[],failed=[]
 const tasks=pack.jobs.slice()
 const next=async()=>{while(tasks.length){
   const job=tasks.shift()
   try{results.push(await draft(job));console.log('Draft ready',job.id)}
   catch{failed.push(job.id);console.error('Job failed',job.id)}
 }}
 try{
  await Promise.all([next(),next()])
  await out.writeFile(JSON.stringify({schema:'founder-results-1',business:pack.business,results,failed},null,2))
 }finally{await out.close()}
 if(failed.length){console.error('Check your CLI version, authentication and local sandbox. Successful jobs can be imported separately.');process.exitCode=2}
}
main().catch(e=>{console.error(e.code==='EEXIST'?'Move the old results.json before a new run.':e.cmd?'Paperclip command failed. Check its state and the receipt log before retrying.':e.message);process.exitCode=1})
