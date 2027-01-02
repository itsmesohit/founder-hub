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
const buffers:{name:string,model:monaco.editor.ITextModel,original:monaco.editor.ITextModel,state?:monaco.editor.ICodeEditorViewState|null}[]=[
 {name:'Untitled',model:editor.getModel()!,original:monaco.editor.createModel('','html')}
]
let selected=0
let diff:monaco.editor.IStandaloneDiffEditor|undefined
function updateDiff(){
 if(tab!=='changes')return
 diff??=monaco.editor.createDiffEditor($('diff'),{theme:'vs-dark',readOnly:true,renderSideBySide:false,automaticLayout:true,links:false,minimap:{enabled:false}})
 const {original,model}=buffers[selected]
 diff.setModel({original,modified:model})
}
function refreshBuffer(){
 clearTimeout(timer)
 timer=window.setTimeout(()=>{
  const markup=editor.getValue()
  const item=buffers[selected]
  $('buffers').options[selected].textContent=(item.original.getValue()===markup?'':'● ')+item.name
  document.querySelector('iframe')!.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; img-src data:">'+(markup.length>1000000?'Preview exceeds 1 MB':$('lang').value==='html'?markup:'Choose html for a live preview.')
 },250)
}
function choose(i:number){
 const buffer=buffers[i]
 if(!buffer)return
 buffers[selected].state=editor.saveViewState()
 selected=i
 editor.setModel(buffer.model)
 if(buffer.state)editor.restoreViewState(buffer.state)
 $('lang').value=buffer.model.getLanguageId()
 $('buffers').value=String(i)
 refreshBuffer();updateDiff();message(buffer.name)
}
editor.onDidChangeModelContent(refreshBuffer)
$('buffers').add(new Option('Untitled','0'))
$('buffers').onchange=()=>choose(Number($('buffers').value))
$('file').onchange=async()=>{
 const files=Array.from<File>($('file').files)
 $('file').value=''
 if(files.length+buffers.length>13||files.some(f=>f.size>1000000))return message('Up to 12 files per window and 1 MB per file.')
 const lang:Record<string,string>={js:'javascript',mjs:'javascript',ts:'typescript',py:'python',css:'css',html:'html'}
 for(const f of files){
  const kind=lang[f.name.split('.').at(-1)!]||'plaintext',body=await f.text()
  if(buffers.length>=13)return message('Open another Studio for more files.')
  const name=buffers.some(x=>x.name===f.name)?f.name+' ('+buffers.length+')':f.name
  buffers.push({name,model:monaco.editor.createModel(body,kind),original:monaco.editor.createModel(body,kind)})
  $('buffers').add(new Option(name,String(buffers.length-1)))
  choose(buffers.length-1)
 }
}
$('lang').onchange=()=>{monaco.editor.setModelLanguage(editor.getModel()!,$('lang').value);refreshBuffer()}
for(const op of ['undo','redo'])on(op,()=>{editor.focus();editor.trigger('studio',op,null)})
on('replaceOne',()=>{
 const term=String($('find').value)
 if(!term)return message('Enter exact text to find.')
 const item=editor.getModel()!.findMatches(term,false,false,true,null,false,1)[0]
 if(!item)return message('Text not found in this buffer.')
 editor.pushUndoStop()
 editor.executeEdits('studio',[{range:item.range,text:$('replace').value}])
 editor.pushUndoStop()
 editor.revealRangeInCenter(item.range)
 message('Edited '+buffers[selected].name)
})
on('save',async()=>message(await call('save',{text:editor.getValue()})))
on('runPreview',async()=>{
 if($('lang').value!=='html')return message('Use one trusted HTML buffer with inline script and style tags.')
 message(await call('preview',{text:editor.getValue()}))
})
on('openProject',async()=>message(await call('project',{port:$('devPort').value})))
on('stopPreview',async()=>message(await call('stopPreview')))
on('stopTerminal',async()=>message(await call('stopTerminal')))
on('run',async()=>{
 $('run').disabled=true;$('stopTerminal').disabled=false
 $('output').textContent='Running…'
 try{$('output').textContent=await call('terminal',{text:$('cmd').value,source:editor.getValue()})}
 catch{$('output').textContent='Check Docker Desktop and this business’s isolated desktop image.'}
 finally{$('run').disabled=false;$('stopTerminal').disabled=true}
})
let tab='preview',pending=false,requested=false
const jobs=$('jobs')
const game=(op:string,args:object={})=>call(op,{job:jobs.value,...args})
let frame:{token:string,job:string,at:number,controlled:boolean}|undefined
let changing=false,revision=0
function clearScreen(reason:string){
 frame=undefined
 $('age').textContent=reason
 $('screen').removeAttribute('src')
 for(const k of ['type','key'])$(k).disabled=true
}
function refreshAge(){
 if(!frame)return
 const age=performance.now()-frame.at
 if(age>=5000||frame.job!==jobs.value){
  clearScreen('Feed expired · input disabled');$('state').textContent='Waiting for a fresh guest frame'
 }else $('age').textContent='Frame age · '+(age/1000).toFixed(1)+' s'
}
async function poll(){
 if(pending||changing||tab!=='desktop')return
 pending=true
 const turn=revision
 try{
  const {guests}=await call('info'),id=jobs.value
  if(turn!==revision||tab!=='desktop')return
  jobs.replaceChildren(...guests.map((g:any)=>new Option(g.agent+' · '+g.job.slice(0,6),g.job)))
  const g=guests.find((v:any)=>v.job===id)||guests[0]
  jobs.value=g?.job||''
  requested=!!g?.requested
  $('stopGuest').disabled=!g
  $('take').disabled=!g||g.other
  $('take').textContent=requested?'Resume':g?.disconnected?'Reclaim control':'Take over'
  $('state').textContent=!g?'No active desktop in this business':g.agent+' · '+(g.disconnected?'Paused after disconnect · reclaim before resuming':g.other?'Another window has control':g.held?'Under your control':requested?'Waiting for a checkpoint':'Watching')
  if(!g||g.job!==id)clearScreen('No current frame')
  if(g){
   const shot=await game('view')
   if(turn!==revision||jobs.value!==g.job||tab!=='desktop')return
   const captured=performance.now()-shot.age
   $('screen').src=shot.url
   await $('screen').decode()
   if(turn!==revision||jobs.value!==g.job||tab!=='desktop')return
   frame={token:shot.token,job:g.job,at:captured,controlled:!!g.held}
   for(const k of ['type','key'])$(k).disabled=!g.held
   refreshAge()
  }
 }catch{
  if(turn===revision){clearScreen('Feed unavailable · input disabled');$('state').textContent='Reconnect or stop the selected guest'}
 }finally{pending=false}
}
async function changeGuest(op:string,data:object={}){
 if(changing||tab!=='desktop'||!jobs.value)return
 if(['type','key','click'].includes(op)){
  refreshAge()
  if(!frame?.controlled)throw Error('Fresh frame and takeover required')
 }
 const token=frame?.token
 changing=true;revision++
 clearScreen('Waiting for an updated frame')
 try{message(await game(op,{...data,frame:token}))}
 finally{changing=false;void poll()}
}
for(const b of document.querySelectorAll<HTMLButtonElement>('button[data-tab]'))b.onclick=()=>{
 $(tab).hidden=true;tab=b.dataset.tab!;$(tab).hidden=false
 document.querySelectorAll('button[data-tab]').forEach(x=>x.classList.toggle('active',x===b))
 updateDiff()
 revision++;clearScreen('Waiting for a frame')
 void poll()
}
$('keys').replaceChildren(...['Return','Tab','Escape','BackSpace','ctrl+s','ctrl+c','Up','Down','Left','Right'].map(k=>new Option(k)))
jobs.onchange=()=>{revision++;$('take').disabled=true;clearScreen('Changing guest');void poll()}
on('take',()=>changeGuest(requested?'resume':'take'))
on('stopGuest',()=>changeGuest('stopGuest'))
setInterval(refreshAge,250)
on('type',async()=>{await changeGuest('type',{text:$('text').value});$('text').value=''})
on('key',()=>changeGuest('key',{key:$('keys').value}))
$('screen').onclick=(e:MouseEvent)=>changeGuest('click',{x:Math.floor(1280*e.offsetX/$('screen').clientWidth),y:Math.floor(800*e.offsetY/$('screen').clientHeight)}).catch(()=>message('Take over before clicking'))
call('info').then((v:any)=>$('title').textContent=v.name+' · Monaco')
setInterval(poll,2000)
