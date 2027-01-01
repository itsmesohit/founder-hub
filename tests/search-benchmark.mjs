import test from 'node:test'
import assert from 'node:assert/strict'
import {benchmark,preview,grade,compare} from '../buildtools/search-benchmark.mjs'
test('Provider isolation, exact 20-question benchmark, result checks and no automatic route switch',async()=>{
 const results={}
 const wait=async()=>{}
 for(const provider of ['brave','searxng','tavily','serper']){
  let calls=0,keys=0
  const p=preview(provider,0)
  const request=async(url,o)=>{
   const u=new URL(url)
   assert.equal(u.hostname,{brave:'api.search.brave.com',searxng:'127.0.0.1',serper:'google.serper.dev',tavily:'api.tavily.com'}[provider])
   const query=o.body?JSON.parse(o.body).q||JSON.parse(o.body).query:u.searchParams.get('q')
   assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error')
   assert.equal(query,p.queries[calls++].query)
   assert.equal(JSON.stringify(o.headers).includes('fixture'),provider!=='searxng')
   const results=Array.from({length:8},(_,i)=>({url:'https://public.example/'+i,link:'https://public.example/'+i,description:'not retained'}))
   return Response.json({web:{results},organic:results,results})
  }
  const key=k=>{keys++;assert.equal(k,provider==='brave'?'FH_KEY_SEARCH':'FH_KEY_'+provider.toUpperCase());return 'fixture'}
  await assert.rejects(benchmark(provider,0,'wrong',{request,key,wait}))
  assert.equal(calls+keys,0)
  const result=await benchmark(provider,0,p.grant,{request,key,wait})
  assert.equal(calls,20);assert.equal(keys,provider==='searxng'?0:1)
  assert(!JSON.stringify(result).includes('not retained'))
  assert.throws(()=>grade(result,0))
  for(const row of result.rows){
   assert.equal(row.urls.length,5)
   Object.assign(row,{supportedBy:row.urls[1],review:'Synthetic fixture support',unsupported:0,interventions:0,costUSD:0})
  }
  result.price=0
  results[provider]=result
 }
 results.searxng.rows[0].supportedBy=false
 const score=compare(results.brave,results.searxng)
 assert(score.reviewCandidate);assert.equal(score.candidate.supported,19);assert.equal(score.activeRoute,'brave')
 results.searxng.rows[1].unsupported=1
 assert(!compare(results.brave,results.searxng).reviewCandidate)
})
test('Benchmark halts on the first failure without fallback or retry',async()=>{
 const p=preview('searxng',0)
 const result=await benchmark('searxng',0,p.grant,{request:async()=>new Response(null,{status:429})})
 assert.equal(result.rows.length,1);assert(result.rows[0].failed)
})
import {trial} from '../buildtools/reader-trial.mjs'
test('Optional reader only sees missing public content on stdin, no network, mount, credentials or action output',async()=>{
 const origin='https://public.example'
 const row={id:1,url:origin+'/help',failure:'dynamic',claim:''}
 const grant={url:row.url,origin,operation:'public-text',image:'sha256:'+'a'.repeat(64),until:Date.now()+90000,enabled:true}
 let calls=0
 const deps={fetchPage:async()=>{calls++;return Buffer.from('content')},run:async(args,bytes)=>{
  assert(args.includes('--network=none')&&args.includes('--read-only')&&!args.includes('-v')&&!args.includes('-e'))
  assert.equal(bytes.toString(),'content')
  return '{"text":"evidence"}'
 }}
 for(const flag of ['policy','redirect',''])await assert.rejects(trial(grant,{...row,failure:flag},deps))
 await assert.rejects(trial({...grant,enabled:false},row,deps))
 assert.equal(calls,0)
 const hit=await trial(grant,row,deps);assert.equal(hit.untrusted,'evidence')
 await assert.rejects(trial(grant,row,{...deps,run:async()=>'{"text":"hi","action":"send"}'}))
})
