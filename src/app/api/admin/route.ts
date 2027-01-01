import {env} from '@/lib/bindings'
import {actor,read,bad,json,safeRequest,recover} from '@/lib/store'
import {requireIt} from '@/lib/work'
import {studio} from '@/lib/agents'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 try{
  const a=await actor()
  requireIt(a.owner,'Founder access required',403)
  const params=new URL(req.url).searchParams
  const c=await read(a,params.get('business')||'')
  const s=studio(c)
  const id=params.get('snapshot')
  if(!id){
   const entry=await env.BUCKET?.get('workers/'+c.id)
   const beats=entry?await new Response(entry.body as any).json() as any:null
   return json(beats?{lastSeen:beats.time,catalog:beats.catalog||[]}:{lastSeen:null,catalog:[]})
  }
  const item=s.snapshots?.find(x=>x.id===id)
  requireIt(item,'No such snapshot',404)
  const file=await env.BUCKET?.get('snapshots/'+c.id+'/'+id)
  requireIt(file,'Snapshot unavailable',404)
  return new Response(file.body as any,{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="recovery-'+item.rev+'.json"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
 }catch(e){return bad(e)}
}
export async function POST(req:Request){
 try{
  safeRequest(req)
  const a=await actor()
  const {business,rev,snapshot,name}=await req.json() as any
  return json({company:await recover(a,business,rev,snapshot,name)})
 }catch(e){return bad(e)}
}
