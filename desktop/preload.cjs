'use strict';
const {contextBridge,ipcRenderer}=require('electron');
function call(op,...args){const r=ipcRenderer.sendSync('pdc-storage',op,...args);if(!r?.ok)throw Error(r?.error||'Falha no banco local');return r.value}
contextBridge.exposeInMainWorld('PDCStorage',{getItem:key=>call('get',String(key)),setItem:(key,value)=>call('set',String(key),String(value)),removeItem:key=>call('remove',String(key))});
contextBridge.exposeInMainWorld('PDCDesktop',{compact:()=>call('compact'),networkEnabled:()=>ipcRenderer.invoke('pdc-network-status'),print:(html,w,h)=>ipcRenderer.invoke('pdc-print',html,w,h)});
