'use strict'
const root=document.querySelector('main'),msg=document.querySelector('#msg')
const add=(parent,tag,text='')=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
let busy=false,last='',alerts=false,valid=0
const filters=new Map()
function rememberFields(){
 const focus=document.activeElement
 const states=new Map()
 for(const el of root.querySelectorAll('[data-field]')){
  states.set(el.dataset.field,{value:el.tagName==='DETAILS'?el.open:el.value,active:focus===el,start:el.selectionStart,end:el.selectionEnd})
 }
 return ()=>{
  for(const el of root.querySelectorAll('[data-field]')){
   const prev=states.get(el.dataset.field)
   if(!prev)continue
   if(el.tagName==='DETAILS')el.open=prev.value
   else if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===prev.value))el.value=prev.value
   if(prev.active){el.focus({preventScroll:true});if(prev.start!=null)el.setSelectionRange(prev.start,prev.end)}
  }
 }
}
const worker=navigator.serviceWorker?.register('/sw.js').catch(()=>null)
document.querySelector('#notify').onclick=async()=>{alerts=!!worker&&!!window.Notification&&await Notification.requestPermission()==='granted';msg.textContent=alerts?'Alerts enabled while this app is open':'Alerts unavailable'}
function action(parent,label,fn){const b=add(parent,'button',label);b.onclick=fn}
async function refresh(){
 if(busy)return
 busy=true
 try{
  const r=await fetch('/api',{headers:{'x-team':'1'}})
  if(!r.ok)throw Error()
  const {view,role,token,pushKey,subscribed}=await r.json()
  if(document.hidden)return
  valid=Date.now()+110000
  const signature=view.map(c=>c.id+':'+c.rev).join(',')
  if(alerts&&last&&signature!==last)(await worker)?.showNotification('Founder Hub',{body:'The team workspace changed. Review updates.'})
  const restore=rememberFields()
  last=signature;root.replaceChildren()
  msg.textContent=role+' · Updated '+new Date().toLocaleTimeString()
  if(worker&&pushKey&&view.length&&'PushManager' in window){
   action(root,subscribed?'Disable background alerts':'Enable background alerts',async()=>{
    if(busy)return
    busy=true
    try{
     const reg=await navigator.serviceWorker.ready
     let sub=await reg.pushManager.getSubscription()
     if(!subscribed){
      if(!confirm('Use this browser’s push service for generic alerts until the private portal stops? No task text will be sent.'))return
      const key=Uint8Array.from(atob(pushKey.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0))
      sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
     }
     const response=await fetch('/api',{method:'POST',headers:{'x-team':token,'Content-Type':'application/json'},
      body:JSON.stringify({business:view[0].id,op:'push',endpoint:subscribed?null:sub.endpoint})})
     if(!response.ok)throw Error()
     if(subscribed)await sub?.unsubscribe()
     busy=false;await refresh()
    }catch{msg.textContent='Background alerts unavailable. Check browser permissions, enrollment and the portal.'}finally{busy=false}
   })
  }
  for(const c of view){
   const box=add(root,'article')
   add(box,'h2',c.name);add(box,'p',c.summary);add(box,'small',c.status)
   const send=async(op,payload={})=>{
    if(busy)return
    busy=true
    try{
     const out=await fetch('/api',{method:'POST',headers:{'x-team':token,'Content-Type':'application/json'},body:JSON.stringify({op,business:c.id,rev:c.rev,...payload})})
     if(!out.ok)throw Error()
     for(const el of box.querySelectorAll('[data-field]')){
      if(op==='assign'&&el.dataset.field===c.id+'/title'||['submit','comment'].includes(op)&&el.dataset.field===c.id+'/note/'+payload.task)el.value=''
     }
     busy=false;await refresh()
    }catch{msg.textContent='Update rejected or unconfirmed. Refresh and check before trying again.'}finally{busy=false}
   }
   if(role==='operator'){
    if(!c.paused)action(box,'Pause new jobs',()=>{if(confirm('Pause new jobs for '+c.name+'? Resume on the desktop.'))return send('pause')})
    if(c.jobs?.length){
     add(box,'h3','Worker activity')
     for(const j of c.jobs){
      const row=add(box,'div')
      add(row,'strong',j.title)
      add(row,'p',j.agent+' · '+j.operation+' · '+(j.started?'Claimed ':'Queued ')+new Date(j.started||j.created).toLocaleString())
      if(j.removable)action(row,'Remove from queue',()=>{
       if(confirm('Remove this draft from the queue? The assignment stays open.'))return send('unqueue',{job:j.id})
      })
     }
    }
    const title=add(box,'input');title.placeholder='New assignment';title.dataset.field=c.id+'/title'
    const select=add(box,'select');select.dataset.field=c.id+'/person';select.setAttribute('aria-label','Assignee')
    for(const person of c.assignees)add(select,'option',person)
    action(box,'Assign task',()=>send('assign',{title:title.value,assignee:select.value}))
   }
   const mode=add(box,'select');mode.setAttribute('aria-label','Filter tasks')
   for(const label of ['All tasks','Needs attention','Open tasks','My tasks','Completed'])add(mode,'option',label)
   mode.value=filters.get(c.id)||'All tasks'
   const count=add(box,'small'),rows=[]
   mode.onchange=()=>{
    let n=0
    filters.set(c.id,mode.value)
    for(const {item,t} of rows){
     const open=!['Done','Cancelled'].includes(t.status)
     item.hidden=![true,['Blocked','In review'].includes(t.status),open,t.mine,t.status==='Done'][mode.selectedIndex]
     if(!item.hidden)n++
    }
    count.textContent=n+' of '+c.tasks.length+' shown'
   }
   for(const t of c.tasks){
    const item=add(box,'details');item.dataset.field=c.id+'/detail/'+t.id;rows.push({item,t});add(item,'summary',t.title+' · '+t.status)
    add(item,'small',t.assignee+' · '+(t.due||'No due date'))
    add(item,'pre',t.details)
    if(t.evidence)add(item,'pre',t.evidence)
    if(t.reason)add(item,'pre',t.reason)
    for(const m of t.comments)add(item,'p',m.by+' · '+m.text)
    const note=add(item,'textarea');note.dataset.field=c.id+'/note/'+t.id;note.placeholder='Discussion or result'
    action(item,'Comment',()=>send('comment',{task:t.id,text:note.value}))
    if(t.mine&&['To do','In progress'].includes(t.status))action(item,'Submit for review',()=>send('submit',{task:t.id,text:note.value}))
    if(t.accept)action(item,'Accept human result',()=>{if(confirm('Accept this submitted work?'))return send('accept',{task:t.id})})
   }
   mode.onchange()
  }
  restore()
 }catch{valid=0;root.replaceChildren();msg.textContent='Offline or access expired.'}finally{busy=false}
}
document.querySelector('#reload').onclick=refresh
setInterval(()=>{if(!document.hidden&&(Date.now()>valid||!root.querySelector('details[open]')&&!root.contains(document.activeElement)))void refresh()},20000)
document.addEventListener('visibilitychange',()=>{if(document.hidden){root.replaceChildren();valid=0}else void refresh()})
void refresh()
