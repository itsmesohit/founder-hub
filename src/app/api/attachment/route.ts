import {visible} from '@/lib/agents'
import {env} from '@/lib/bindings'
import {actor,bad,json,mutate,read,safeRequest} from '@/lib/store'
import {Problem,requireIt} from '@/lib/work'
import {now,uid} from '@/lib/seed'
export const dynamic='force-dynamic'
export async function GET(req:Request){
 try{
  const params=new URL(req.url).searchParams
  const c=await read(await actor(),params.get('business')||'')
  const record=c.files.find(f=>f.id===params.get('id'))
  requireIt(record,'File not found',404)
  const file=await env.BUCKET?.get((record.sourceBusiness||c.id)+'/'+record.id)
  requireIt(file,'File not available',404)
  return new Response(file.body as any,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(record.name),'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}})
 }catch(e){return bad(e)}
}
export async function POST(req:Request){
 try{
  safeRequest(req)
  const a=await actor(),bucket=env.BUCKET
  requireIt(bucket,'File storage unavailable',503)
  requireIt(Number(req.headers.get('content-length')||0)<26*1024*1024,'Select a file up to 25 MB',413)
  const data=await req.formData()
  const c=await read(a,String(data.get('business')))
  const files=data.getAll('file')
  const taskMode=data.has('assignment')
  requireIt(files.length>0&&files.length<=(taskMode?12:1),'Choose one to twelve files')
  const selected=files.filter((f):f is File=>typeof f!=='string')
  requireIt(selected.length===files.length&&selected.every(f=>f.size>0)&&selected.reduce((n,f)=>n+f.size,0)<=25*1024*1024,'Select nonempty files up to 25 MB combined')
  const metas=selected.map(f=>({id:uid(),name:f.name.replace(/[\x00-\x1f]/g,'').slice(-180),size:f.size,by:a.name,created:now()}))
  let payload:any=metas[0]
  if(taskMode){
   const input=JSON.parse(String(data.get('assignment')))
   requireIt(Array.isArray(input?.attachments),'Invalid assignment')
   payload={...input,attachments:[...input.attachments,...metas.map(m=>m.id)]}
  }
  const added:string[]=[]
  try{
   for(const [i,f] of selected.entries()){
    const key=c.id+'/'+metas[i].id
    await bucket.put(key,await f.arrayBuffer());added.push(key)
   }
   const out=await mutate(a,taskMode?'task':'file',c.id,Number(data.get('rev')),payload,taskMode?metas:[])
   return json({...out,company:visible(out.company,a.owner)})
  }catch(e){if(e instanceof Problem||e instanceof Error&&e.name==='ZodError')for(const key of added)await bucket.delete(key);throw e}
 }catch(e){return bad(e)}
}
