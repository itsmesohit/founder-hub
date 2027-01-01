// Usage: node Tests/Compatibility.mjs PATH_TO_FOUNDER_HUB_SOURCE
// This test intentionally never executes the supplied PE or sets signerReviewed true.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,realpath} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
const base=process.argv[2]
assert(base,'Supply the desktop source root')
const load=async name=>import(pathToFileURL(resolve(base,'worker',name+'.mjs')).href)
const {routine}=await load('desktop')
const {nativeCheck}=await load('native')
const cwd=await realpath(process.argv[3]||fileURLToPath(new URL('../Signing-input',import.meta.url)))
const program=join(cwd,'FounderOperator.exe')
const sha256=createHash('sha256').update(await readFile(program)).digest('hex')
const role='OperatorFixture'
const config={program,cwd,sha256,network:'none',args:['inventory'],agents:[role],signerReviewed:false}
const job={action:'routine',business:'fixture',agent:role,params:{name:'test'}}
const policy={business:job.business,agents:[{name:role,tools:['routine']}],routines:{test:config}}
const verify=async()=>{}
let launched=false
const run=async()=>{launched=true;throw Error('Unexpected attempt to run unsigned helper')}
for (const mode of ['inventory','editor-check']){
 config.args=[mode]
 await assert.rejects(nativeCheck(config,verify,4e9),/signed offline/)
 await assert.rejects(routine(job,policy,verify,run),/signed native action/)
 assert.equal(launched,false)
 console.log('PASS desktop rejects unreviewed helper for '+mode)
}
await assert.rejects(routine({...job,business:'other'},policy,verify,run),/No local action/)
await assert.rejects(routine({...job,params:{name:'test',args:['different']}},policy,verify,run),/Unknown local action/)
assert.equal(launched,false)
console.log('PASS cross-business request and changed parameters refused before launch')
