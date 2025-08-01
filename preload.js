const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // System info
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
  
  // File operations
  listDirectory: (dirPath) => ipcRenderer.invoke('list-directory', dirPath),
  readFile: (filePath) => ipcRenderer.invoke('read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('write-file', filePath, content),
  createDirectory: (dirPath) => ipcRenderer.invoke('create-directory', dirPath),
  deleteFile: (filePath) => ipcRenderer.invoke('delete-file', filePath),
  
  // Dialog operations
  showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options),
  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  
  // Ollama operations
  startOllama: () => ipcRenderer.invoke('start-ollama'),
  checkOllama: () => ipcRenderer.invoke('check-ollama'),
  killOllama: () => ipcRenderer.invoke('kill-ollama')
});