'use strict'
const {createHmac,timingSafeEqual,createHash}=require('node:crypto')
const {createServer}=require('node:http')
const match=(a,b)=>typeof a==='string'&&typeof b==='string'&&b.length>=16&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
const signed=(key,raw,prefix,expected)=>key?.length>=16&&match(expected,prefix+createHmac('sha256',key).update(raw).digest('hex'))
function parse(channel,headers,raw,v,now=Date.now()){
 const x=JSON.parse(raw)
 let item
 if(channel==='Slack'){
  const t=headers['x-slack-request-timestamp']
  if(!/^\d{10}$/.test(t)||Math.abs(now-Number(t)*1000)>300000||!signed(v.FH_KEY_SLACK_SIGN,'v0:'+t+':'+raw,'v0=',headers['x-slack-signature']))throw Error()
  if(x.type==='url_verification'&&typeof x.challenge==='string')return {challenge:x.challenge}
  const e=x.event
  if(!e||e.bot_id||e.subtype||!['app_mention','message'].includes(e.type)||e.channel!==v.FH_SLACK_CHANNEL||!e.user)return []
  item=[x.event_id,e.channel,e.text,e.thread_ts||e.ts]
 }else if(channel==='Telegram'){
  if(!match(headers['x-telegram-bot-api-secret-token'],v.FH_KEY_TELEGRAM_HOOK))throw Error()
  if(x.message?.from?.is_bot||String(x.message?.chat?.id)!==v.FH_TELEGRAM_CHAT)return []
  item=[String(x.update_id),v.FH_TELEGRAM_CHAT,x.message?.text,String(x.message?.message_id)]
 }else if(channel==='WhatsApp'){
  if(!signed(v.FH_KEY_WHATSAPP_SIGN,raw,'sha256=',headers['x-hub-signature-256']))throw Error()
  const result=[]
  for(const e of x.entry||[])for(const {value} of e.changes||[]){
   if(value?.metadata?.phone_number_id!==v.FH_WHATSAPP_PHONE_ID)continue
   for(const m of value?.messages||[])if(m.type==='text'&&m.from===v.FH_WHATSAPP_TO&&Number(m.timestamp)*1000>now-23*3600000&&Number(m.timestamp)*1000<=now+30000)result.push(make([m.id,m.from,m.text?.body,m.id],channel,Number(m.timestamp)*1000))
  }
  return result
 }else throw Error()
 return item[2]?[make(item,channel,now)]:[]
}
function make([key,recipient,text,thread],channel,at){
 if(!key||!recipient||!thread||![key,recipient,thread,text].every(v=>typeof v==='string')||text.length>4000||thread.length>240||!text.trim())throw Error()
 return {id:createHash('sha256').update(JSON.stringify([channel,key])).digest('hex'),channel,recipient,thread,text:text.trim(),at}
}
function listen({port,keys,save}){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error()
 const server=createServer({requestTimeout:15000,headersTimeout:8000},async(req,res)=>{
  const end=(status,v='')=>{res.writeHead(status,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(v)}
  try{
   if(req.headers.origin)return end(403)
   const u=new URL(req.url,'http://127.0.0.1'),v=keys()
   if(req.method==='GET'&&u.pathname==='/WhatsApp'&&match(u.searchParams.get('hub.verify_token'),v.FH_KEY_WHATSAPP_VERIFY)&&u.searchParams.get('hub.mode')==='subscribe')return end(200,u.searchParams.get('hub.challenge'))
   if(req.method!=='POST')return end(404)
   let raw=''
   req.setEncoding('utf8')
   for await(const part of req){raw+=part;if(raw.length>128000)return end(413)}
   const items=parse(u.pathname.slice(1),req.headers,raw,v)
   if(items.challenge)return end(200,items.challenge)
   for(const item of items)if(!await save(item))return end(503)
   end(200,'ok')
  }catch{end(403)}
 })
 server.maxConnections=10
 return new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',()=>ok(server)))
}
async function reply(item,text,v,request=fetch){
 const {channel,recipient,thread,at}=item
 if(typeof text!=='string'||!text.trim()||text.length>2800)throw Error()
 let url,body,token
 if(channel==='Slack'&&recipient===v.FH_SLACK_CHANNEL){
  url='https://slack.com/api/chat.postMessage';token=v.FH_KEY_SLACK
  body={text,channel:recipient,thread_ts:thread,unfurl_links:false,unfurl_media:false,mrkdwn:false}
 }else if(channel==='Telegram'&&recipient===v.FH_TELEGRAM_CHAT&&/^[\d]+:[\w-]+$/.test(v.FH_KEY_TELEGRAM)){
  url='https://api.telegram.org/bot'+v.FH_KEY_TELEGRAM+'/sendMessage'
  body={chat_id:recipient,text,reply_parameters:{message_id:Number(thread)},link_preview_options:{is_disabled:true}}
 }else if(channel==='WhatsApp'&&recipient===v.FH_WHATSAPP_TO&&Date.now()-at<23*3600000&&/^v\d{1,2}\.0$/.test(v.FH_WHATSAPP_VERSION)&&/^\d+$/.test(v.FH_WHATSAPP_PHONE_ID)){
  url='https://graph.facebook.com/'+v.FH_WHATSAPP_VERSION+'/'+v.FH_WHATSAPP_PHONE_ID+'/messages';token=v.FH_KEY_WHATSAPP
  body={messaging_product:'whatsapp',to:recipient,context:{message_id:thread},type:'text',text:{body:text,preview_url:false}}
 }else throw Error()
 if(!token&&channel!=='Telegram')throw Error()
 const response=await request(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(18000),headers:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 if(!response.ok)throw Error()
 const data=await response.json()
 const receipt=channel==='WhatsApp'?data.messages?.[0]?.id:
  data.ok===true?(channel==='Slack'&&data.channel===recipient?data.ts:
   channel==='Telegram'&&String(data.result?.chat?.id)===recipient?data.result?.message_id:undefined):undefined
 if(!['string','number'].includes(typeof receipt)||!/^[A-Za-z0-9_.:=+/-]{1,240}$/.test(String(receipt)))throw Error('Missing provider receipt')
 return String(receipt)
}
module.exports={parse,listen,reply}

