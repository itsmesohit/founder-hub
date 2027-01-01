import fs from 'node:fs'
import * as asar from '@electron/asar'
import {createHash} from 'node:crypto'
import * as RE from 'resedit'
import {flipFuses,FuseVersion,FuseV1Options as F,getCurrentFuseWire} from '@electron/fuses'
const folder='electron/win',file=folder+'/Founder Hub Local.exe',archive=folder+'/resources/app.asar'
if(fs.existsSync(archive))fs.unlinkSync(archive)
await asar.createPackage('app',archive)
const calc=()=>createHash('sha256').update(asar.getRawHeader(archive).headerString,'utf8').digest('hex')
const hash=calc()
const binary=RE.NtExecutable.from(fs.readFileSync(folder+'/electron.exe'),{ignoreCert:true})
const res=RE.NtExecutableResource.from(binary)
const group=RE.Resource.IconGroupEntry.fromEntries(res.entries)[0]
console.log(group.id,group.lang)
RE.Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,RE.Data.IconFile.from(fs.readFileSync('app/desktop.ico')).icons.map(x=>x.data))
const info=RE.Resource.VersionInfo.fromEntries(res.entries)[0]
const {version}=JSON.parse(fs.readFileSync('app/package.json','utf8'))
if(!/^\d+\.\d+\.\d+$/.test(version)||!fs.readFileSync('setup.nsi','utf8').includes('VIProductVersion "'+version+'.0"'))throw Error('App and installer versions must agree')
const parts=version.split('.').map(Number)
info.setFileVersion(...parts,0,1033)
info.setProductVersion(...parts,0,1033)
info.setStringValues({lang:1033,codepage:1200},{FileDescription:'Founder Hub Local',InternalName:'Founder Hub Local',ProductName:'Founder Hub Local',OriginalFilename:'Founder Hub Local.exe',CompanyName:'Founder Hub Local',LegalCopyright:'Founder Hub · Includes Electron and third-party software'})
info.outputToResourceEntries(res.entries)
const bytes=new TextEncoder().encode(JSON.stringify([{file:'resources\\app.asar',alg:'sha256',value:hash}]))
res.entries.push({type:'INTEGRITY',id:'ELECTRONASAR',lang:1033,codepage:0,bin:bytes.buffer})
res.outputResource(binary)
fs.writeFileSync(file,Buffer.from(binary.generate()))
await flipFuses(file,{version:FuseVersion.V1,[F.RunAsNode]:false,[F.EnableNodeOptionsEnvironmentVariable]:false,[F.EnableNodeCliInspectArguments]:false,[F.OnlyLoadAppFromAsar]:true,[F.EnableCookieEncryption]:true,[F.EnableEmbeddedAsarIntegrityValidation]:true})
console.log('Windows fuses',await getCurrentFuseWire(file))
const parsed=RE.NtExecutableResource.from(RE.NtExecutable.from(fs.readFileSync(file)))
const versionInfo=RE.Resource.VersionInfo.fromEntries(parsed.entries)[0].getStringValues({lang:1033,codepage:1200})
if(versionInfo.ProductVersion!==version+'.0'||versionInfo.FileVersion!==version+'.0')throw Error('Windows application version mismatch '+JSON.stringify(versionInfo))
console.log('Windows application version',versionInfo.ProductVersion)
const rec=parsed.entries.find(x=>x.type==='INTEGRITY'&&x.id==='ELECTRONASAR')
if(JSON.parse(Buffer.from(rec.bin).toString('utf8'))[0].value!==calc())throw new Error('Integrity resource mismatch')
console.log('Package validated',hash)
