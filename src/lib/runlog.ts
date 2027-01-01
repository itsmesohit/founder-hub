// Metadata-only journal for the signed-in local owner. Names are joined to
// workspace tasks by the UI. Never persist a request, credential or tool output.
import {database} from '../local'
import type {Business} from './model'
import type {Run} from './agents'

export const schema=`
 CREATE TABLE IF NOT EXISTS run_settings(id INTEGER PRIMARY KEY,paused INTEGER NOT NULL);
 INSERT OR IGNORE INTO run_settings VALUES(1,0);
 CREATE TABLE IF NOT EXISTS run_log(
  seq INTEGER PRIMARY KEY, business TEXT NOT NULL, run TEXT NOT NULL,
  task TEXT NOT NULL, agent TEXT NOT NULL, action TEXT NOT NULL, automatic INTEGER NOT NULL,
  created TEXT NOT NULL, started TEXT NOT NULL, closed TEXT NOT NULL, phase TEXT NOT NULL,
  steps TEXT NOT NULL, UNIQUE(business,run));
 CREATE INDEX IF NOT EXISTS run_pending ON run_log(automatic,started,closed);
 CREATE INDEX IF NOT EXISTS run_history ON run_log(business,closed,seq);
`
export const cutoff=()=>new Date(Date.now()-86400000).toISOString()
const eventsFor=(text:string,since=cutoff())=>(JSON.parse(text) as [string,string][]).filter(([time])=>time>since).slice(-12)
// Run housekeeping only on startup and a timer. Reading a log never adds events.
export function trimRuns(){
 const d=database(),since=cutoff()
 d.prepare("DELETE FROM run_log WHERE closed<>'' AND closed<=?").run(since)
 d.exec("DELETE FROM run_log WHERE seq IN (SELECT seq FROM run_log WHERE closed<>'' ORDER BY seq DESC LIMIT -1 OFFSET 2000)")
 const save=d.prepare('UPDATE run_log SET steps=? WHERE seq=?')
 for(const r of d.prepare("SELECT seq,steps FROM run_log WHERE created<=? AND steps<>'[]'").all(since)){
  const kept=JSON.stringify(eventsFor(r.steps as string,since))
  if(kept!==r.steps)save.run(kept,r.seq)
 }
}
const codes=new Set(['resources','starting','files','working','model','response','reviewer','testing','research','editing','reviewing','saving','missing_key','quota','cooldown','startup_failed','interrupted','waiting','suspended','policy','connecting','waiting_worker','failed'])
function append(business:string,run:string,code:string,close=false,at=new Date().toISOString()){
 const d=database()
 const old=d.prepare("SELECT steps,phase FROM run_log WHERE business=? AND run=? AND closed=''").get(business,run)
 if(!old||old.phase===code)return
 const events=eventsFor(old.steps as string)
 // One entry per phase. Repeated turns refresh the current status only.
 if(!events.some(([,kind])=>kind===code))events.push([at,code])
 if(events.length>12)events.splice(1,events.length-12)
 d.prepare('UPDATE run_log SET phase=?,started=CASE WHEN ? THEN ? ELSE started END,closed=?,steps=? WHERE business=? AND run=?')
  .run(code,Number(code==='started'),at,close?at:'',JSON.stringify(events),business,run)
}
export function step(business:string,run:string,code:string){
 if(!codes.has(code))throw Error('Unknown worker phase')
 append(business,run,code)
}
export function trackRuns(c:Business,before:Run[],startup=false){
 const runs=c.studio?.runs||[]
 const d=database()
 for(const r of runs){
  const previous=before.find(x=>x.id===r.id)
  if(!previous){
   const phase=r.automatic||r.toolAuto?'queued':'manual'
   d.prepare('INSERT OR IGNORE INTO run_log(business,run,task,agent,action,automatic,created,started,closed,phase,steps) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(c.id,r.id,r.task,r.agent,r.action,Number(!!(r.automatic||r.toolAuto)),r.created,r.started,'',phase,JSON.stringify(r.created>cutoff()?[[r.created,phase]]:[]))
  }
  if(r.automatic&&previous&&!previous.automatic){
   d.prepare('UPDATE run_log SET automatic=1 WHERE business=? AND run=?').run(c.id,r.id)
   append(c.id,r.id,'queued')
  }
  if(r.started&&!previous?.started&&!startup)append(c.id,r.id,'started',false,r.started)
  if(startup&&r.started)step(c.id,r.id,'interrupted')
 }
 for(const r of before){
  if(runs.some(x=>x.id===r.id))continue
  const t=c.tasks.find(t=>t.id===r.task)
  append(c.id,r.id,t?.status==='In review'?'submitted':t?.status==='Blocked'&&!t.reason.startsWith('Job was stopped')?'blocked':'stopped',true)
 }
}
export function logPage(url:URL){
 const p=url.searchParams,d=database()
 const history=p.get('view')==='history'
 const conditions=[history?'closed>?':"closed=''"]
 const args:(string|number)[]=history?[cutoff()]:[]
 for(const key of ['business','agent','task']){
  const value=p.get(key)
  if(value){conditions.push(key+'=?');args.push(value)}
 }
 const before=Number(p.get('before'))
 const where=conditions.join(' AND ')
 const count=d.prepare('SELECT count(*) AS n FROM run_log WHERE '+where).get(...args)!.n
 if(Number.isSafeInteger(before)&&before>0){conditions.push('seq<?');args.push(before)}
 const rows=d.prepare('SELECT * FROM run_log WHERE '+conditions.join(' AND ')+' ORDER BY seq DESC LIMIT 51').all(...args)
 const more=rows.length>50
 const runs=rows.slice(0,50).map(r=>({...r,steps:eventsFor(r.steps as string)}))
 return Response.json({runs,more,count,paused:!!d.prepare('SELECT paused FROM run_settings WHERE id=1').get()?.paused},{headers:{'cache-control':'no-store'}})
}
