const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('v2Record', {
  load: () => ipcRenderer.invoke('v2:load'),
  save: (record) => ipcRenderer.invoke('v2:save', record),
  saveSync: (record) => ipcRenderer.sendSync('v2:save-sync', record),
});

contextBridge.exposeInMainWorld('v2Win', {
  minimize: () => ipcRenderer.send('v2win:min'),
  toggleMax: () => ipcRenderer.send('v2win:max'),
  close: () => ipcRenderer.send('v2win:close'),
});

contextBridge.exposeInMainWorld('v2OnBackground', (callback) => {
  ipcRenderer.on('v2:background', (_event, hidden) => callback(Boolean(hidden)));
});
