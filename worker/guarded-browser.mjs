// Per-job contexts only. The one scoped HttpOnly cookie is never persisted by the browser.
export class BrowserPause extends Error {}
const requireSafe=(v,reason='Unexpected browser action. Review the approved steps.')=>{if(!v)throw new BrowserPause(reason)}
function allowed(url,origin){
 try{
  const u=new URL(url)
  if(u.protocol!=='https:'||u.username||u.password||u.origin!==origin)return false
  const route=decodeURIComponent(u.pathname+u.search+u.hash)
  // Treat encoded routes, confirmation flows and authentication redirects as handoffs.
  if(/%[a-f0-9]{2}/i.test(route))return false
  return !/(?:^|[\\/?#=;&])(?:auth|sign[-_]?in|log[-_]?in|oauth2?|checkout|confirm|mfa|otp|logout|submit|delete|purchase)(?:[\\/?#=;&.]|$)/i.test(route)
 }catch{return false}
}
export function session(p,c,agent){
 let origin
 try{origin=new URL(p.url).origin}catch{}
 requireSafe(origin&&allowed(p.url,origin)&&c.browserOrigins?.includes(origin)&&!origin.endsWith('.chatgpt.site'),'Choose an allowed HTTPS site. Account prompts require a human.')
 requireSafe(Array.isArray(p.steps)&&p.steps.length<=15)
 const mode=p.profile||'public'
 if(mode==='public')return {origin,kind:'public',cookies:[]}
 const r=Object.hasOwn(c.browserProfiles||{},mode)&&c.browserProfiles[mode]
 requireSafe(r&&r.business===c.business&&r.agents.includes(agent)&&r.origin===origin&&p.account===r.account&&!!r.account,'Choose the approved company, account and origin.')
 if(r.kind==='staging')return {origin,kind:'staging',cookies:[]}
 requireSafe(r.kind==='signed'&&/^FH_KEY_BROWSER_[A-Z0-9_]+$/.test(r.secret)&&/^[\w-]{1,80}$/.test(r.cookie)&&Date.parse(r.expires)>Date.now()&&process.env[r.secret],'Login or session renewal required in the dedicated account.')
 return {origin,kind:'signed',expires:Date.parse(r.expires),cookies:[{name:r.cookie,value:process.env[r.secret],url:origin+'/',httpOnly:true,secure:true,sameSite:'Strict'}]}
}
export async function guarded(context,p,profile,verify){
 let issue=''
 const stop=s=>{issue=issue||s}
 const authorized=async()=>{
  await verify()
  requireSafe(profile.kind!=='signed'||Date.now()<profile.expires,'Browser session expired. Renew it before continuing.')
 }
 const guard=async page=>{
  await authorized()
  requireSafe(!issue&&allowed(page.url(),profile.origin),issue||'Unexpected origin or sign-in prompt.')
  const sensitive=page.locator('input[type=password],input[autocomplete=one-time-code],[role=alertdialog],dialog[open],iframe,input[type=file]')
  requireSafe(!await sensitive.count(),'Login, file choice, embedded frame or confirmation requires a human.')
 }
 await context.route('**/*',async route=>{
  const req=route.request()
  if(issue||!allowed(req.url(),profile.origin)||!['GET','HEAD'].includes(req.method())||req.redirectedFrom()||req.isNavigationRequest()&&req.url()!==p.url.split('#')[0]&&req.url()!==new URL(p.url).href.split('#')[0]){
   stop('Navigation, redirect or write blocked. Inspect the page.');return route.abort()
  }
  try{await authorized()}catch{stop('Authorization revoked.');return route.abort()}
  // Follow no redirect, including same-host redirects.
  let res
  try{res=await route.fetch({maxRedirects:0,timeout:12000})}
  catch{stop('Page fetch failed. Check the approved site before retrying.');return route.abort()}
  if(res.status()>=300&&res.status()<400||[401,403].includes(res.status())||/attachment/i.test(res.headers()['content-disposition']||'')){
   stop('Login, redirect or download blocked. No file retained.');return route.abort()
  }
  try{await authorized()}catch{stop('Authorization expired.');return route.abort()}
  await route.fulfill({response:res,headers:{...res.headers(),'content-security-policy':(res.headers()['content-security-policy']?res.headers()['content-security-policy']+', ':'')+"form-action 'none'; frame-src 'none'; object-src 'none'; connect-src 'self'; base-uri 'self'"}})
 })
 await context.routeWebSocket('**/*',ws=>ws.close())
 if(profile.cookies.length){await authorized();await context.addCookies(profile.cookies)}
 const page=await context.newPage()
 page.setDefaultTimeout(12000)
 context.on('page',popup=>{stop('Popup blocked.');void popup.close().catch(()=>{})})
 page.on('dialog',dialog=>{stop('Confirmation needs a person.');void dialog.dismiss().catch(()=>{})})
 page.on('download',d=>{stop('Download blocked.');void d.cancel().catch(()=>{})})
 await page.addInitScript(()=>{
  document.addEventListener('submit',e=>e.preventDefault(),true)

 })
 await authorized()
 await page.goto(p.url,{waitUntil:'domcontentloaded'})
 const output=[]
 for(const step of p.steps){
  await guard(page)
  requireSafe(typeof step.selector==='string'&&step.selector.length<300)
  const el=page.locator(step.selector)
  await el.waitFor({state:'visible'})
  requireSafe(await el.count()===1)
  await guard(page)
  if(step.op==='read')output.push((await el.innerText()).slice(0,6000))
  else if(step.op==='assert')requireSafe(typeof step.value==='string'&&await el.innerText()===step.value,'Page assertion failed.')
  else if(step.op!=='wait'){
   requireSafe(profile.kind==='staging','Interactions require synthetic staging.')
   requireSafe(await el.evaluate((node,op)=>!node.closest('form,a,[download],[contenteditable]')&&node.matches(op==='fill'?'input[type=text],textarea':'button[type=button]'),step.op),'Unexpected input or form. Stopped.')
   await guard(page)
   if(step.op==='fill'){requireSafe(typeof step.value==='string'&&step.value.length<500);await el.fill(step.value)}
   else if(step.op==='click')await el.click()
   else requireSafe(false)
  }
 }
 const title=await page.title()
 await guard(page)
 const report=[title,profile.origin,...output].join('\n').slice(0,14000)
 requireSafe(!profile.cookies.some(x=>report.includes(x.value)),'Private browser data withheld.')
 return report
}
