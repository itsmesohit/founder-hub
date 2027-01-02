'use strict'
const fs=require('node:fs'),path=require('node:path')
const {createHash}=require('node:crypto')
const {ensure}=require('./core.cjs')
const hash=data=>createHash('sha256').update(data).digest('hex')
const actions={
 model:['Model response','Run Test agent to check a one-time challenge.'],
 research:['Web search','Use one permitted public query. Inspect page-read labels separately.'],
 browse:['Browser session','Check one approved staging page and expected text.'],
 openhuman:['OpenHuman specialists','Run a specialist catalog task. Search and delegation require independent checks.'],
 code:['Code and tests','Run the offline repository checks on synthetic data.'],
 review:['Independent review','Use a second authorized role on a disposable patch.'],
 pull:['Draft pull request','Review a tested candidate and confirm its exact commit.'],
 read:['Read local files','Read a harmless file from the allowed folder.'],
 write:['Create local files','Create a new disposable file and check its bytes.'],
 computer:['Isolated desktop','Check the pinned Linux image and run a disposable job.'],
 routine:['Windows routine','Review the fixed program and run a harmless routine.'],
 inbox:['Gmail inbox','Check the intended test mailbox with a limited query.'],
 draft:['Gmail draft','Verify the recipient and inspect the saved draft in Gmail.'],
 send:['Send email','Check the receipt before retrying. Sending requires its own approval.'],
 github:['GitHub workflow','Confirm the remote run ID and conclusion on GitHub.'],
 aws:['AWS via GitHub','Verify the remote version and service health independently.'],
 mcp:['MCP tool','Check the registered server, tool and resource.'],
 app:['Connected application','Check the exact action against its own service receipt.']
}
function scope(c,dir,base){
 const fileDigest=p=>fs.existsSync(p)?hash(fs.readFileSync(p)):'missing'
 return hash(JSON.stringify([c,fileDigest(path.join(dir,'keys.bin')),fileDigest(path.join(base,'apiclaw.bin'))]))
}
// Only metadata, no user content, URLs, paths, arguments, or credentials.
function evidence(clock=Date.now){
 const facts=new Map(),ttl=86400000
 const index=(c,role,action)=>JSON.stringify([c.business,role,action])
 const note=(c,role,action,fingerprint,ok,route)=>{
  if(!Object.hasOwn(actions,action))return
  const id=index(c,role,action)
  facts.set(id,{fingerprint,at:clock(),ok:ok===true,route})
 }
 function rows(c,role,keys,shared,system,fingerprint,paused){
  const has=k=>keys.includes(k)
  const assigned=r=>r?.agents?.includes(role.name)
  const repo=Object.values(c.repositories||{}).filter(assigned)
  const review=Object.values(c.repositories||{}).some(r=>r?.reviewers?.includes(role.name))
  const gmail=c.mailbox?.test===true&&assigned(c.mailbox)&&!!c.mailbox.email&&(has('FH_KEY_GMAIL_REFRESH')?has('FH_KEY_GOOGLE_ID')&&has('FH_KEY_GOOGLE_SECRET'):has('FH_KEY_GMAIL'))
  const workflow=kind=>Object.values(c.workflows||{}).some(w=>w?.action===kind&&has(w.key||'FH_KEY_GITHUB'))
  const searchKeys=[['FH_KEY_SEARCH','Brave'],['FH_KEY_SERPER','Serper'],['FH_KEY_TAVILY','Tavily'],['FH_KEY_REACH','Agent Reach']].filter(([k])=>has(k)).map(([,name])=>name)
  if(role.tools.includes('openhuman')&&c.openhuman?.enabled)searchKeys.push('OpenHuman')
  const configured={
   model:role.format!=='ChatGPT'&&!!role.model&&!!role.endpoint&&(!role.secret||(role.secret==='FH_KEY_APICLAW'?shared.saved:has(role.secret))),
   openhuman:c.openhuman?.enabled===true,research:searchKeys.length>0,browse:!!c.browserOrigins?.length,code:repo.length>0,review,
   pull:role.tools.includes('code')&&repo.some(r=>r.allowDraftPR===true)&&has('FH_KEY_PULL'),
   read:!!c.workspace,write:!!c.workspace,
   computer:c.desktop?.enabled===true&&/^sha256:[a-f0-9]{64}$/.test(c.desktop.imageId||''),
   routine:Object.values(c.routines||{}).some(assigned),inbox:gmail,draft:gmail&&!!c.mailTo?.length,send:gmail&&!!c.mailTo?.length,
   github:workflow('github'),aws:workflow('aws'),
   mcp:Object.values(c.mcpServers||{}).some(s=>s.enabled!==false&&assigned(s)&&s.tools?.length),
   app:Object.values(c.apps||{}).some(s=>s.enabled===true&&assigned(s)&&(!s.key||has(s.key)))
  }
  return Object.entries(actions).map(([action,[name,hint]])=>{
   const id=index(c,role.name,action)
   let fact=facts.get(id)
   if(fact&&(fact.fingerprint!==fingerprint||fact.at<=clock()-ttl||fact.at>clock())){
    facts.delete(id);fact=null
   }
   const entitled=action==='model'?role.format!=='ChatGPT':role.tools.includes(action)
   const allowed=entitled&&!paused
   const local=['openhuman','routine','read','write','computer','browse','mcp','app','code'].includes(action)
   const sharedModel=action==='model'&&role.secret==='FH_KEY_APICLAW'
   const localPlan=action==='research'&&fact?.route==='plan'&&!searchKeys.length
   const setup=!!configured[action]||!!(localPlan&&fact.ok)
   const required=({code:['git','docker'],pull:['git','docker'],browse:['edge'],computer:['docker']})[action]||[]
   const installed=system?(['ipc',...required].every(k=>system[k])?'Ready':'Check system'):'Run checks'
   const account=action==='model'?sharedModel?'Shared APIClaw':role.format+' · '+role.model:
    action==='openhuman'?'OpenHuman Core · role workspace':action==='research'?(searchKeys.join(', ')||'No key saved. Local SearXNG available by plan'):['draft','send','inbox'].includes(action)&&gmail?c.mailbox.email:local?'Local policy':'Business credential'
   const failedShared=sharedModel&&shared.outcome&&shared.outcome.result!=='Response received'&&(!fact||shared.outcome.at>=fact.at)
   if(failedShared){facts.delete(id);fact=null}
   const outcome=fact?.ok&&setup
   const status=failedShared?'Provider error':!fact?'No evidence':outcome?'Operation returned':'Unconfirmed'
   const auth=action==='research'&&fact?.route==='plan'?'Verify individual sources':local?'Not inferred':!setup?'Missing setup':failedShared?'Recheck key':outcome&&(!['model','review'].includes(action)||role.secret)?'Request accepted':'Unverified'
   const next=paused?'Worker starts are paused.':!allowed?'Off for this role. Enable only for an approved task.':action==='research'&&!searchKeys.length?'For keyless search, choose a SearXNG plan and check the local service. Direct search needs Brave.':!setup?'Check the credential and resource settings. '+hint:hint
   return {brave:action==='research'&&has('FH_KEY_SEARCH'),action,name,installed,setup,allowed,auth,account,status,at:fact?.at||0,next}
  })
 }
 return {note,rows,expire(){for(const [k,v] of facts)if(v.at<=clock()-ttl)facts.delete(k)}}
}
async function testSearch(token,signal,request=fetch){
 ensure(!!token,'Save the Brave Search key first.')
 const res=await request('https://api.search.brave.com/res/v1/web/search?q=example.com&count=1',{
  redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
  headers:{accept:'application/json','X-Subscription-Token':token}
 })
 ensure(res.ok,'Brave Search returned HTTP '+Number(res.status)+'. Check your key or plan. No retry.')
 const data=await res.json()
 ensure(Array.isArray(data?.web?.results)&&data.web.results.some(x=>typeof x?.url==='string'&&x.url.startsWith('https://')),'No usable search result. Check the provider response.')
}
module.exports={evidence,scope,testSearch}
