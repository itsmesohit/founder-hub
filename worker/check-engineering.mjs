// Offline end-to-end preflight. Creates a throwaway Git project and never
// contacts Founder Hub, a model, a remote repository, or a search service.
import {mkdtemp,realpath,writeFile,mkdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {codeJob,git,checkCandidate,insist} from './engineering.mjs'
import {review} from './review.mjs'

process.umask(0o077)
const initial=process.cwd()
const tmp=await realpath(await mkdtemp(join(tmpdir(),'founder-check-')))
try{
 const imageId=process.argv[2]
 insist(/^sha256:[0-9a-f]{64}$/.test(imageId),'Usage: node check-engineering.mjs sha256:IMAGE_ID')
 process.chdir(tmp)
 const path=join(tmp,'fixture')
 await mkdir(path)
 await git(path,['init','-b','main'])
 await writeFile(join(path,'result.txt'),'wrong')
 await git(path,['add','result.txt'])
 await git(path,['-c','user.name=Worker check','-c','user.email=local@example.test','commit','-m','Test baseline'])
 const repo={path,agents:['Fixture'],repo:'example/fixture',base:'main',paths:['result.txt'],imageId,checks:[{name:'contents',command:'test "$(cat result.txt)" = correct'}]}
 const policy={business:'local',agents:[{name:'Fixture',tools:['code']}],repositories:{web:repo}}
 await writeFile('worker.json',JSON.stringify(policy))
 const job={business:'local',id:randomUUID(),agent:'Fixture',format:'Fixture',action:'code',brief:'',analyse:true,params:{project:'web',turns:5}}
 const actions=[{op:'read',path:'result.txt'},{op:'write',path:'result.txt',text:'first attempt'},{op:'test'},{op:'write',path:'result.txt',text:'correct'},{op:'finish'}]
 const answer=await codeJob(job,policy,{verify:async()=>{},ask:async(j,c,prompt)=>{
  if(actions.length===2)insist(prompt.includes('"exit":1'),'Expected the first check to fail. Verify /bin/sh and tar in the test image.')
  return JSON.stringify(actions.shift())
 }})
 insist(job.candidate&&answer.includes('exit 0'),'Check failed. Verify Docker, Git, image ID and tar support.')
 await checkCandidate(policy,job.candidate)
 await review('status',job.id)
 insist(!(await git(path,['status','--porcelain'])),'Source checkout changed.')
 console.log('Passed. The first check failed as expected. The corrected file passed in Docker. The source stayed clean. Temporary files will now be removed.')
}catch(e){
 console.error(e.message)
 process.exitCode=1
}finally{
 process.chdir(initial)
 await rm(tmp,{recursive:true,force:true})
}
