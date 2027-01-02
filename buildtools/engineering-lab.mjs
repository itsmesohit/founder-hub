// Local operator tools. No shell interpolation, push, deployment, network installation or auto-merge.
import {execFileSync} from 'node:child_process'
import {lstatSync,mkdtempSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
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
// A single direct registry leaf from an independently reviewed local npm v3 lock.
// Only lock metadata is examined. No package code is installed or executed.
function lockInput(root){
 const file=join(root,'package-lock.json'),manifest=join(root,'package.json')
 assert(lstatSync(file).isFile()&&lstatSync(manifest).isFile(),'Regular project files required')
 const bytes=readFileSync(file)
 return {bytes,file,spec:JSON.parse(readFileSync(manifest,'utf8')),lock:JSON.parse(bytes)}
}
export function patchLeaf(root,approved){
 const current=lockInput(root)
 const {lock,spec}=current
 assert(!spec.workspaces&&lock.lockfileVersion===3&&lock.packages?.[''],'Use a standalone v3 lockfile')
 const different=[]
 for(const [key,entry] of Object.entries(lock.packages)){
  if(!key||!approved.packages?.[key])continue
  if(entry.version!==approved.packages[key].version)different.push(key)
 }
 assert.equal(different.length,1,'Require a single direct version change')
 const key=different[0],name=key.slice('node_modules/'.length)
 assert(/^node_modules\/[a-z0-9][a-z0-9._-]{0,180}$/.test(key),'Use an unscoped direct dependency')
 const old=lock.packages[key],next=approved.packages[key]
 const section=Object.hasOwn(spec.dependencies||{},name)?'dependencies':'devDependencies'
 const range=spec[section]?.[name]
 assert(typeof range==='string'&&range===lock.packages[''][section]?.[name]&&/^[~^]\d+\.\d+\.\d+$/.test(range),'Expected a direct caret or tilde dependency')
 assert(['MIT','ISC','BSD-2-Clause','BSD-3-Clause','Apache-2.0'].includes(old.license)&&next.license===old.license,'Unreviewed license or license change')
 const parse=v=>{
  assert(typeof v==='string'&&/^(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})$/.test(v),'Use stable release numbers')
  return v.split('.').map(Number)
 }
 const [major,minor,patch]=parse(old.version),[a,b,p]=parse(next.version),[x,y,z]=parse(range.slice(1))
 assert(a===major&&b===minor&&p>patch&&a===x&&b===y&&patch>=z&&!(range[0]==='^'&&!x&&!y),'Only compatible newer patches are supported')
 for(const entry of [old,next]){
  assert(!entry.hasInstallScript&&!entry.link&&!entry.inBundle&&!entry.dependencies&&!entry.peerDependencies&&!entry.optionalDependencies&&!entry.bin,'Only plain leaf packages qualify')
  assert(entry.resolved==='https://registry.npmjs.org/'+name+'/-/'+name+'-'+entry.version+'.tgz'&&/^sha512-[a-zA-Z0-9+/]{86}==$/.test(entry.integrity),'Expected a pinned registry tarball and digest')
 }
 assert.notEqual(old.integrity,next.integrity,'Unchanged content digest')
 for(const [path,entry] of Object.entries(lock.packages))if(path){
  assert(![entry.dependencies,entry.optionalDependencies,entry.peerDependencies].some(x=>Object.hasOwn(x||{},name)),'Another package depends on this leaf')
 }
 const target=structuredClone(lock)
 Object.assign(target.packages[key],{version:next.version,integrity:next.integrity,resolved:next.resolved})
 assert.deepEqual(target,approved,'Only version, location and integrity can change')
 const original=current.bytes.toString('utf8')
 const indent=original.match(/\n([ \t]+)"/)?.[1]
 assert(indent&&JSON.stringify(lock,null,indent)===original.trimEnd().replaceAll('\r\n','\n'),'Use a consistently formatted lockfile')
 const newline=original.includes('\r\n')?'\r\n':'\n'
 const text=JSON.stringify(target,null,indent).replaceAll('\n',newline)+original.slice(original.trimEnd().length)
 const result=worktree(root),checkout=lockInput(result.path)
 assert.equal(digest(checkout.bytes),digest(current.bytes),'Uncommitted lockfile changes')
 assert.deepEqual(checkout.spec,spec,'Uncommitted package changes')
 writeFileSync(checkout.file,text)
 assert.deepEqual(lockInput(result.path).lock,target)
 return {...result,name,before:old.version,after:next.version,license:next.license,original:digest(current.bytes),candidate:digest(text),
  remaining:['Verify package bytes and license with the publisher','Run the repository compatibility and regression checks','Independent review before merge']}
}
export function undoLeaf(root,receipt){
 const run=args=>execFileSync('git',['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false',...args],{cwd:root,timeout:20000,encoding:'utf8'}).trim()
 assert(typeof receipt.path==='string'&&resolve(receipt.path)===resolve(root),'Wrong review branch path')
 assert(/^fh\/lab-[a-f0-9-]{36}$/.test(receipt.branch)&&run(['branch','--show-current'])===receipt.branch&&run(['rev-parse','HEAD'])===receipt.head,'Wrong or changed review branch')
 const current=lockInput(root)
 assert.equal(digest(current.bytes),receipt.candidate,'Review changed since preparation')
 assert.equal(run(['diff','--cached','--name-only']),'','Staged changes in review')
 // Restore only the exact unstaged candidate in the disposable branch.
 run(['restore','--worktree','--','package-lock.json'])
 const restored=digest(readFileSync(current.file))
 assert.equal(restored,receipt.original)
 return {restored}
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
 const result=action==='patch'?patchLeaf(input,JSON.parse(readFileSync(base,'utf8'))):action==='undo-patch'?undoLeaf(input,JSON.parse(readFileSync(base,'utf8'))):action==='worktree'?worktree(input):action==='dependencies'?update(input):action==='diagnose'?investigate(local()):['record','replay'].includes(action)?await reproduce(JSON.parse(local()),base,action==='record'):null
 assert(result,'Choose worktree, dependencies, patch, undo-patch, diagnose, record or replay')
 console.log(JSON.stringify(result,null,2))
 if(result.match===false)process.exitCode=1
}

