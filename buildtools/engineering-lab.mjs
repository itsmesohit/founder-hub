// Local operator tools. No shell interpolation, push, deployment, network installation or auto-merge.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export function worktree(root){
 const cwd=resolve(root),run=args=>execFileSync('git',['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false',...args],{cwd,encoding:'utf8',timeout:45000,stdio:['ignore','pipe','pipe']}).trim()
 const head=run(['rev-parse','--verify','HEAD'])
 assert(/^[0-9a-f]{40,64}$/.test(head))
 const branch='fh/lab-'+randomUUID(),path=join(mkdtempSync(join(tmpdir(),'fh-worktree-')),'src')
 run(['worktree','add','-b',branch,path,head])
 return {head,branch,path}
}
export function investigate(log){
 const lines=log.slice(0,2000000).split(/\r?\n/)
 const types={dependencies:/ERESOLVE|integrity checksum|MODULE_NOT_FOUND|lockfile/i,memory:/out of memory|OOMKilled|heap limit/i,network:/ECONNRESET|ETIMEDOUT|ENOTFOUND|upstream timed out/i,permission:/EACCES|permission denied|forbidden|unauthorized/i,test:/AssertionError|test failed|^FAIL /i,build:/compilation failed|error TS\d+|syntaxerror/i,service:/\b50[0234]\b|unhandled rejection|panic:/i}
 const findings=[]
 for(const [i,line] of lines.entries())for(const [cause,rx] of Object.entries(types))if(rx.test(line)){
  let found=findings.find(f=>f.cause===cause)
  if(!found){found={cause,firstLine:i+1,count:0};findings.push(found)}
  found.count++
 }
 return {lines:lines.length,findings,truncated:log.length>2000000}
}
export function update(root){
 const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'))
 assert(existsSync(join(root,'package-lock.json'))&&!pkg.workspaces,'Use a standalone npm package and an existing lock')
 for(const deps of [pkg.dependencies,pkg.devDependencies,pkg.optionalDependencies])for(const spec of Object.values(deps||{}))assert(/^[~^<>=*0-9. x|+-]+$/.test(spec),'Only registry semver ranges supported')
 const result=worktree(root)
 const npm=process.env.npm_execpath
 assert(npm?.endsWith('npm-cli.js'),'Set npm_execpath to a trusted npm-cli.js')
 execFileSync(process.execPath,[npm,'update','--package-lock-only','--offline','--ignore-scripts','--no-fund','--no-audit'],{cwd:result.path,timeout:60000,stdio:'pipe'})
 return result
}
export async function reproduce(plan,baseline,record=false){
 const {chromium}=await import('../worker/node_modules/playwright/index.mjs')
 const u=new URL(plan.url)
 assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&!u.username&&!u.password&&Array.isArray(plan.steps)&&plan.steps.length<=30)
 const browser=await chromium.launch({...(process.env.FH_CHROMIUM?{executablePath:process.env.FH_CHROMIUM}:{}),headless:true})
 try{
  const context=await browser.newContext({viewport:{width:1360,height:820},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false})
  await context.route('**/*',route=>new URL(route.request().url()).origin===u.origin&&['GET','HEAD'].includes(route.request().method())?route.continue():route.abort())
  await context.routeWebSocket(/.*/,socket=>socket.close())
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.name))
  page.setDefaultTimeout(5500)
  await page.goto(plan.url)
  for(const op of plan.steps){
   assert(typeof op.css==='string'&&op.css.length<=300)
   const field=page.locator('css='+op.css)
   if(op.action==='click')await field.click()
   else if(op.action==='fill')await field.fill(op.text)
   else if(op.action==='expect')assert((await field.innerText()).includes(op.text))
   else throw Error('Unknown reproduction action')
  }
  assert.deepEqual(errors,[])
  const seo=await page.evaluate(()=>({title:document.title,description:!!document.querySelector('meta[name=description]')?.content,canonical:!!document.querySelector('link[rel=canonical]')?.href,h1:document.querySelectorAll('h1').length,missingAlt:document.querySelectorAll('img:not([alt])').length}))
  const png=await page.screenshot({animations:'disabled',caret:'hide'})
  if(record)writeFileSync(baseline,png,{flag:'wx',mode:0o600})
  const match=digest(png)===digest(readFileSync(baseline))
  const actual=match?'':baseline+'.'+randomUUID()+'.actual.png'
  if(!match)writeFileSync(actual,png,{flag:'wx',mode:0o600})
  return {match,actual,sha256:digest(png),seo}
 }finally{await browser.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,action,input,base]=process.argv
 const local=()=>readFileSync(input,'utf8')
 const result=action==='worktree'?worktree(input):action==='dependencies'?update(input):action==='diagnose'?investigate(local()):['record','replay'].includes(action)?await reproduce(JSON.parse(local()),base,action==='record'):null
 assert(result,'Choose worktree, dependencies, diagnose, record or replay')
 console.log(JSON.stringify(result,null,2))
 if(result.match===false)process.exitCode=1
}

