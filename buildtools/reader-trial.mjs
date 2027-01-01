// Operator-only boundary for a separately reviewed Agent Reach reader image.
// Pass a public document on stdin. No mounts, tokens, browser account or egress.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {canonical,publicPage} from '../worker/public-page.mjs'
const exec=promisify(execFile)
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|SystemRoot|HOME|USERPROFILE|WINDIR|SystemDrive|TEMP|TMP|ProgramFiles|LOCALAPPDATA|APPDATA)$/i.test(k)))
async function docker(args,bytes){
 const {stdout}=await exec('docker',['info','--format','{{json .SecurityOptions}} {{.OperatingSystem}}'],{env,timeout:5000,windowsHide:true})
 if(!/rootless|Docker Desktop/i.test(stdout))throw Error('Require isolated Docker')
 return new Promise((resolve,reject)=>{
  const child=execFile('docker',args,{env,maxBuffer:32768,timeout:12000,windowsHide:true},(e,out)=>e?reject(Error('Reader failed')):resolve(out))
  child.stdin.on('error',()=>{})
  child.stdin.end(bytes)
 })
}
export async function trial(grant,row,{fetchPage=publicPage,run=docker}={}){
 if(!grant?.enabled||grant.operation!=='public-text'||!/^sha256:[a-f0-9]{64}$/.test(grant.image)||Date.now()>=grant.until||!Number.isSafeInteger(grant.until)||grant.until>Date.now()+900000||
  !row.url||row.url!==grant.url||canonical(row.url)!==row.url||new URL(row.url).origin!==grant.origin||!['page','dynamic'].includes(row.failure)||row.claim)throw Error('Only an approved missing public page can enter this trial')
 const bytes=await fetchPage(row.url,[grant.origin])
 if(bytes.length>2500000||Date.now()>=grant.until)throw Error('Expired or excessive document')
 const raw=await run(['run','--pull=never','--rm','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=65534:65534','--pids-limit=32','--memory=256m','--cpus=0.5','--tmpfs=/tmp:noexec,nosuid,size=16m','-i',grant.image,'public-text','--stdin'],bytes)
 const parsed=JSON.parse(raw)
 if(Object.keys(parsed).join()!=='text'||typeof parsed.text!=='string'||!parsed.text.trim()||parsed.text.length>8000)throw Error('Unexpected reader output')
 return {reference:row.id,url:row.url,untrusted:parsed.text,review:'Independent source review required'}
}
