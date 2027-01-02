import {z} from 'zod'
import type {Metric} from './insights'

// The manual register is separate from both the daily ledger and provider budgets.
const token=/^[A-Za-z0-9_-]{1,80}$/
const item=z.object({
 day:z.string().date(),currency:z.enum(['USD','GBP','INR','CAD','EUR','AUD','SGD','AED']),
 kind:z.enum(['sale','refund','bill','oneoff','provider','allocation','closed']),
 ref:z.string().regex(token),order:z.string().max(80),
 amount:z.number().int().min(0).max(99999999999)
}).strict()
type Item=z.infer<typeof item>
function conflict(rows:Item[]){
 const refs=new Set<string>(),sales=new Map<string,Item>(),refunds=new Map<string,number>()
 const closed=new Set<string>(),days=new Set<string>()
 for(const r of rows){
  if(refs.has(r.ref))return 'Duplicate receipt reference'
  refs.add(r.ref)
  if(r.currency!==rows[0].currency)return 'Mixed receipt currencies'
  if(closed.has(r.day)||r.kind==='closed'&&days.has(r.day))return 'A closed day requires one statement and no activity'
  days.add(r.day)
  if(r.kind==='closed')closed.add(r.day)
  if((r.kind==='closed')!==(r.amount===0))return 'Only a closed day may use zero'
  if(r.kind==='sale'||r.kind==='refund'){
   if(!token.test(r.order))return 'Supply an order ID for each sale and refund'
  }else if(r.order)return 'Leave the order field blank for expenses and closed days'
  if(r.kind==='sale'){
   if(sales.has(r.order))return 'Duplicate order'
   sales.set(r.order,r)
  }
 }
 for(const r of rows)if(r.kind==='refund'){
  const sale=sales.get(r.order),total=(refunds.get(r.order)||0)+r.amount
  if(!sale||sale.day>r.day||total>sale.amount)return 'Refund predates, exceeds or lacks a sale'
  refunds.set(r.order,total)
 }
}
export const bookSchema=z.object({
 rows:z.array(item).max(5000),
 history:z.array(z.object({at:z.string().datetime(),previous:item}).strict()).max(5000)
}).strict().superRefine((book,ctx)=>{
 const message=conflict(book.rows)
 if(message)ctx.addIssue({code:'custom',message})
})
export type Book=z.infer<typeof bookSchema>
function byDay(rows:Item[]){
 const group=new Map<string,Item[]>()
 for(const r of rows){
  const set=group.get(r.day)||[]
  set.push(r)
  group.set(r.day,set)
 }
 return group
}
function totals(rows:Item[]){
 const sum=(k:Item['kind'])=>rows.reduce((n,r)=>n+(r.kind===k?r.amount:0),0)
 const bill=sum('bill'),oneoff=sum('oneoff'),provider=sum('provider'),allocation=sum('allocation')
 const revenue=sum('sale'),refunds=sum('refund'),expense=bill+oneoff+provider+allocation
 return {bill,oneoff,provider,allocation,revenue,refunds,expense,net:revenue-refunds-expense,orders:rows.filter(r=>r.kind==='sale').length}
}
function matches(m:Metric|undefined,rows:Item[]){
 if(!m||m.currency!==rows[0].currency)return false
 const v=totals(rows)
 // A six-column import states net revenue. A seventh column states refunds separately.
 return v.orders===m.orders&&v.expense===m.expense&&(m.refunds===undefined?
  m.revenue===v.revenue-v.refunds:m.revenue===v.revenue&&m.refunds===v.refunds)
}
export function importReceipts(csv:string,replace:boolean,ledger:Metric[],prior:Book|undefined,at:string):Book{
 const lines=csv.trim().split(/\r?\n/)
 if(lines.shift()?.trim()!=='day,currency,type,reference,order,amount'||!lines.length)throw Error('Use the receipts header and at least one row')
 const incoming=lines.map(line=>{
  const cells=line.split(',').map(x=>x.trim())
  const [day,currency,kind,ref,order,value]=cells
  if(cells.length!==6||!/^\d{1,9}(\.\d{1,2})?$/.test(value))throw Error('Use six receipt columns with up to two decimal places')
  const r=item.safeParse({day,currency,kind,ref,order,amount:Math.round(Number(value)*100)})
  if(!r.success)throw Error('Invalid receipt date, currency, type or reference')
  return r.data
 })
 const groups=byDay(incoming),old=prior?.rows||[],retire=old.filter(r=>groups.has(r.day))
 if(retire.length&&!replace)throw Error('Already reconciled. Confirm replacement of complete days')
 const rows=old.filter(r=>!groups.has(r.day)).concat(incoming)
 const history=[...(prior?.history||[]),...retire.map(previous=>({at,previous}))]
 if(rows.length>5000||history.length>5000)throw Error('Receipt register full')
 const problem=conflict(rows)
 if(problem)throw Error(problem)
 const index=new Map(ledger.map(r=>[r.day,r]))
 for(const [day,list] of groups)if(!matches(index.get(day),list))throw Error('Check income, refunds, costs, order count and currency against daily metrics for '+day)
 return {rows,history}
}
export function reconciliation(ledger:Metric[]=[],book:Book|undefined,day:string){
 const index=new Map(ledger.map(r=>[r.day,r])),weekly:Item[]=[],issues:string[]=[]
 let matched=0,hold=false
 for(const [date,rows] of byDay(book?.rows||[])){
  const age=(Date.parse(day)-Date.parse(date))/86400000
  if(!matches(index.get(date),rows)){
   issues.push(date)
   if(age>=0&&age<14)hold=true
  }else if(age>=0&&age<7){
   matched++;weekly.push(...rows)
  }
 }
 const currency=weekly[0]?.currency
 const value=totals(weekly)
 const money=(n:number)=>currency+' '+(n/100).toFixed(2)
 const summary=matched+'/7 days reconciled'+(matched?' · Matched days only · Sales '+money(value.revenue)+' · Refunds '+money(value.refunds)+' · Bills '+money(value.bill)+' · One-off '+money(value.oneoff)+' · Provider '+money(value.provider)+' · Allocated '+money(value.allocation)+' · Net '+money(value.net):' · Amounts unknown')+
  (issues.length?' · Check '+issues.length+' mismatched dates including '+issues.sort().reverse().slice(0,5).join(', '):'')
 return {matched,hold,issues,summary}
}
