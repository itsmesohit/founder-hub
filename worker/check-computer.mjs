// No model, account login or Hub job is used by this local smoke test.
import {computer} from './desktop.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const c=JSON.parse(await readFile('worker.json','utf8'))
const agent=c.agents.find(a=>a.tools.includes('computer'))?.name
assert.ok(agent,'Select a role enabled for computer access in worker.json')
const base={business:c.business,agent,action:'computer',files:[]}
const verify=async()=>{}
const result=await computer({...base,params:{mode:'script',command:[
 'test "$(id -u)" = 10001',
 'test ! -S /var/run/docker.sock',
 'test ! -e /host',
 'test -z "$FH_WORKER_KEY"',
 'test "$(ls /sys/class/net)" = lo',
 'xdpyinfo >/dev/null',
 'command -v firefox-esr xdotool mousepad scrot >/dev/null',
 'echo local-only > /home/agent/probe.txt',
 'python3 -c "print(6*7)"',
 'node --version',
 'echo FIRST_JOB_PASSED'
].join('\n')}},c,{verify})
assert.match(result,/FIRST_JOB_PASSED/,'First job did not verify the expected environment')
let turn=0
const probe=await computer({...base,params:{mode:'vision',steps:4},format:'test',analyse:true,brief:'Local self-test'},c,{
 verify,
 ask:async(job,policy,prompt)=>{
  assert.equal(job.files[0].mime,'image/png')
  const screen=Buffer.from(job.files[0].data,'base64')
  assert.equal(screen.readUInt32BE(16),1280)
  assert.equal(screen.readUInt32BE(20),800)
  turn++
  if(turn===1)return JSON.stringify({op:'shell',text:'test ! -e /home/agent/probe.txt && echo SECOND_JOB_PASSED'})
  if(turn===2)return JSON.stringify({op:'click',x:150,y:100})
  if(turn===3)return JSON.stringify({op:'type',text:'Test only'})
  assert.match(prompt,/Exit 0\nSECOND_JOB_PASSED/)
  return JSON.stringify({op:'done',text:'Desktop is ready'})
 }
})
assert.match(probe,/Desktop is ready/)
console.log('Passed. Two fresh Linux sessions, guest terminal, screen capture, isolated storage, pointer and typing. No model API was called.')
