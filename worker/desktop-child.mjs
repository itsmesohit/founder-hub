// One process, one policy, at most one claim. The desktop owns the SQLite queue.
import {main} from './worker.mjs'
let seq=0
const active=new Map()
process.on('message',({id,data,error})=>{
 const p=active.get(id)
 if(!p)return
 active.delete(id)
 if(error)p.reject(new Error('Device transport failed'))
 else p.resolve(data)
})
let finishing=false;process.on('disconnect',()=>{if(!finishing)process.exit(1)})
let ephemeral=[]
function clearKeys(){
 for(const key of ephemeral)delete process.env[key]
 ephemeral=[]
}
const bridge=async(op,extra,business)=>{
 if(['noticeResult','next','finish'].includes(op))clearKeys()
 const reply=await new Promise((resolve,reject)=>{
 const id=++seq
 active.set(id,{resolve,reject})
 process.send({id,op,extra,business})
})
 if(['notice','next'].includes(op)&&reply?.credentials){
  for(const [name,value] of Object.entries(reply.credentials)){
   if(!/^FH_[A-Z0-9_]+$/.test(name)||name==='FH_KEY_APICLAW')throw Error('Invalid worker key')
   process.env[name]=value
   ephemeral.push(name)
  }
  delete reply.credentials
 }
 return reply
}
try{await main(bridge);process.exitCode=0}catch{process.exitCode=1}
finishing=true;if(process.connected)process.disconnect()
