// Safe bridge between the app screens and the desktop (file access).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: json => ipcRenderer.invoke('data:save', json),
  saveSync: json => ipcRenderer.sendSync('data:saveSync', json),
  backupNow: label => ipcRenderer.invoke('data:backup', label),
  exportFile: (json, defaultName) => ipcRenderer.invoke('file:export', json, defaultName),
  importFile: () => ipcRenderer.invoke('file:import'),
  saveCsv: (defaultName, text) => ipcRenderer.invoke('file:csv', defaultName, text),
  info: () => ipcRenderer.invoke('app:info'),
  openBackups: () => ipcRenderer.invoke('app:openBackups'),
  saveBinary: (name, bytes, opts) => ipcRenderer.invoke('file:saveBinary', name, bytes, opts),
  openFile: () => ipcRenderer.invoke('file:open'),
  backupFolder: action => ipcRenderer.invoke('backup:folder', action)
});
