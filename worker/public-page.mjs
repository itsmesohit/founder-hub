// HTTPS only. Resolve and validate before each GET, use the vetted IPv4
// address for that connection and retain hostname verification and SNI.
import https from 'node:https'
import {lookup} from 'node:dns/promises'
import {isIPv4} from 'node:net'
import {renderBlood} from './blood.mjs'
import {Buffer} from 'node:buffer'
const fail=kind=>{const e=new Error(kind);e.stage=kind;throw e}
export function permittedIP(ip){
 if(!isIPv4(ip))return false
 const [a,b,c]=ip.split('.').map(Number)
 return !([0,10,127].includes(a)||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||
  a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99)||a===198&&([18,19].includes(b)||b===51&&c===100)||a===203&&b===0&&c===113)
}
export function canonical(raw){
 try{
  const u=new URL(raw)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>580||!u.hostname.includes('.')||u.hostname.endsWith('.')||u.hostname.endsWith('.local')||u.hostname.includes(':')||isIPv4(u.hostname))return
  u.hash=''
  for(const k of [...u.searchParams.keys()]){
   if(/^(?:utm_.+|gclid|fbclid)$/i.test(k))u.searchParams.delete(k)
   if(/token|password|session|signature|api[_-]?key|^code$|auth/i.test(k))return
  }
  return u.href
 }catch{}
}
function transport(url,ip,signal){
 return new Promise((resolve,reject)=>{
  const req=https.get(url,{agent:false,family:4,autoSelectFamily:false,signal,lookup:(name,opts,done)=>done(null,ip,4),headers:{Accept:'text/html, text/plain','Accept-Encoding':'identity'}},res=>{
   if(res.socket.remoteAddress!==ip){res.destroy();reject(Error('policy'));return}
   resolve(res)
  })
  req.on('error',reject)
 })
}
export async function publicPage(url,origins,{resolve=lookup,get=transport,verify=async()=>{}}={}){
 if(!canonical(url)||canonical(url)!==url||!origins.includes(new URL(url).origin))fail('policy')
 await verify()
 const signal=AbortSignal.timeout(12000)
 const addresses=await Promise.race([resolve(new URL(url).hostname,{all:true,family:4}),new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))])
 if(!addresses.length||!addresses.every(a=>permittedIP(a.address)))fail('policy')
 await verify()
 const res=await get(url,addresses[0].address,signal)
 try{
  if(res.statusCode>=300&&res.statusCode<400)fail('redirect')
  if(res.statusCode!==200||!/^text\/(?:plain|html)\b/i.test(res.headers['content-type']||''))fail('page')
  const parts=[]
  let n=0
  for await(const buf of res){
   if((n+=buf.length)>2500000)fail('limit')
   parts.push(buf)
  }
  return Buffer.concat(parts)
 }finally{res.destroy()}
}
// Inspect the supplied document only. Do not request a canonical or sitemap URL.
export function pageSignals(url,{canonical=[],robots=[],sitemaps=[],headings=0,title=false,refresh=false}){
 const valid=raw=>{
  try{
   if(!raw?.trim())return
   const u=new URL(raw,url)
   if(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash)return u
  }catch{}
 }
 const self=canonical.length===1&&valid(canonical[0])
 return {canonical:!canonical.length?'Missing':!self?'Invalid':self.href===url?'Self':'Different',
  robots:robots.some(s=>/(^|[\s,])(noindex|none)($|[\s,])/i.test(s))?'Noindex':'No noindex observed',
  sitemap:!sitemaps.length?'Not declared':sitemaps.every(raw=>valid(raw)?.origin===new URL(url).origin)?'Same origin':'Check URL',
  headings:Math.min(1000,headings),title,refresh}
}
export async function offlineText(url,bytes,dynamic,verify,record){
 await verify()
 const {chromium}=await import('playwright')
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|HOME|LANG|TMPDIR|SystemRoot|TEMP|TMP|LOCALAPPDATA|XDG_RUNTIME_DIR|APPDATA|USERPROFILE|WINDIR|SystemDrive|COMSPEC|PATHEXT|ProgramFiles|ProgramFiles\(x86\))$/i.test(k)))
 const browser=await chromium.launch({...(process.platform==='win32'?{channel:'msedge'}:{}),chromiumSandbox:true,env,args:['--disable-background-networking','--dns-prefetch-disable','--disable-features=Prerender2']})
 try{
  const ctx=await browser.newContext({acceptDownloads:false,javaScriptEnabled:dynamic,serviceWorkers:'block',offline:true})
  const page=await ctx.newPage()
  page.setDefaultTimeout(10000)
  let served=false
  await ctx.route('**/*',r=>{
   if(served||r.request().url()!==url||r.request().method()!=='GET'||!r.request().isNavigationRequest()||r.request().frame()!==page.mainFrame())return r.abort()
   served=true
   return r.fulfill({status:200,body:bytes,headers:{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-src 'none'; connect-src 'none'; sandbox"+(dynamic?" allow-scripts; script-src 'unsafe-inline'":'')}})
  })
  // Render only inline scripts in an opaque origin. Block external scripts and sockets.
  await page.goto(url,{waitUntil:'domcontentloaded'})
  if(dynamic)await page.waitForTimeout(300)
  if(page.url()!==url)fail('redirect')
  if(record){
   const signals=await page.locator('html').evaluate(root=>{
    const elements=s=>Array.from(root.querySelectorAll(s))
    const attrs=(s,key)=>elements(s).slice(0,50).map(el=>(el.getAttribute(key)||'').slice(0,2048))
    return {canonical:attrs('link[rel~="canonical" i]','href'),robots:attrs('meta[name="robots" i],meta[name="googlebot" i]','content'),
     sitemaps:attrs('link[rel~="sitemap" i]','href'),headings:elements('h1').length,title:!!root.querySelector('title')?.textContent.trim(),
     refresh:!!root.querySelector('meta[http-equiv="refresh" i]')}
   })
   record(pageSignals(url,signals))
  }
  return await page.locator('body').innerText({timeout:2000})
 }finally{await browser.close()}
}
export async function readApproved(item,origins,config,verify,{load=publicPage,render=offlineText,blood=renderBlood}={}){
 const bytes=await load(item.url,origins,{verify})
 if(config.bloodImage&&!config.dynamic){
  try{
   await verify()
   const result=await blood(config.bloodImage,bytes)
   if(result?.trim())return {extract:result,engine:'Blood Browser'}
  }catch{}
 }
 await verify()
 let seo
 const extract=await render(item.url,bytes,!!config.dynamic,verify,value=>{seo=value})
 return {extract,...(seo?{seo}:{}),engine:config.dynamic?'Rendered offline':'Chromium'}
}
