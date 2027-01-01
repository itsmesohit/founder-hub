// Run as a dedicated local user, with a dedicated Agent Reach profile, never a personal browser.
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {isAbsolute} from 'node:path'
import {createHash,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
const cfg=JSON.parse(readFileSync(process.argv[2],'utf8'))
const token=process.env.FH_KEY_REACH
if(!isAbsolute(cfg.binary)||!/^[a-z][a-z0-9_-]{1,35}$/.test(cfg.channel)||!token||token.length<32)throw Error('Configure an absolute program path, a public channel and a dedicated token')
const env=Object.fromEntries(['PATH','HOME','LOCALAPPDATA','SystemRoot','USERPROFILE','LANG','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))
let busy=false
function links(obj,out){
 if(typeof obj!=='object'||!obj||out.length>=5)return
 const url=obj.url||obj.link
 if(typeof url==='string'&&url.startsWith('https://')&&url.length<=580)out.push({url})
 for(const v of Object.values(obj))links(v,out)
}
createServer(async(req,res)=>{
 const deny=status=>{res.writeHead(status);res.end()}
 const header=Buffer.from(req.headers.authorization||''),want=Buffer.from('Bearer '+token)
 if(req.headers.host!=='127.0.0.1:8866'||req.headers.origin||req.url!=='/search'||req.method!=='POST'||header.length!==want.length||!timingSafeEqual(header,want))return deny(403)
 if(busy)return deny(429)
 busy=true
 try{
  let body=''
  req.setEncoding('utf8')
  for await(const chunk of req){body+=chunk;if(body.length>2000)return deny(413)}
  const {query,limit}=JSON.parse(body)
  if(typeof query!=='string'||!query.trim()||query.trim().startsWith('-')||query.length>300||/[\x00-\x1f]/.test(query)||!Number.isInteger(limit)||limit<1||limit>5)return deny(400)
  if(createHash('sha256').update(readFileSync(cfg.binary)).digest('hex')!==cfg.sha256)return deny(403)
  const result=await promisify(execFile)(cfg.binary,[cfg.channel,'search',query,'--limit',String(limit)],{env,windowsHide:true,timeout:15000,maxBuffer:512000})
  const results=[]
  links(JSON.parse(result.stdout),results)
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(JSON.stringify({results:results.slice(0,limit)}))
 }catch{deny(502)}finally{busy=false}
}).listen(8866,'127.0.0.1')

