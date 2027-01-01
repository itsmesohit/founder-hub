const marker=/^(?:\*\*|[\x60#>\s_-])*NEEDS_(INPUT|APPROVAL)\b[\s:：\-–—*\x60]*/i
const useful=s=>/[\p{L}\p{N}]/u.test(s)&&!/^sources?\s*(\[|$)/i.test(s)
export function researchAnswer(raw,bundle){
 const normalized=String(raw??'').trim(),match=normalized.match(marker)
 const text=normalized.replace(marker,'').trim()
 const kind=match?.[1].toUpperCase()||'INPUT'
 const gate='NEEDS_'+kind+': '
 const fallback='Model summary incomplete. '+bundle.pages+' page(s) read, '+bundle.snippets+' snippet(s) only. '+(kind==='APPROVAL'?'Review the listed sources and decide whether to authorize a new, bounded search.':'Which public sites should be read next? Add permitted origins or narrow the question.')
 const prefix=!useful(text)||(!match&&/^NEEDS_/i.test(text))?gate+fallback:(match?gate:'')+text
 return prefix+'\n\nSources\n'+bundle.sources
}
export function normalizeReport(report){
 const raw=String(report||'').trim()
 const m=raw.match(marker)
 if(m){
  const content=raw.replace(marker,'').trim()
  const k=m[1].toUpperCase()
  return 'NEEDS_'+k+': '+(useful(content)?content:(k==='INPUT'?'Please clarify the missing input before retrying.':'Review the requested action before authorizing any retry.')+'\n'+content)
 }
 if(!useful(raw)||/^NEEDS_/i.test(raw))return 'NEEDS_INPUT: The response was empty or malformed. Check the model output and retry only after reviewing the task.'
 return raw
}
