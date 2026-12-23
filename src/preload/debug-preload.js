const { contextBridge, ipcRenderer, clipboard } = require('electron');

// Deliberately narrow API for the standalone diagnostics window.
contextBridge.exposeInMainWorld('debugApi', Object.freeze({
  getLogs: () => ipcRenderer.invoke('debug:get-logs'),
  clearLogs: () => ipcRenderer.invoke('debug:clear-logs'),
  copyText: text => clipboard.writeText(String(text ?? '')),
  onNewLog: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, entry) => callback(entry);
    ipcRenderer.on('debug:new-log', listener);
    return () => ipcRenderer.removeListener('debug:new-log', listener);
  }
}));
