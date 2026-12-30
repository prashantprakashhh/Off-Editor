const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spriteGraphDesktop', {
  showInFolder: (filename) => ipcRenderer.invoke('show-in-folder', filename),
});
