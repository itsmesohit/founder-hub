const {ipcRenderer,contextBridge}=require('electron')
const channel=process.argv.find(x=>x.startsWith('--fh-studio='))?.slice(12)
if(process.isMainFrame&&/^studio-[a-f0-9-]{36}$/.test(channel))contextBridge.exposeInMainWorld('studio',p=>ipcRenderer.invoke(channel,p))
