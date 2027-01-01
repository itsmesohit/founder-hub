import ventures from './ventures.json'
import type {Business,Task} from './model'
export const now=()=>new Date().toISOString()
export const uid=()=>crypto.randomUUID()
export function blank(input:Partial<Business>):Business{
 return {id:uid(),rev:0,name:'',about:'',stage:'Planning',color:0,goal:'',measure:'',limits:'',members:[],tasks:[],ideas:[],notes:[],files:[],log:[],...input}
}
export function task(input:Partial<Task>):Task{
 return {id:uid(),title:'',details:'',assignee:'Founder',status:'To do',created:now(),updated:now(),priority:'Medium',depends:'',due:'',idea:'',reason:'',evidence:'',author:'',by:'',...input}
}
export function seed():Business[]{
 const records=[3,0,1,2,4,5,6,7].map((idx,color)=>{
  const v=ventures[idx]
  const c=blank({id:v.slug,color,name:v.name,about:v.category,stage:color===0?'Pilot':'Planning',goal:v.goal,limits:v.limits,measure:v.measure})
  c.ideas=[{id:uid(),title:v.test,details:v.steps,created:now(),state:'Inbox'}]
  c.notes=[{id:uid(),title:'First validation plan',tag:'Plan',details:[v.goal,v.steps,'Measure\n'+v.measure,'Boundaries\n'+v.limits].join('\n\n'),by:'Starter kit',updated:now()}]
  c.log=[{time:now(),by:'Starter kit',what:'Created a local starter with a proposed validation plan',ref:''}]
  return c
 })
 records.push(blank({id:'b09-videos',color:5,name:'Unassigned',about:'Reserved until a measurable goal is defined',stage:'Paused'}))
 return records
}
