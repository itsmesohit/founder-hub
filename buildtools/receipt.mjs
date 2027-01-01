import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const name='Founder-Hub-Local-Setup.exe'
function render(dir,manifest){
 const digest=createHash('sha256').update(readFileSync(join(dir,name))).digest('hex')
 assert.equal(manifest.files['release/'+name],digest,'Installer disagrees with manifest')
 const receipt={version:manifest.version,channel:manifest.channel,installer:name,sha256:digest}
 const line=receipt.sha256+'  '+receipt.installer+'\n'
 return {'installer-receipt.json':JSON.stringify(receipt,null,2)+'\n',
  'SHA256SUMS':line,'QA.md':'# '+receipt.version+' development installer\n\nPublisher and Windows pilot pending.\n\n'+line,
  'Verification.txt':'Check the installer bytes before use. Signing remains unverified.\n'+line}
}
export function verify(dir){
 const manifest=JSON.parse(readFileSync(join(dir,'manifest.json')))
 for(const [file,value] of Object.entries(render(dir,manifest)))
  assert.equal(readFileSync(join(dir,file),'utf8'),value,'Conflicting release report '+file)
}
export function generate(dir,manifest){
 const reports=Object.entries(render(dir,manifest))
 for(const [file,value] of reports){
  if(existsSync(join(dir,file)))assert.equal(readFileSync(join(dir,file),'utf8'),value,'Conflicting release report '+file)
 }
 for(const [file,value] of reports)if(!existsSync(join(dir,file)))writeFileSync(join(dir,file),value,{flag:'wx'})
 verify(dir)
}
if(import.meta.main)verify(process.argv[2]||'release')
