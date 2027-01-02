// Browser test for the built-in sample only. Both contexts have all routes
// intercepted. A shared in-memory store simulates an account, including lost ACK.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from '../worker/node_modules/playwright/index.mjs'
const html=`<!doctype html><meta charset=utf-8>
<button id="play">Play round</button><button id="consent">Save to account</button>
<button id="retry">Retry</button><output id="score"></output><p id="status"></p>
<script>
const show=()=>score.textContent=localStorage.score||'No score'
show()
play.onclick=()=>{localStorage.score='42';show()}
const send=async()=>{
 if(localStorage.consent!=='yes'||!localStorage.score)return
 try{
  const response=await fetch('/round',{method:'POST',body:JSON.stringify({id:'round-1',score:Number(localStorage.score)})})
  if(!response.ok)throw Error()
  document.querySelector('p').textContent=await response.text()
 }catch{document.querySelector('p').textContent='Retry required'}
}
consent.onclick=()=>{localStorage.consent='yes';send()}
retry.onclick=send
fetch('/scores').then(r=>r.json()).then(rows=>{
 if(rows.length){localStorage.score=String(rows[0].score);show()}
 document.body.dataset.loaded='yes'
})
</script>`
export async function roundTrip(modulePath){
 const {save}=await import(pathToFileURL(modulePath))
 const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':'chrome',headless:true,chromiumSandbox:true})
 const rows=[],posts=[]
 let offline=false,drop=true,attempts=0
 try{
  const session=async()=>{
   const context=await browser.newContext({serviceWorkers:'block'})
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin!=='https://round.invalid')return route.abort()
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:html})
    if(u.pathname==='/scores')return route.fulfill({json:rows})
    if(u.pathname!=='/round'||req.method()!=='POST')return route.abort()
    attempts++;if(offline)return route.abort()
    const round=req.postDataJSON()
    posts.push(round)
    const result=save(rows,round)
    if(drop){drop=false;return route.abort()}
    return route.fulfill({body:result})
   })
   const p=await context.newPage()
   p.setDefaultTimeout(5000)
   await p.goto('https://round.invalid/')
   await p.waitForSelector('body[data-loaded=yes]')
   return p
  }
  const a=await session(),b=await session()
  await a.click('#play');await a.reload();await a.waitForSelector('body[data-loaded=yes]')
  assert.equal(await a.textContent('#score'),'42')
  await a.click('#retry')
  assert.equal(await b.textContent('#score'),'No score')
  assert.equal(attempts,0);assert.equal(posts.length,0)
  offline=true
  await a.click('#consent');await a.getByText('Retry required').waitFor()
  assert.equal(attempts,1);assert.equal(rows.length,0)
  offline=false
  await a.locator('#status').evaluate(el=>el.textContent='')
  await a.click('#retry');await a.getByText('Retry required').waitFor()
  assert.equal(rows.length,1)
  await a.click('#retry');await a.getByText('duplicate').waitFor()
  assert.equal(posts.length,2);assert.deepEqual(rows,[{id:'round-1',score:42}])
  await b.reload();await b.waitForSelector('body[data-loaded=yes]')
  const check=async()=>assert.equal(await b.textContent('#score'),'42')
  await check()
  const clean=await b.screenshot()
  await b.locator('#score').evaluate(el=>el.textContent='0')
  await assert.rejects(check(),assert.AssertionError)
  assert.notDeepEqual(await b.screenshot(),clean)
  await b.reload();await b.waitForSelector('body[data-loaded=yes]');await check()
  assert.deepEqual(await b.screenshot(),clean)
  console.log('Browser fixture passed · two contexts, consent, offline, lost response, duplicate retry, restored view')
 }finally{await browser.close()}
}
