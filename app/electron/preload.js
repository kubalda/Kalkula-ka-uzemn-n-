'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('uzemneniApp', {
  savePdf: (name) => ipcRenderer.invoke('save-pdf', name),
  ready: (version) => ipcRenderer.send('app-ready', version),
  applyUpdate: () => ipcRenderer.send('apply-update'),
  onUpdate: (cb) => ipcRenderer.on('update-info', (_e, info) => cb(info))
});
