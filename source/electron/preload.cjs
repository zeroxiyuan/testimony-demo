const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('v2Record', {
  load: () => ipcRenderer.invoke('v2:load'),
  save: (record) => ipcRenderer.invoke('v2:save', record),
});

contextBridge.exposeInMainWorld('v2Win', {
  minimize: () => ipcRenderer.send('v2win:min'),
  toggleMax: () => ipcRenderer.send('v2win:max'),
  close: () => ipcRenderer.send('v2win:close'),
});
