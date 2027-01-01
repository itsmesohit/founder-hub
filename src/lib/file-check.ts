import {Buffer} from 'node:buffer'
import {createHash} from 'node:crypto'
import {requireIt} from './work'
export function checkBytes(bytes:Uint8Array,mime:string){
 const b=Buffer.from(bytes)
 const ascii=(start:number,n:number)=>b.subarray(start,start+n).toString('latin1')
 const head=(hex:string)=>b.subarray(0,hex.length/2).toString('hex')===hex
 let valid=false
 if(mime==='text/plain'){
  try{valid=b.length<=300000&&!b.includes(0)&&!!new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{}
 }else if(mime==='application/pdf')valid=/^%PDF-\d\.\d/.test(ascii(0,8))&&b.subarray(-1024).includes('%%EOF')
 else if(mime==='image/png')valid=head('89504e470d0a1a0a')&&ascii(12,4)==='IHDR'&&b.subarray(-12).includes('IEND')
 else if(mime==='image/jpeg')valid=head('ffd8ff')&&b.length>10&&b.subarray(-2).toString('hex')==='ffd9'
 else if(mime==='image/webp')valid=ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'&&b.readUInt32LE(4)+8===b.length
 else if(mime==='image/gif')valid=/^GIF8[79]a/.test(ascii(0,6))&&b.length>13&&b.at(-1)===59
 else if(mime.startsWith('application/vnd.openxmlformats')){
  const kind=mime.includes('wordprocessing')?'word/document.xml':mime.includes('spreadsheet')?'xl/workbook.xml':'ppt/presentation.xml'
  valid=head('504b0304')&&b.includes('[Content_Types].xml')&&b.includes(kind)&&!b.includes('vbaProject.bin')
 }
 requireIt(valid,'File content does not match the permitted type or size. Check the original file.',415)
 return createHash('sha256').update(b).digest('hex')
}
