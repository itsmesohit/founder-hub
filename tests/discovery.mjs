import assert from 'node:assert/strict'
import test from 'node:test'
import {discover,quality} from '../worker/discovery.mjs'
test('Only authorized engines see the public query. Routing changes by intent and checks permission before each request',async()=>{
 const old={...process.env}
 try{
  Object.assign(process.env,{FH_KEY_SEARCH:'fake1',FH_KEY_TAVILY:'fake2',FH_KEY_SERPER:'fake3',FH_KEY_REACH:'fake4'})
  const calls=[]
  let grants=0
  const read=async(u,opt)=>{
   const {hostname:h}=new URL(u);calls.push(h)
   assert.equal(opt.redirect,'error')
   if(h==='127.0.0.1')assert(!opt.headers||opt.headers.Authorization==='Bearer fake4')
   if(h==='google.serper.dev')assert.equal(opt.headers['X-API-KEY'],'fake3')
   if(h==='api.tavily.com')assert.equal(opt.headers.Authorization,'Bearer fake2')
   const rows=[{url:'https://'+h+'/page'}]
   return Response.json({results:rows,organic:rows,web:{results:rows}})
  }
  const run=(providers,q)=>discover({providers,origins:[]},q,5,'ALL',()=>grants++,read)
  await run(['serper','searxng','tavily','brave'],'market trends')
  assert.deepEqual(calls.splice(0),['127.0.0.1','api.tavily.com','google.serper.dev','api.search.brave.com'])
  await run(['brave','serper'],'keyword map')
  assert.deepEqual(calls.splice(0),['google.serper.dev','api.search.brave.com'])
  await run(['reach'],'find publisher')
  assert.deepEqual(calls,['127.0.0.1']);assert.equal(grants,7)
  await assert.rejects(run(['other'],'anything'))
  await assert.rejects(discover({providers:['brave']},'test',1,'ALL',()=>{throw Error('revoked')},read))
  assert.equal(calls.length,1)
 }finally{for(const k of ['FH_KEY_SEARCH','FH_KEY_TAVILY','FH_KEY_SERPER','FH_KEY_REACH'])if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k]}
})
test('Repeated text is labeled as corroboration only and snippets cannot increase coverage',()=>{
 const claim='This sentence is repeated by several sites'
 assert.match(quality({rows:[{claim,target:'a'},{claim,target:'b'},{claim:''}]},{target:2}),/1 repeated passages/)
 assert.match(quality({rows:[{claim:''}]},{target:2}),/0\/100/)
})

test('Snippet-only and same-host hits cannot crowd out allowed providers. Canonical links retain provenance',async()=>{
 const old=process.env.FH_KEY_TAVILY
 process.env.FH_KEY_TAVILY='fixture'
 try{
  const plan={origins:['https://a.example','https://b.example'],providers:['searxng','tavily']}
  const calls=[]
  const result=await discover(plan,'market',2,'ALL',()=>{},async u=>{
   calls.push(u)
   const links=calls.length===1?['https://other.example/','https://a.example/game?utm_source=x']:['https://a.example/game#again','https://b.example/']
   return Response.json({results:links.map(url=>({url}))})
  })
  assert.equal(calls.length,2)
  assert.deepEqual(result,[{url:'https://a.example/game',provider:'searxng'},{url:'https://b.example/',provider:'tavily'}])
  await assert.rejects(discover(plan,'market',1,'ALL',()=>{},async()=>new Response('',{status:429})),{status:429})
 }finally{if(old===undefined)delete process.env.FH_KEY_TAVILY;else process.env.FH_KEY_TAVILY=old}
})

test('Scoring favors distinct passages and ignores failed or snippet text',()=>{
 const one={target:'one',claim:'A daily puzzle with a weekly leaderboard for teams'}
 const score=r=>parseInt(quality({rows:r},{target:2}).match(/(\d+)\/100/)[1])
 assert(score([one,{...one,target:'two'}])<score([one,{target:'two',claim:'An independent observation'}]))
 assert.equal(score([{...one,method:'Snippet'},{...one,failure:'policy'}]),0)
})
