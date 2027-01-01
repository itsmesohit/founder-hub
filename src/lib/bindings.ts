import {database} from '../local'
import type {SQLInputValue} from 'node:sqlite'
// Match only the storage primitives used by this desktop build.
export const env={
 DB:{prepare(q:string){
  const stmt=database().prepare(q)
  let args:SQLInputValue[]=[]
  return {
   bind(...params:SQLInputValue[]){args=params;return this},
   async run(){return {meta:stmt.run(...args)}},
   async first<T>(){return stmt.get(...args) as T|undefined},
   async all<T>(){return {results:stmt.all(...args) as T[]}}
  }
 }},
 BUCKET:{
  async put(id:string,value:ArrayBuffer|Uint8Array|string){
   const content=typeof value==='string'?Buffer.from(value):new Uint8Array(value)
   database().prepare('INSERT OR REPLACE INTO blobs VALUES(?,?)').run(id,content)
  },
  async get(id:string){
   const row=database().prepare('SELECT content FROM blobs WHERE id=?').get(id)
   return row?{body:row.content as Uint8Array}:null
  },
  async delete(id:string){database().prepare('DELETE FROM blobs WHERE id=?').run(id)}
 }
}
