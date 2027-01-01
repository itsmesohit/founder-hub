// Scripted power-loss tests under Linux Electron. Require a matching prebuilt app.asar.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,cpSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {flipFuses,FuseVersion,FuseV1Options as F,getCurrentFuseWire} from '../buildtools/node_modules/@electron/fuses/dist/index.js'
import test from 'node:test'
if(process.env.FOUNDER_DESKTOP_CRASH_TEST==='1')test('Three heavy workers overlap. Packaged desktop survives three forced exits with one charge, no replay and retained draft text',async()=>{
 assert.equal(process.platform,'linux')
 const base=mkdtempSync(resolve('.crash-check-'))
 try{
  const bin=join(base,'linux/electron')
  cpSync('electron/linux',join(base,'linux'),{recursive:true})
  await flipFuses(bin,{version:FuseVersion.V1,[F.RunAsNode]:false,[F.EnableNodeOptionsEnvironmentVariable]:false,[F.EnableNodeCliInspectArguments]:false,[F.EnableCookieEncryption]:true})
  const fuses=await getCurrentFuseWire(bin)
  for(const f of [F.RunAsNode,F.EnableNodeOptionsEnvironmentVariable,F.EnableNodeCliInspectArguments])assert.equal(fuses[f],48)
  for(const scenario of ['organization','parallel','receipt','claim','committed']){
   const tmp=mkdtempSync(join(base,'profile-'))
   writeFileSync(join(tmp,'fixture'),'founder-crash-test')
   writeFileSync(join(tmp,'events'),'')
   for(const phase of ['parallel','organization'].includes(scenario)?[scenario]:[scenario,'inspect','resume']){
    const p=spawnSync(bin,['--no-sandbox','--disable-gpu','--password-store=basic','--ozone-platform=headless',resolve('tests/crash-driver.cjs')],{
     timeout:35000,encoding:'utf8',env:{PATH:process.env.PATH,HOME:tmp,XDG_CONFIG_HOME:tmp,LANG:'C.UTF-8',FH_DEV_NODE:process.execPath,FH_CRASH_ROOT:tmp,FH_CRASH_PHASE:phase,FH_CRASH_SCENARIO:scenario}})
    assert.ifError(p.error)
    const events=readFileSync(join(tmp,'events'),'utf8').trim()
    console.log(scenario,phase,events.split('\n').at(-1))
    if(phase===scenario&&!['parallel','organization'].includes(phase)){
     assert.equal(p.signal,'SIGKILL')
     assert(events.endsWith('exit-'+phase))
    }else assert.equal(p.status,0,p.stderr.split('\n').filter(x=>x&&!/ERROR:|WARNING:/.test(x)).slice(-5).join('\n'))
   }
  }
 }finally{rmSync(base,{recursive:true,force:true})}
})

