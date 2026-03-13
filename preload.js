const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gzipApi", {
  open: (payload) => ipcRenderer.invoke("gzip:open", payload),
  openPath: (payload) => ipcRenderer.invoke("gzip:openPath", payload),
  save: (payload) => ipcRenderer.invoke("gzip:save", payload),
  recent: () => ipcRenderer.invoke("gzip:recent"),
  recentClear: () => ipcRenderer.invoke("gzip:recentClear"),
  download: (payload) => ipcRenderer.invoke("gzip:download", payload),
  recentRemove: (payload) => ipcRenderer.invoke("gzip:recentRemove", payload),
  openFolder: (payload) => ipcRenderer.invoke("gzip:openFolder", payload),
  copyPath: (payload) => ipcRenderer.invoke("gzip:copyPath", payload),
  renamePath: (payload) => ipcRenderer.invoke("gzip:renamePath", payload),
  pickSavePath: (payload) => ipcRenderer.invoke("file:pickSavePath", payload),
  readHex: (payload) => ipcRenderer.invoke("dmp:readHex", payload),
  readStrings: (payload) => ipcRenderer.invoke("dmp:readStrings", payload),
  analyzeDmp: (payload) => ipcRenderer.invoke("dmp:analyze", payload)
});
