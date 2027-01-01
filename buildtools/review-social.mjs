// Prints a proposed contract, never sends, imports or approves it.
import {readFileSync} from 'node:fs'
import {hash} from '../worker/effects.mjs'
import {channels} from '../worker/social.mjs'
const {name,input}=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(!Object.hasOwn(channels,input.channel)||name!=='social'+input.channel)throw Error('Choose a local draft export.')
const d={...input,operation:'publish'}
console.log(JSON.stringify({params:{name,input:d},policy:{[name]:{kind:'social',enabled:false,business:'',channel:d.channel,account:d.account,agents:[],scope:channels[d.channel].scope,operation:'publish',key:'FH_KEY_SOCIAL_'+d.channel.toUpperCase(),owned:false,approvedHash:hash(d),mediaId:d.mediaId,captionHash:hash(d.caption),price:d.price,units:0,version:'',expires:''}}},null,2))
