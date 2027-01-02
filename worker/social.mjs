import {hash,once,EffectError} from './effects.mjs'
const need=(ok,msg='Review the exact social draft, account, quota, scope and price again.')=>{if(!ok)throw new EffectError(msg)}
const id=/^[A-Za-z0-9_-]{1,100}$/
export const channels={
 YouTube:{origin:'https://www.googleapis.com/youtube/v3',scope:'youtube.force-ssl'},
 Instagram:{origin:'https://graph.instagram.com',scope:'instagram_business_content_publish'},
 LinkedIn:{origin:'https://api.linkedin.com',scope:'w_member_social'},
 X:{origin:'https://api.x.com/2',scope:'tweet.write'}
}
// Mutates only reviewed content. Staging media or scheduling never implies publication.
export async function social(job,c,target,verify,request=fetch){
 const d=job.params.input,rule=Object.hasOwn(channels,d.channel)&&channels[d.channel]
 need(rule&&target.enabled===true&&target.business===job.business&&c.business===job.business&&target.channel===d.channel&&target.agents.includes(job.agent)&&target.owned===true&&target.scope===rule.scope)
 need(d.operation==='publish'&&target.operation==='publish'&&id.test(d.account)&&d.account===target.account&&Date.parse(target.expires)>Date.now())
 need(['caption','goal','claims','license','zone','price','quota'].every(k=>typeof d[k]==='string'&&d[k].trim())&&d.price===target.price&&Number.isSafeInteger(+d.quota)&&+d.quota>=target.units&&target.units>0&&Number.isFinite(target.units))
 need(hash(d)===target.approvedHash&&/^FH_KEY_SOCIAL_[A-Z0-9_]+$/.test(target.key)&&process.env[target.key])
 need(!job.analyse)
 need(['YouTube','Instagram'].includes(d.channel)?id.test(d.mediaId||'')&&d.alt?.trim():!d.mediaId)
 // Approval can expire or be withdrawn while an ownership lookup is pending.
 const snapshot=hash(target)
 const recheck=async()=>{
  await verify()
  need(hash(target)===snapshot&&hash(d)===target.approvedHash&&Date.parse(target.expires)>Date.now())
 }
 const call=async(path,method='GET',body)=>{
  await recheck()
  const headers={authorization:'Bearer '+process.env[target.key],accept:'application/json'}
  if(body)headers['content-type']='application/json'
  if(d.channel==='LinkedIn'){
   need(/^20\d{4}$/.test(target.version));headers['LinkedIn-Version']=target.version;headers['X-Restli-Protocol-Version']='2.0.0'
  }
  const r=await request(rule.origin+path,{method,headers,redirect:'error',signal:AbortSignal.timeout(20000),body:body?JSON.stringify(body):undefined})
  need(r.ok,'Provider blocked the request. Check the account, access and quota.')
  return r.headers.get('x-restli-id')?{id:r.headers.get('x-restli-id')}:await r.json()
 }
 const a=d.account,m=d.mediaId
 let publish
 switch(d.channel){
  case 'YouTube':{
   const me=await call('/channels?part=id&mine=true')
   need(me.items?.length===1&&me.items[0].id===a)
   const v=(await call('/videos?part=snippet,status&id='+m)).items?.[0]
   need(v?.snippet?.channelId===a&&v.snippet.description===d.caption&&v.status?.privacyStatus==='private'&&!v.status.publishAt)
   publish=async()=>{
    const r=await call('/videos?part=status','PUT',{id:m,status:{...v.status,privacyStatus:'public'}})
    need(r.id===m&&r.status?.privacyStatus==='public')
    return {id:r.id,visibility:'public'}
   };break
  }
  case 'Instagram':{
   need(/^v\d{2}\.0$/.test(target.version)&&target.mediaId===m&&target.captionHash===hash(d.caption))
   const v='/'+target.version
   need(String((await call(v+'/me?fields=user_id')).user_id)===a)
   need((await call(v+'/'+m+'?fields=status_code')).status_code==='FINISHED')
   publish=async()=>{
    const r=await call(v+'/'+a+'/media_publish','POST',{creation_id:m})
    need(id.test(r.id||''))
    const check=await call(v+'/'+r.id+'?fields=id,caption,permalink')
    need(check.id===r.id&&check.caption===d.caption&&/^https:\/\/www\.instagram\.com\//.test(check.permalink))
    return {id:r.id,visibility:'Published permalink verified. Audience follows account settings.'}
   };break
  }
  case 'LinkedIn':{
   need((await call('/v2/userinfo')).sub===a)
   publish=async()=>{
    const author='urn:li:person:'+a
    const r=await call('/rest/posts','POST',{author,commentary:d.caption,visibility:'PUBLIC',distribution:{feedDistribution:'MAIN_FEED',targetEntities:[],thirdPartyDistributionChannels:[]},lifecycleState:'PUBLISHED',isReshareDisabledByAuthor:false})
    need(/^urn:li:(share|ugcPost):\d+$/.test(r.id))
    const item=await call('/rest/posts/'+encodeURIComponent(r.id))
    need(item.author===author&&item.visibility==='PUBLIC'&&item.lifecycleState==='PUBLISHED')
    return {id:r.id,visibility:'PUBLIC'}
   };break
  }
  case 'X':{
   const me=(await call('/users/me?user.fields=protected')).data
   need(me?.id===a&&typeof me.protected==='boolean'&&d.caption.length<=280)
   publish=async()=>{
    const r=(await call('/tweets','POST',{text:d.caption})).data
    need(/^\d+$/.test(r?.id||'')&&r.text===d.caption)
    return {id:r.id,visibility:me.protected?'protected account':'public account'}
   }
  }
 }
 const result=await once(c.business,[d.channel,a,m||'',d.caption],recheck,publish)
 return d.channel+' • '+a+' • '+result.id+' • '+result.visibility
}
