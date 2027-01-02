'use strict'
const {ensure}=require('./core.cjs')
const names={'Analytics':'FH_KEY_ANALYTICS','AdSense':'FH_KEY_ADSENSE','Search Console':'FH_KEY_CONSOLE'}
async function totals({source,resource,start,end},vault,request=fetch){
 ensure(Object.hasOwn(names,source)&&typeof resource==='string'&&resource.length<=250,'Choose a reporting service and resource.')
 ensure([start,end].every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d)&&start<=end&&Date.parse(end)-Date.parse(start)<=90*86400000&&Date.parse(end)<=Date.now(),'Choose a valid past reporting period up to 91 days.')
 const key=vault[names[source]]
 ensure(key,'Save a read-only OAuth token in '+names[source]+'.')
 let url,body,fields,read
 if(source==='Analytics'){
  ensure(/^\d{1,20}$/.test(resource),'Enter a numeric GA4 property ID.')
  url='https://analyticsdata.googleapis.com/v1beta/properties/'+resource+':runReport'
  fields=['activeUsers','sessions','screenPageViews','keyEvents','totalRevenue']
  body={dateRanges:[{startDate:start,endDate:end}],metrics:fields.map(name=>({name}))}
  read=d=>d.rows?.[0]?.metricValues?.map(v=>v.value)
 }else if(source==='Search Console'){
  ensure(/^(sc-domain:[a-z0-9.-]+|https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9/_-]*)$/.test(resource),'Enter a Search Console property URL or sc-domain name.')
  url='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(resource)+'/searchAnalytics/query'
  body={startDate:start,endDate:end}
  fields=['clicks','impressions','ctr','position']
  read=d=>fields.map(k=>d.rows?.[0]?.[k])
 }else{
  ensure(/^pub-\d{10,24}$/.test(resource),'Enter a publisher ID starting with pub-.')
  fields=['ESTIMATED_EARNINGS','PAGE_VIEWS','CLICKS']
  const query=new URLSearchParams({dateRange:'CUSTOM'})
  for(const [name,value] of [['startDate',start],['endDate',end]])value.split('-').forEach((v,i)=>query.set(name+'.'+['year','month','day'][i],String(Number(v))))
  for(const k of fields)query.append('metrics',k)
  url='https://adsense.googleapis.com/v2/accounts/'+resource+'/reports:generate?'+query
  read=d=>(d.totals??d.rows?.[0])?.cells?.map(c=>c.value)
 }
 const res=await request(url,{redirect:'error',signal:AbortSignal.timeout(18000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})})
 ensure(res.ok,'Report unavailable. Check resource, read-only scopes and token expiry. HTTP '+res.status)
 const payload=await res.json(),values=read(payload)
 ensure(values?.length===fields.length&&values.every(n=>typeof n==='number'||typeof n==='string'&&n.trim()&&Number.isFinite(Number(n))),'No complete totals for this period.')
 const currency=payload.metadata?.currencyCode||payload.headers?.find(h=>h.currencyCode)?.currencyCode
 return {source,start,end,at:new Date().toISOString(),values:fields.map((name,i)=>({name:name+(/Revenue|EARNINGS/.test(name)?' ('+(/^[A-Z]{3}$/.test(currency)?currency:'check currency')+')':''),value:String(values[i])}))}
}

