import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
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
// Supply both pins independently of the release directory. Never execute the payload.
export function verifyPublisher(dir,manifestPin,publisherPin){
 for(const pin of [manifestPin,publisherPin])assert.match(pin,/^[a-f0-9]{64}$/,'Expected lowercase SHA-256 pin')
 const check=()=>{
  assert.equal(createHash('sha256').update(readFileSync(join(dir,'manifest.json'))).digest('hex'),manifestPin,'Wrong manifest')
  verify(dir)
 }
 check()
 assert.equal(process.platform,'win32','Publisher verification requires Windows')
 const result=execFileSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
  ['-NoProfile','-NonInteractive','-Command',[
   "$ErrorActionPreference='Stop'",
   "Import-Module ($PSHOME+'\\Modules\\Microsoft.PowerShell.Security\\Microsoft.PowerShell.Security.psd1')",
   '$s=Microsoft.PowerShell.Security\\Get-AuthenticodeSignature -LiteralPath $env:FH_INSPECT_INSTALLER',
   "if($s.Status -ne 'Valid' -or !$s.SignerCertificate -or !$s.TimeStamperCertificate){Write-Output 'untrusted';exit}",
   '$hash=[System.Security.Cryptography.SHA256]::Create().ComputeHash($s.SignerCertificate.RawData)',
   "[BitConverter]::ToString($hash).Replace('-','').ToLowerInvariant()"
  ].join(';')],{encoding:'utf8',timeout:30000,env:{...process.env,FH_INSPECT_INSTALLER:resolve(dir,name)}}).trim()
 assert.equal(result,publisherPin,'Publisher, signature or timestamp is not trusted')
 check()
 return {manifestPin,publisherPin}
}
if(import.meta.main){
 const [dir='release',...pins]=process.argv.slice(2)
 if(pins.length){
  assert.equal(pins.length,2,'Provide manifest and publisher pins')
  console.log(JSON.stringify(verifyPublisher(dir,...pins)))
 }else verify(dir)
}
