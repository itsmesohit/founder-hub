// Synthetic regression lab. No live Sample Studio data, network, keys or publish rights.
import {mkdir,writeFile,realpath} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {git} from '../worker/engineering.mjs'
const broken=`export function save(rows: {id:string,score:number}[], round:{id:string,score:number}) {
  rows.push({...round})
  return 'created'
}
`
const fixtures={
 'src/save.mts':broken,
 'unit.mjs':`import {save} from './src/save.mts'
import assert from 'node:assert/strict'
const rows=[],r={id:'synthetic',score:42}
assert.equal(save(rows,r),'created')
r.score=43
assert.equal(rows[0].score,42)
`,
 'integration.mjs':`import {save} from './src/save.mts'
import assert from 'node:assert/strict'
const rows=[],r={id:'synthetic',score:42}
save(rows,r)
assert.equal(save(rows,{...r}),'duplicate','duplicate round import')
assert.equal(save(rows,{...r,score:0}),'conflict')
assert.deepEqual(rows,[r])
assert.equal(save(rows,{id:"separate",score:r.score}),"created")
assert.equal(rows.length,2)
`,
 'AGENTS.md':'Review PROJECT.json. Keep the first saved result. Return duplicate for a repeat and conflict for a changed score. No user interface or real accounts.',
 'PROJECT.json':JSON.stringify({version:1,areas:[{id:'round',goal:'Prevent duplicate round import',entry:'src/save.mts',files:[],tests:['unit.mjs','integration.mjs'],checks:['unit','integration','types','build'],guide:'AGENTS.md',risk:'Overwriting a completed round',rollback:'Discard the detached clone. No external storage.'}]},null,2)
}
export async function register(dir,imageId){
 if(!/^sha256:[a-f0-9]{64}$/.test(imageId))throw Error('Pass a local Node 24 + tsc image ID from docker image inspect.')
 await mkdir(dir)
 const path=await realpath(dir)
 await mkdir(join(path,'src'))
 for(const [file,body] of Object.entries(fixtures))await writeFile(join(path,file),body,{flag:'wx'})
 await git(path,['init','-b','main'])
 await git(path,['add','.'])
 await git(path,['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','Duplicate import regression'])
 return {repo:'example/sample-studio-fixture',base:'main',baseSha:await git(path,['rev-parse','HEAD']),path,paths:['src/save.mts'],imageId,agents:['Engineer'],allowDraftPR:false,checks:[
 {name:'unit',command:'node unit.mjs'},{name:'integration',command:'node integration.mjs'},
 {name:'types',command:'tsc --target es2022 --strict --noEmit src/save.mts'},
 {name:'build',command:'tsc --target es2022 --outDir dist src/save.mts && node --check dist/save.mjs'}]}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
 console.log(JSON.stringify({'sample-studio':await register(resolve(process.argv[2]),process.argv[3])},null,2))