const crypto=require('node:crypto')
const scopes={'Analytics':'analytics.readonly','Search Console':'webmasters.readonly','AdSense':'adsense.readonly'}
const permission=source=>'https://www.googleapis.com/auth/'+scopes[source]
const day=86400000
function validateResource(source,resource){
 const formats={'Analytics':/^\d{1,20}$/,'AdSense':/^pub-\d{10,24}$/,'Search Console':/^(sc-domain:[a-z0-9.-]+|https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9/_-]*)$/}
 ensure(Object.hasOwn(formats,source)&&typeof resource==='string'&&resource.length<=250&&!/[\r\n]/.test(resource)&&formats[source].test(resource),'Check the reporting property and source.')
}
async function exchange(client,source,params,request,signal){
 const body=new URLSearchParams({client_id:client.client_id,client_secret:client.client_secret,...params})
 const res=await request('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',body,
  signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])})
 ensure(res.ok,'Google access failed. Check the desktop client and reconnect.')
 const data=await res.json()
 ensure(data.token_type==='Bearer'&&typeof data.access_token==='string'&&data.access_token.length>0&&
  (data.scope===permission(source)||params.grant_type==='refresh_token'&&data.scope===undefined),
  'Google returned different permissions. Use a dedicated read-only connection.')
 return data
}
// Receives the OAuth reply on a single temporary IPv4 loopback listener.
// The app never opens a URL from a task or a client configuration file.
async function connect({client,source,resource,business,open,request=fetch,signal,guard}){
 validateResource(source,resource)
 ensure(/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(client?.client_id)&&
  typeof client.client_secret==='string'&&client.client_secret.length>0&&client.client_secret.length<=512,'Select a Google Desktop OAuth client JSON file.')
 const state=crypto.randomBytes(32).toString('base64url'),verifier=crypto.randomBytes(48).toString('base64url')
 const opts={client_id:client.client_id,client_secret:client.client_secret}
 const abort=AbortSignal.any([signal,AbortSignal.timeout(180000)])
 const server=require('node:http').createServer({requestTimeout:5000,maxHeaderSize:8192})
 try{
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  const host='127.0.0.1:'+server.address().port,redirect_uri='http://'+host+'/'
  const auth=new URL('https://accounts.google.com/o/oauth2/v2/auth')
  auth.search=new URLSearchParams({client_id:opts.client_id,redirect_uri,response_type:'code',scope:permission(source),access_type:'offline',
   prompt:'select_account consent',state,code_challenge_method:'S256',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url')}).toString()
  guard();abort.throwIfAborted()
  const code=await new Promise((ok,fail)=>{
   let consumed=false
   abort.addEventListener('abort',()=>fail(Error('Consent ended')),{once:true})
   server.on('request',(req,res)=>{
    const reply=(n,msg)=>{res.writeHead(n,{'Content-Type':'text/plain','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Connection':'close'});res.end(msg)}
    if(consumed||req.method!=='GET'||req.headers.host!==host||!req.url.startsWith('/?'))return reply(404,'Unknown callback')
    const p=new URL(req.url,redirect_uri).searchParams
    if(p.getAll('state').length!==1||p.get('state')!==state)return reply(403,'Invalid state')
    consumed=true
    if(p.has('error')||p.getAll('code').length!==1||!p.get('code')){reply(400,'Access cancelled');fail(Error('Consent cancelled'));return}
    reply(200,'Return to Founder Hub to check connection status.')
    ok(p.get('code'))
   })
   Promise.resolve(open(auth.href)).catch(fail)
  })
  guard();abort.throwIfAborted()
  const tokens=await exchange(opts,source,{grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri},request,abort)
  guard();abort.throwIfAborted()
  ensure(typeof tokens.refresh_token==='string'&&tokens.refresh_token,'Offline access missing. Review the Google consent screen.')
  return {business,source,resource,client:opts,refresh:tokens.refresh_token,expires:Date.now()+30*day,last:'',state:'Ready',id:crypto.randomUUID()}
 }finally{server.close();server.closeAllConnections()}
}
function reportDay(at){return new Date(at-3*day+330*60000).toISOString().slice(0,10)}
function ready(grant,now){
 return grant&&grant.expires>now&&grant.last!==reportDay(now)&&['Ready','Imported'].includes(grant.state)
}
async function sync({grant,guard,save,record,request=fetch,signal,now=Date.now()}){
 if(!ready(grant,now))return false
 const {source,resource}=grant
 validateResource(source,resource)
 const last=reportDay(now)
 // Commit before either request. An interrupted sync is held for review on restart.
 const pending={...grant,last,state:'Check interrupted read'}
 guard();save(pending)
 try{
  const token=await exchange(grant.client,source,{grant_type:'refresh_token',refresh_token:grant.refresh},request,signal)
  guard();signal.throwIfAborted()
  if(token.refresh_token){pending.refresh=token.refresh_token;save(pending)}
  const report=await totals({source,resource,start:last,end:last},{[names[source]]:token.access_token},(u,p)=>request(u,{...p,signal:AbortSignal.any([p.signal,signal])}))
  guard();signal.throwIfAborted()
  await record(report)
  guard();signal.throwIfAborted()
  save({...pending,state:'Imported'})
  return true
 }catch(err){
  if(!signal.aborted){guard();save({...pending,state:'Read failed. Check property and reconnect'})}
  throw err
 }
}
module.exports={totals,connect,sync,ready,validateResource,sources:Object.keys(scopes)}

