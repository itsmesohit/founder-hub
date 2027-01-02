import {visible} from '@/lib/agents'
import {actor,all,bad,json,mutate,safeRequest} from '@/lib/store'
import {requireIt} from '@/lib/work'
export const dynamic='force-dynamic'
export async function GET(){try{const data=await all(await actor());return json({...data,companies:data.companies.map(c=>visible(c,data.owner))})}catch(e){return bad(e)}}
export async function POST(req:Request){
 try{
  safeRequest(req)
  const a=await actor()
  const {op,business,rev,payload}=await req.json() as any
  requireIt(typeof op==='string'&&!['discussion','incoming','replyState','observations','feedback','advancePlanning','planningHold','advanceMission','file','pair','revoke','member','removeMember','alertClaim','alertResult'].includes(op)&&payload&&typeof payload==='object','Invalid request')
  const out=await mutate(a,op,business,rev,payload);return json({...out,company:visible(out.company,a.owner)})
 }catch(e){return bad(e)}
}
