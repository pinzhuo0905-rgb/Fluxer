const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('flux',{call:(n,a)=>ipcRenderer.invoke('action',n,a),on:fn=>ipcRenderer.on('state',(_,s)=>fn(s))})
