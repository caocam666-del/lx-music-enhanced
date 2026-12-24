const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lxTrayMenu', {
  onState(callback) {
    ipcRenderer.on('tray-menu:state', (_, state) => callback(state))
  },
  sendAction(action, data) {
    ipcRenderer.send('tray-menu:action', action, data)
  },
  ready() {
    ipcRenderer.send('tray-menu:ready')
  },
  setHeight(height) {
    ipcRenderer.send('tray-menu:height', height)
  },
})
