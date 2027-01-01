// OpenHuman Core stdio MCP. All commands, directories and tool names are host-owned.
// A server response is data, never a new capability. No one-click launch of downloaded software.
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {createReadStream} from 'node:fs'
import {lstat,mkdir,realpath,readFile,writeFile} from 'node:fs/promises'
import {join,resolve,isAbsolute,basename} from 'node:path'
import {canonical} from './public-page.mjs'
export class OpenHumanError extends Error {}
const must=(ok,msg='OpenHuman rejected this request. Check the local Core version and permissions.')=>{if(!ok)throw new OpenHumanError(msg)}
const digest=s=>createHash('sha256').update(s).digest('hex')
const id=/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/
const valid=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(s)
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o)
const keys=(obj,names)=>plain(obj)&&Object.keys(obj).length===names.length&&names.every(k=>Object.hasOwn(obj,k))
export const scopeId=(business,role)=>digest(JSON.stringify([business,role])).slice(0,32)

export function authorized(job,c){
 const role=c.agents.find(a=>a.name===job.agent)
 must(c.business===job.business&&/^[\w-]{1,100}$/.test(c.business)&&role?.tools.includes('openhuman')&&c.openhuman?.enabled===true,
 'Enable OpenHuman in Connections and in this role’s device permissions.')
 const p=job.params
 if(['research','code'].includes(job.action)){
  must(p.engine==='openhuman'&&role.tools.includes(job.action)&&role.tools.includes('research')&&(!p.region||p.region==='ALL'),'OpenHuman search needs both role permissions and global region ALL.')
  return
 }
 must(job.action==='openhuman'&&!job.automatic&&!job.toolAuto&&p?.confirmed===true,'Authorize a manual OpenHuman request.')
 if(p.mode==='catalog')must(keys(p,['mode','confirmed']))
 else if(p.mode==='guide')must(keys(p,['mode','confirmed','specialist'])&&typeof p.specialist==='string'&&id.test(p.specialist))
 else if(p.mode==='delegate'){
  must(keys(p,['mode','confirmed','specialist','prompt','definition','delegate'])&&p.delegate===true&&valid(p.prompt,4000)&&typeof p.specialist==='string'&&id.test(p.specialist)&&typeof p.definition==='string'&&/^[a-f0-9]{64}$/.test(p.definition)&&c.openhuman.allowDelegate===true,
  'Delegation requires the separate local switch, specialist fingerprint and exact reviewed prompt.')
 }else must(false,'Choose a supported OpenHuman operation.')
}
async function directFolder(path){
 await mkdir(path,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e})
 const st=await lstat(path)
 must(st.isDirectory()&&!st.isSymbolicLink()&&await realpath(path)===path,'Check the private OpenHuman folder. Linked folders are not supported.')
}
export async function runtime(job,c){
 authorized(job,c)
 const {command,sha256,distro}=c.openhuman
 const defaults=await readFile(new URL('openhuman-defaults.toml',import.meta.url))
 if(distro){
  must(process.platform==='win32'&&typeof distro==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,49}$/.test(distro)&&command===join(process.env.SystemRoot,'System32','wsl.exe')&&sha256==='4788efd57d66ee43ae398c99875a2c84e006691e9fbefab60e5a22c0fb7fefce','Re-register the WSL runtime in Connections.')
  const script=await readFile(new URL('openhuman-wsl.py',import.meta.url),'utf8')
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(SystemRoot|SystemDrive|WINDIR|USERPROFILE|LOCALAPPDATA|TEMP|TMP)$/i.test(k)))
  return {command,env,cwd:process.env.SystemRoot,args:['--distribution',distro,'--cd','/','--exec','/usr/bin/python3','-I','-c',script,job.params.engine==='openhuman'?'search':'specialist',scopeId(c.business,job.agent),defaults.toString('base64')]}
 }
 must(typeof command==='string'&&isAbsolute(command)&&/^openhuman-core(?:\.exe)?$/i.test(basename(command))&&
  /^[a-f0-9]{64}$/.test(sha256)&&await realpath(command)===command&&(await lstat(command)).isFile(),'Choose the verified OpenHuman Core executable again under Connections.')
 const h=createHash('sha256')
 for await(const block of createReadStream(command))h.update(block)
 must(h.digest('hex')===sha256,'OpenHuman Core changed. Check its source and SHA-256 before reconnecting.')
 let home=resolve('.founder-'+c.business)
 for(const part of ['','openhuman',scopeId(c.business,job.agent)]){home=join(home,part);await directFolder(home)}
 const base=join(home,'.openhuman'),cwd=join(base,'workspace')
 for(const f of [base,cwd,join(home,'temp'),join(home,'projects')])await directFolder(f)
 const config=join(base,'config.toml')
 await writeFile(config,defaults,{flag:'wx',mode:0o600}).catch(e=>{if(e.code!=='EEXIST')throw e})
 const st=await lstat(config)
 must(st.isFile()&&st.nlink===1&&await realpath(config)===config,'Use a private configuration for this role.')
 const env={HOME:home,USERPROFILE:home,APPDATA:home,LOCALAPPDATA:home,XDG_CONFIG_HOME:home,XDG_DATA_HOME:home,
  TMP:join(home,'temp'),TEMP:join(home,'temp'),TMPDIR:join(home,'temp'),OPENHUMAN_WORKSPACE:cwd,
  OPENHUMAN_ACTION_DIR:cwd,OPENHUMAN_PROJECTS_DIR:join(home,'projects')}
 for(const name of ['SystemRoot','SystemDrive','WINDIR','LANG'])if(process.env[name])env[name]=process.env[name]
 if(job.params.engine==='openhuman')Object.assign(env,{OPENHUMAN_SEARXNG_ENABLED:'true',OPENHUMAN_SEARXNG_BASE_URL:'http://127.0.0.1:8080',OPENHUMAN_SEARXNG_MAX_RESULTS:'5',OPENHUMAN_SEARXNG_TIMEOUT_SECONDS:'10'})
 return {command,env,cwd}
}
// Restrict stdio to a single outstanding request, bounded JSON lines and no server-initiated operations.
export async function session(spec,fn,launch=spawn){
 const child=launch(spec.command,spec.args||['mcp'],{stdio:['pipe','pipe','ignore'],shell:false,windowsHide:true,cwd:spec.cwd,env:spec.env})
 let pending,closed=false,number=0,bytes=0,buffer=''
 const fail=()=>{
  closed=true
  if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(new OpenHumanError('OpenHuman disconnected or returned an invalid reply. Reconcile any action before retrying.'))}
 }
 child.on('error',fail);child.on('exit',fail);child.stdin.on('error',fail);child.stdout.on('error',fail)
 child.stdout.setEncoding('utf8')
 child.stdout.on('data',chunk=>{
  if(closed)return
  bytes+=Buffer.byteLength(chunk)
  if(bytes>2097152){fail();return}
  buffer+=chunk
  let i
  while((i=buffer.indexOf('\n'))>=0){
   // Some Core releases write timestamped diagnostics on stdout during first launch.
   // Discard those exact lines locally. Never log paths or accept a malformed RPC.
   if(/^\d{2}:\d{2}:\d{2}:(WRN|INF|DBG|ERR):/.test(buffer.slice(0,i))){buffer=buffer.slice(i+1);continue}
   let obj
   try{obj=JSON.parse(buffer.slice(0,i))}catch{fail();return}
   buffer=buffer.slice(i+1)
   if(obj?.jsonrpc!=='2.0'){fail();return}
   if(obj.id===undefined&&typeof obj.method==='string'&&obj.method.startsWith('notifications/'))continue
   if(!pending||obj.id!==pending.id||obj.error||!plain(obj.result)){fail();return}
   const p=pending;pending=null;clearTimeout(p.timer);p.resolve(obj.result)
  }
 })
 const rpc=(method,params={},ms=15000)=>new Promise((resolve,reject)=>{
  must(!closed&&!pending,'OpenHuman Core unavailable. Check its executable and MCP support.')
  const id=++number
  pending={id,resolve,reject,timer:setTimeout(fail,ms)}
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')
 })
 try{
  const hello=await rpc('initialize',{protocolVersion:'2025-06-18',clientInfo:{name:'founder-hub',version:'2.10.1'},capabilities:{}})
  must(hello.serverInfo?.name==='openhuman-core'&&plain(hello.capabilities?.tools)&&['2025-06-18','2025-11-25','2025-03-26'].includes(hello.protocolVersion),'Expected a compatible openhuman-core MCP server.')
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n')
  const list=await rpc('tools/list')
  must(Array.isArray(list.tools)&&list.tools.length<=500&&!list.nextCursor,'OpenHuman tool catalog is incomplete.')
  const call=async(name,args)=>{
   const found=list.tools.filter(t=>t?.name===name)
   must(found.length===1&&found[0].inputSchema?.type==='object'&&Object.keys(args).every(k=>Object.hasOwn(found[0].inputSchema.properties||{},k)),
    'OpenHuman does not offer this exact tool. Check Core permissions and local SearXNG settings.')
   const out=await rpc('tools/call',{name,arguments:args},name==='agent.run_subagent'?90000:25000)
   must(!out.isError,'OpenHuman reported an error. Check local setup and inspect activity before any retry.')
   if(plain(out.structuredContent))return out.structuredContent
   must(out.content?.length===1&&out.content[0].type==='text')
   return JSON.parse(out.content[0].text)
  }
  return await fn({call,rpc})
 }finally{
  fail();child.stdin.end()
  if(child.exitCode===null&&child.signalCode===null){
   await new Promise(r=>{const t=setTimeout(()=>{child.kill('SIGKILL');r()},900);child.once('exit',()=>{clearTimeout(t);r()})})
  }
 }
}
async function execute(job,c,verify,fn){
 try{
  await verify()
  const spec=await runtime(job,c)
  await verify()
  return await session(spec,async client=>{const result=await fn(client);await verify();return result})
 }catch(e){
  if(e instanceof OpenHumanError)throw e
  throw new OpenHumanError('OpenHuman stopped. Check Core, the role workspace and task permission. Inspect activity before retrying.')
 }
}
export function searchRows(raw,n){
 // 0.64.15 encapsulates the payload in a result object next to diagnostics.
 // Only accept results explicitly attributed to the selected search provider.
 const page=plain(raw?.result)?raw.result:raw
 must(page?.status==='ok'&&page.provider_id==='searxng'&&Array.isArray(page.fallback_from)&&page.fallback_from.length===0,
  'Expected a direct SearXNG response from OpenHuman. Check the local search service and provider.')
 const rows=page.results
 must(Array.isArray(rows),'OpenHuman returned no usable search result list.')
 const unique=new Map()
 for(const t of rows){
  const url=typeof t?.url==='string'&&canonical(t.url)
  if(url&&!unique.has(url))unique.set(url,{url,title:typeof t.title==='string'?t.title.slice(0,150):'',description:typeof t.snippet==='string'?t.snippet.slice(0,500):''})
  if(unique.size===n)break
 }
 return [...unique.values()]
}
export async function searchOpenHuman(job,c,verify,q,n,region='ALL'){
 const p=job.params
 must(['code','research'].includes(job.action)&&valid(q,300)&&region==='ALL'&&Number.isInteger(n)&&n>=1&&n<=5&&n===p.limit&&
  (p.kind==='plan'?p.grant===true&&p.queries.includes(q):p.query===q),'Authorize the exact public query and result limit.')
 return execute(job,c,verify,async({call})=>{
  await verify()
  return searchRows(await call('searxng_search',{query:q,max_results:n}),n)
 })
}
const noTools=d=>d.sandbox_mode==='read_only'&&keys(d.tool_scope,['named'])&&Array.isArray(d.tool_scope.named)&&d.tool_scope.named.length===0&&Array.isArray(d.subagents)&&d.subagents.length===0
export const definitionHash=d=>digest(JSON.stringify(d))
export async function specialist(job,c,verify,{call,rpc}){
 authorized(job,c)
 const p=job.params
 await verify()
 if(p.mode==='guide'){
  const uri='openhuman://prompts/agents/'+p.specialist
  const data=await rpc('resources/read',{uri})
  const item=data.contents?.[0]
  must(data.contents?.length===1&&item.uri===uri&&valid(item.text,11500),'No complete specialist guide within the skill size limit. Choose a smaller registered guide.')
  return 'OpenHuman guide · '+p.specialist+'\n'+item.text
 }
 const {definitions}=await call('agent.list_subagents',{})
 must(Array.isArray(definitions)&&definitions.length<=250&&definitions.every(d=>plain(d)&&typeof d.id==='string'&&id.test(d.id))&&new Set(definitions.map(d=>d.id)).size===definitions.length,'Invalid specialist catalog.')
 if(p.mode==='catalog'){
  return ['OpenHuman specialists · '+definitions.length,'A fingerprint records the advertised definition. Review the actual Core configuration separately.',
   ...definitions.slice(0,100).map(d=>d.id+' · '+(noTools(d)?'No tools listed · '+definitionHash(d):'Guide only'))].join('\n')
 }
 const def=definitions.find(d=>d.id===p.specialist)
 must(def&&noTools(def)&&definitionHash(def)===p.definition,'Specialist changed, has tools or can delegate. Review the catalog again. No request was sent to a specialist.')
 await verify({model:true,externalModel:true})
 const out=await call('agent.run_subagent',{agent_id:def.id,prompt:p.prompt})
 must(out?.agent_id===def.id&&valid(out.response,11500),'Specialist reply incomplete. Check OpenHuman before retrying.')
 await verify('response')
 return 'OpenHuman draft · '+def.id+'\n'+out.response
}
export async function openHuman(job,c,verify){
 return execute(job,c,verify,client=>specialist(job,c,verify,client))
}
