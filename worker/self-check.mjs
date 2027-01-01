import assert from 'node:assert/strict'
import {ask,clawTurn} from './worker.mjs'
import {catalog} from './integrations.mjs'
import './research.mjs'
import './engineering.mjs'
import './desktop.mjs'
import 'playwright'
import '@modelcontextprotocol/sdk/client/index.js'
const role={name:'Test',format:'Responses',model:'gpt-5.4-mini',endpoint:'https://api.quickrouter.ai/v1/responses',secret:'FH_KEY_QUICKROUTER'}
const policy={agents:[role]},job={...role,agent:role.name}
let calls=0
globalThis.fetch=async(url,o)=>{
 assert.equal(url,role.endpoint)
 assert.equal(o.headers.authorization,'Bearer FAKE')
 assert.equal(o.redirect,'error')
 assert.deepEqual(JSON.parse(o.body),{model:role.model,input:'offline',store:false})
 calls++
 return Response.json({output:[{content:[{type:'output_text',text:'PASS'}]}]})
}
process.env.FH_KEY_QUICKROUTER='FAKE'
assert.deepEqual(catalog(policy),[])
assert.equal(await ask(job,policy,'offline'),'PASS')
await assert.rejects(ask({...job,endpoint:'https://wrong.invalid/'},policy,'offline'))
delete process.env.FH_KEY_QUICKROUTER
await assert.rejects(ask(job,policy,'offline'))
assert.equal(calls,1)
const sample={agent:'Engineer',model:'claude-opus-5-6',secret:'FH_KEY_APICLAW',format:'Chat Completions',endpoint:'https://apiclaw.biz/chat/completions'}
assert.equal(clawTurn(sample,'Text').content,'Text')
const mixed=clawTurn({...sample,files:[{mime:'image/jpeg',data:'eA=='},{mime:'application/pdf',data:'eQ=='}]},'Text')
assert.deepEqual(mixed.content,[{type:'text',text:'Text'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,eA=='}},{type:'image_url',image_url:{url:'data:application/pdf;base64,eQ=='}}])
console.log('PASS')
