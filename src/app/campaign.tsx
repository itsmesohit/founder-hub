import {useState} from 'react'
export function previews(text:string){
 const brief=text.trim()
 return [
  ['YouTube','In this video\n'+brief],
  ['Instagram',brief+'\n\nWhich part would you try first?'],
  ['LinkedIn','What we’re working on\n\n'+brief],
  ['X',brief.slice(0,245)+'\nWhat would you add?']
 ]
}
export function Campaign({initial,download,save}:{initial:string,save:(title:string,details:string,due:string)=>void,download:(file:string,content:unknown)=>void}){
 const [due,date]=useState('')
 const [brief,write]=useState(initial.slice(0,900)),[channel,pick]=useState('YouTube')
 const [media,preview]=useState(''),[meta,set]=useState<Record<string,string>>({})
 const fields=[['account','Owned account ID'],['goal','Campaign goal'],['claims','Claim sources or no factual claims'],['license','Rights or license reference'],['alt','Alternative text'],['mediaId','Reviewed upload or container ID, if applicable'],['zone','Planning time zone'],['price','Confirmed price and currency'],['quota','Quota remaining']]
 const [edits,edit]=useState<Record<string,string>>({})
 const deck=previews(brief)
 const caption=edits[channel]??deck.find(x=>x[0]===channel)![1]
 const select=(name:string)=>{pick(name);set({});preview('')}
 return <details className="callout"><summary>Campaign drafts · local only</summary>
 <label>Brief<textarea value={brief} maxLength={900} onChange={e=>{write(e.target.value);edit({})}}/></label>
 <div className="line">{deck.map(([name])=><button key={name} type="button" className={channel===name?'primary':'secondary'} onClick={()=>select(name)}>{name}</button>)}</div>
 <label>{channel} caption<textarea rows={4} value={caption} maxLength={2000} onChange={e=>edit({...edits,[channel]:e.target.value})}/></label>
 <div className="two">{fields.map(([k,s])=><label key={k}>{s}<input value={meta[k]||''} maxLength={350} onChange={e=>set({...meta,[k]:e.target.value})}/></label>)}</div>
 <label>Optional local image preview<input key={channel} type="file" accept="image/png,image/jpeg" onChange={e=>{
 const f=e.target.files?.[0];preview('')
 if(f&&f.size<5000000&&['image/jpeg','image/png'].includes(f.type)){
 const reader=new FileReader();reader.onload=()=>preview(String(reader.result));reader.readAsDataURL(f)
 }
 }}/></label>
 {media&&<img style={{maxWidth:'100%',maxHeight:190}} src={media} alt={meta.alt||'Draft'}/>}
 <label>Local review date<input type="date" value={due} onChange={e=>date(e.target.value)}/></label>
 <button type="button" className="secondary" disabled={!due||!caption.trim()||!meta.account?.trim()} onClick={()=>save('Review '+channel+' draft · '+meta.account.slice(0,50),[caption,...fields.map(([k,s])=>s+' · '+(meta[k]||'Missing')),'Local draft. No publication permission.'].join('\n'),due)}>Add to editorial calendar</button>
 <p>Export includes text and references only. Review uploads separately. Switching channel clears account details.</p>
 <button type="button" className="secondary" onClick={()=>download('draft-'+channel+'.json',{name:'social'+channel,input:{...meta,caption,channel,due,operation:'draft'}})}>Export local draft</button>
 </details>
}
