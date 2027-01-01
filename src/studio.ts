import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js'
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js'
;(window as any).MonacoEnvironment={getWorker:()=>new Worker('./studio-worker.js')}
const $=(key:string)=>document.getElementById(key) as any
const call=(op:string,data:object={})=>(window as any).studio({op,...data})
const editor=monaco.editor.create($('editor'),{value:'',language:'html',theme:'vs-dark',automaticLayout:true,minimap:{enabled:false},fontSize:14,links:false,wordWrap:'on'})
const message=(v:string)=>$('status').textContent=v
function on(key:string,fn:()=>any){
 $(key).onclick=async()=>{try{await fn()}catch{message('Unavailable. Check setup and permissions.')}}
}
let timer=0
editor.onDidChangeModelContent(()=>{
 clearTimeout(timer)
 timer=window.setTimeout(()=>{
  const markup=editor.getValue()
  document.querySelector('iframe')!.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; img-src data:">'+(markup.length>1000000?'Preview exceeds 1 MB':$('lang').value==='html'?markup:'Choose html for a live preview.')
 },250)
})
$('file').onchange=async()=>{
 const f:File=$('file').files[0]
 if(!f||f.size>1000000)return message('Choose a text file up to 1 MB')
 const lang:any={js:'javascript',mjs:'javascript',ts:'typescript',py:'python',css:'css',html:'html'}
 $('lang').value=lang[f.name.split('.').at(-1)!]||'plaintext'
 $('lang').onchange()
 editor.setValue(await f.text());message(f.name)
}
$('lang').onchange=()=>monaco.editor.setModelLanguage(editor.getModel()!,$('lang').value)
on('save',async()=>message(await call('save',{text:editor.getValue()})))
on('run',async()=>{
 $('output').textContent='Running…'
 try{$('output').textContent=await call('terminal',{text:$('cmd').value,source:editor.getValue()})}
 catch{$('output').textContent='Check Docker Desktop and this business’s isolated desktop image.'}
})
let tab='preview',pending=false,requested=false
const jobs=$('jobs')
const game=(op:string,args:object={})=>call(op,{job:jobs.value,...args})
async function poll(){
 if(pending||tab!=='desktop')return
 pending=true
 try{
  const {guests}=await call('info'),id=jobs.value
  jobs.replaceChildren(...guests.map((g:any)=>new Option(g.agent+' · '+g.job.slice(0,6),g.job)))
  const g=guests.find((v:any)=>v.job===id)||guests[0]
  jobs.value=g?.job||''
  requested=!!g?.requested
  $('take').disabled=!g
  $('take').textContent=requested?'Resume':'Take over'
  $('state').textContent=!g?'No active desktop in this business':g.held?'Under your control':requested?'Waiting for a checkpoint':'Watching · refreshed every 2 seconds'
  for(const k of ['type','key'])$(k).disabled=!g?.held
  if(!g||g.job!==id)$('screen').removeAttribute('src')
  if(g){const url=await game('view');if(jobs.value===g.job&&tab==='desktop')$('screen').src=url}
 }catch{$('screen').removeAttribute('src')}finally{pending=false}
}
for(const b of document.querySelectorAll<HTMLButtonElement>('button[data-tab]'))b.onclick=()=>{
 $(tab).hidden=true;tab=b.dataset.tab!;$(tab).hidden=false
 document.querySelectorAll('button[data-tab]').forEach(x=>x.classList.toggle('active',x===b))
 if(tab!=='desktop')$('screen').removeAttribute('src')
 void poll()
}
$('keys').replaceChildren(...['Return','Tab','Escape','BackSpace','ctrl+s','ctrl+c','Up','Down','Left','Right'].map(k=>new Option(k)))
jobs.onchange=()=>{$('screen').removeAttribute('src');void poll()}
on('take',async()=>{message(await game(requested?'resume':'take'));await poll()})
on('type',async()=>{await game('type',{text:$('text').value});$('text').value=''})
on('key',()=>game('key',{key:$('keys').value}))
$('screen').onclick=(e:MouseEvent)=>game('click',{x:Math.floor(1280*e.offsetX/$('screen').clientWidth),y:Math.floor(800*e.offsetY/$('screen').clientHeight)}).catch(()=>message('Take over before clicking'))
call('info').then((v:any)=>$('title').textContent=v.name+' · Monaco')
setInterval(poll,2000)
