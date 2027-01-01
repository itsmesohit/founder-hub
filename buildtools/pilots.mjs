// Entirely offline teaching examples. Integer cents, synthetic baskets, no merchant APIs.
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
const validDay=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
export function basket(total,category,day,offers){
 const cents=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000
 if(!cents(total)||!category||!validDay(day))throw Error('Use cents, category and a calendar date.')
 let best=total,codes=[]
 for(const o of offers){
  if(!o.code||!validDay(o.until)||!cents(o.min)||!Array.isArray(o.exclude)||Number(o.off!==undefined)+Number(o.percent!==undefined)!==1||
     (o.off!==undefined?!cents(o.off):!Number.isInteger(o.percent)||o.percent<=0||o.percent>100))throw Error('Check offer terms.')
  if(o.until<day||o.min>total||o.exclude.includes(category))continue
  const due=Math.max(0,total-(o.off??Math.floor(total*o.percent/100)))
  if(due<best){best=due;codes=[o.code]}
  else if(due===best&&due<total)codes.push(o.code)
 }
 return {total:best,savings:total-best,codes}
}
export const offers=[{code:'SAVE150',min:1000,until:'2027-01-31',exclude:['gift'],off:150},{code:'TEN',min:500,until:'2027-01-31',exclude:['gift'],percent:10}]
export const examples=[400,1000,1500,2600].map(cents=>({cents,...basket(cents,'books','2027-01-01',offers)}))
export function worksheet(size){
 if(!['A4','Letter'].includes(size))throw Error('Unsupported paper')
 const items=Array.from({length:12},(_,i)=>[i%7+1,(i*3+4)%11])
 return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Addition trail · ${size}</title>
 <style>@page{size:${size};margin:18mm}body{color:#123c35;max-width:170mm;margin:auto;font:14pt Arial,sans-serif}
 h1{font-size:28pt;margin:10mm 0 3mm} header{border-bottom:1mm solid #235c4d;padding:4mm 0;letter-spacing:1.5pt;font-size:11pt}
 main{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin:10mm 0}
 div{padding:5mm 3mm;border:1px solid #89a69d;border-radius:2mm;font-size:18pt}
 span{display:inline-block;width:10mm;font-size:10pt}footer{border-top:1pt dashed #789e90;font-size:11pt;padding-top:4mm}</style>
 <header>PRINT &amp; LEARN · NUMBER PRACTICE · ${size}</header>
 <h1>Addition trail</h1><p>Write each sum in the blank. Circle the largest sum.</p><p>Name ________________________</p>
 <main>${items.map(([a,b],i)=>`<div><span>${i+1}</span>${a} + ${b} = ____</div>`).join('')}</main>
 <footer>Answer key · Fold under before solving<br><br>${items.map(([a,b],i)=>(i+1)+') '+(a+b)).join(' · ')}</footer></html>`
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const root=resolve(process.argv[2])
 mkdirSync(root)
 for(const format of ['A4','Letter'])writeFileSync(join(root,format+'.html'),worksheet(format),{flag:'wx'})
 writeFileSync(join(root,'example-shop.json'),JSON.stringify({terms:offers,examples},null,2),{flag:'wx'})
}
