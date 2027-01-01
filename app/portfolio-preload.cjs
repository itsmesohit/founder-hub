const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('computer',{inspect:(business,run)=>ipcRenderer.invoke('inspect-queued',business,run),open:(business='',tab=1)=>ipcRenderer.send('local-controls',business,tab)})
ipcRenderer.on('refresh-local',()=>window.dispatchEvent(new Event('fh-results')))
