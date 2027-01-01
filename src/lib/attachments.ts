import {checkBytes} from './file-check'
import {env} from '@/lib/bindings'
import {requireIt} from './work'
import type {Business,Task} from './model'
import type {Profile} from './agents'
export function modelSupportsFiles(c:Business,t:Task,p:Profile){
 return attachmentList(c,t).every(f=>{
  const type=f.mime==='text/plain'?'text':f.mime.startsWith('image/')?'image':f.mime==='application/pdf'?'pdf':f.mime.startsWith('application/vnd.')?'office':'binary'
  return (!p.inputTypes||p.inputTypes.includes(type))&&(p.format==='Custom adapter'||type!=='binary'&&(type!=='office'||p.format==='Responses')&&(type!=='pdf'||p.format!=='Ollama'))
 })
}
function format(name:string){
 const ext=name.split('.').pop()?.toLowerCase()||''
 if(['txt','md','csv','json','xml','ts','tsx','js','html','css','py','java','rs','yml','yaml','log','sql','toml','ini','tsv','jsx','go','c','cpp','sh','rtf'].includes(ext))return 'text/plain'
 return ({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'} as Record<string,string>)[ext]||'application/octet-stream'
}
export function attachmentList(c:Business,t:Task){
 return (t.attachments||[]).map(id=>{
  const file=c.files.find(f=>f.id===id)
  requireIt(file,'Missing attachment')
  return {id,name:file.name,size:file.size,mime:format(file.name)}
 })
}
export async function readPart(c:Business,t:Task,id:string,cloud=false){
 const meta=attachmentList(c,t).find(f=>f.id===id)
 requireIt(meta,'File is not attached to this assignment',403)
 if(cloud)requireIt(meta.size<=(meta.mime==='text/plain'?120000:4000000)&&/^(text\/plain|image\/|application\/pdf)/.test(meta.mime),'Use a device model for this format or size. Cloud readers accept text up to 120 KB and images or PDFs up to 4 MB.')
 const file=await env.BUCKET?.get((c.files.find(f=>f.id===id)?.sourceBusiness||c.id)+'/'+id)
 requireIt(file,'Missing file',404)
 const bytes=new Uint8Array(await new Response(file.body as any).arrayBuffer())
 requireIt(bytes.byteLength===meta.size,'Incomplete file')
 const digest=checkBytes(bytes,meta.mime)
 if(cloud&&meta.mime==='text/plain')return {type:'text',text:new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
 const encoded=(await import('node:buffer')).Buffer.from(bytes).toString('base64')
 if(!cloud)return {...meta,data:encoded,digest}
 if(meta.mime.startsWith('image/'))return {type:'image',mimeType:meta.mime,data:encoded}
 return {type:'resource',resource:{uri:'founder-file://'+c.id+'/'+id,mimeType:meta.mime,blob:encoded}}
}
