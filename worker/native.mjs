import {createHash} from 'node:crypto'
import {realpath,lstat} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {basename,isAbsolute} from 'node:path'
import {freemem} from 'node:os'
export async function nativeCheck(r,verify,mem=freemem()){
 if(mem<2*1024**3)throw Error('Free at least 2 GB before an attended task.')
 if(!isAbsolute(r.cwd)||!isAbsolute(r.program)||[r.cwd,r.program].some(p=>/^[/\\]{2}|\.\.([/\\]|$)/.test(p))||
  basename(r.program)!=='FounderOperator.exe'||!['inventory','editor-check'].includes(r.args?.[0])||r.args.length!==1||r.network!=='none'||
  !/^[a-f0-9]{64}$/.test(r.sha256)||!r.signerReviewed)throw Error('Review the signed offline FounderOperator binary and exact action first.')
 await verify()
 const file=await lstat(r.program)
 if(file.nlink!==1||!file.isFile()||file.size>300000000||!(await lstat(r.cwd)).isDirectory()||await realpath(r.cwd)!==r.cwd||await realpath(r.program)!==r.program)throw Error('Use a dedicated direct folder and file.')
 const hash=createHash('sha256')
 for await(const b of createReadStream(r.program))hash.update(b)
 if(hash.digest('hex')!==r.sha256)throw Error('Native tool changed. Review the signature and checksum again.')
 await verify()
}
import {createDurable} from './effects.mjs'
import {join} from 'node:path'
export async function saveArtifact(folder,name,bytes,verify){
 if(!folder||!isAbsolute(folder)||await realpath(folder)!==folder||!/^[a-zA-Z][a-zA-Z0-9_-]{0,58}\.(txt|md)$/.test(name)||/^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(name)||bytes.length>65536||bytes.includes(0))throw Error('Blocked artifact')
 new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 await verify()
 const f=await createDurable(join(folder,name))
 try{await f.writeFile(bytes)}finally{await f.close()}
 return 'Exported '+name+' • '+bytes.length+' bytes • SHA-256 '+createHash('sha256').update(bytes).digest('hex')+'. Removing the container does not delete this file.'
}
