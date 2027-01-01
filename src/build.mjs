import {build} from 'esbuild'
const opts={bundle:true,target:'es2023',define:{'process.env.NODE_ENV':'"production"'},logLevel:'info',legalComments:'eof',minify:true}
await build({...opts,entryPoints:['studio.ts'],platform:'browser',format:'iife',outfile:'../app/studio.js',loader:{'.ttf':'dataurl'}})
await build({...opts,entryPoints:['monaco-editor/esm/vs/editor/editor.worker.js'],platform:'browser',format:'iife',outfile:'../app/studio-worker.js'})
for(const part of [
 {entryPoints:['local.ts'],platform:'node',format:'cjs',outfile:'../app/local.cjs'},
 {entryPoints:['index.tsx'],platform:'browser',format:'iife',outfile:'../app/portfolio.js'}
]){
 await build({...opts,...part})
}
