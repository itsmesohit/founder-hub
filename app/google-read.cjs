'use strict'
const {ensure}=require('./core.cjs')
const names={'Analytics':'FH_KEY_ANALYTICS','AdSense':'FH_KEY_ADSENSE','Search Console':'FH_KEY_CONSOLE'}
async function totals({source,resource,start,end},vault,request=fetch){
 ensure(Object.hasOwn(names,source)&&typeof resource==='string'&&resource.length<=250,'Choose a reporting service and resource.')
 ensure([start,end].every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d)&&start<=end&&Date.parse(end)-Date.parse(start)<=90*86400000&&Date.parse(end)<=Date.now(),'Choose a valid past reporting period up to 91 days.')
 const key=vault[names[source]]
 ensure(key,'Save a read-only OAuth token in '+names[source]+'.')
 let url,body,fields,read
 if(source==='Analytics'){
  ensure(/^\d{1,20}$/.test(resource),'Enter a numeric GA4 property ID.')
  url='https://analyticsdata.googleapis.com/v1beta/properties/'+resource+':runReport'
  fields=['activeUsers','sessions','screenPageViews','keyEvents','totalRevenue']
  body={dateRanges:[{startDate:start,endDate:end}],metrics:fields.map(name=>({name}))}
  read=d=>d.rows?.[0]?.metricValues?.map(v=>v.value)
 }else if(source==='Search Console'){
  ensure(/^(sc-domain:[a-z0-9.-]+|https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9/_-]*)$/.test(resource),'Enter a Search Console property URL or sc-domain name.')
  url='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(resource)+'/searchAnalytics/query'
  body={startDate:start,endDate:end}
  fields=['clicks','impressions','ctr','position']
  read=d=>fields.map(k=>d.rows?.[0]?.[k])
 }else{
  ensure(/^pub-\d{10,24}$/.test(resource),'Enter a publisher ID starting with pub-.')
  fields=['ESTIMATED_EARNINGS','PAGE_VIEWS','CLICKS']
  const query=new URLSearchParams({dateRange:'CUSTOM'})
  for(const [name,value] of [['startDate',start],['endDate',end]])value.split('-').forEach((v,i)=>query.set(name+'.'+['year','month','day'][i],String(Number(v))))
  for(const k of fields)query.append('metrics',k)
  url='https://adsense.googleapis.com/v2/accounts/'+resource+'/reports:generate?'+query
  read=d=>(d.totals??d.rows?.[0])?.cells?.map(c=>c.value)
 }
 const res=await request(url,{redirect:'error',signal:AbortSignal.timeout(18000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})})
 ensure(res.ok,'Report unavailable. Check resource, read-only scopes and token expiry. HTTP '+res.status)
 const payload=await res.json(),values=read(payload)
 ensure(values?.length===fields.length&&values.every(n=>typeof n==='number'||typeof n==='string'&&n.trim()&&Number.isFinite(Number(n))),'No complete totals for this period.')
 const currency=payload.metadata?.currencyCode||payload.headers?.find(h=>h.currencyCode)?.currencyCode
 return {source,start,end,at:new Date().toISOString(),values:fields.map((name,i)=>({name:name+(/Revenue|EARNINGS/.test(name)?' ('+(/^[A-Z]{3}$/.test(currency)?currency:'check currency')+')':''),value:String(values[i])}))}
}
module.exports={totals}

