// Local CLI only. There is no browser-accessible listener, shell or push command.
import {spawn} from 'node:child_process'
import {readFile,realpath} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {checkCandidate,git,insist} from './engineering.mjs'

export async function review(mode,id,editor='code'){
 insist(['open','diff','status'].includes(mode)&&['code','cursor','codium'].includes(editor),'Use node review.mjs open|diff|status JOB_ID [code|cursor|codium]')
 const policy=JSON.parse(await readFile('worker.json','utf8'))
 const base=await realpath(join('.founder-'+policy.business,'reviews'))
 insist(/^[a-f0-9-]{36}$/.test(id),'Invalid review ID')
 const dir=join(base,id)
 insist(await realpath(dir)===dir,'Unexpected review folder')
 const info=JSON.parse(await readFile(join(dir,'review.json'),'utf8'))
 const {cwd}=await checkCandidate(policy,{...info,job:id})
 console.log(info.repo,info.base,info.sha,'\n'+cwd)
 console.log('Base',info.baseSha,'• Tested tree',info.tree||'legacy','\nIndependent review',info.reviewer?info.reviewer+' • passed':'not requested')
 for(const x of info.checks||[])console.log(x.name,'exit',x.exit,'SHA-256',x.digest)
 if(mode==='diff')return process.stdout.write(await git(cwd,['diff','--cached','--no-ext-diff','--no-textconv','--no-color',info.baseSha,'--']))
 if(mode==='status')return console.log(await git(cwd,['diff','--cached','--stat',info.baseSha,'--']))
 // Do not forward worker or provider credentials to an editor.
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|HOME|USER|LANG|DISPLAY|XAUTHORITY|TMPDIR|WAYLAND_DISPLAY|XDG_RUNTIME_DIR)$/i.test(k)))
 await new Promise((ok,fail)=>{
  const child=spawn(editor,['--new-window',cwd],{shell:false,env,stdio:'ignore',detached:true})
  child.once('error',()=>fail(Error('Editor CLI unavailable. Open the printed folder in your IDE.')))
  child.once('spawn',()=>{child.unref();ok()})
 })
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
 review(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
