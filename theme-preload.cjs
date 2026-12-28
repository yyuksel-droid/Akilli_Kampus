const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('campusTheme', {
  initial: process.argv.includes('--campus-theme=dark') ? 'dark' : 'light',
  save: theme => ipcRenderer.send('campus:set-theme', theme),
  subscribe(callback) {
    const listener = (_, theme) => callback(theme)
    ipcRenderer.on('campus:theme', listener)
    return () => ipcRenderer.removeListener('campus:theme', listener)
  }
})
