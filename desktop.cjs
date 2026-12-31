const path = require('node:path')
const fs = require('node:fs')
const {app, BrowserWindow, session, ipcMain, shell} = require('electron')
const {productName} = require('./package.json')
app.setName(productName)
let entry
let theme = 'light'
function setupTheme() {
  const file = path.join(app.getPath('userData'), 'theme.txt')
  try {
    if (fs.readFileSync(file, 'utf8') === 'dark') theme = 'dark'
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('Tema okunamadı:', err.message)
  }
  ipcMain.on('campus:set-theme', (event, next) => {
    if (!event.senderFrame?.url.startsWith(entry) || !['dark', 'light'].includes(next)) return
    theme = next
    try {
      fs.writeFileSync(file, theme)
    } catch (err) {
      console.warn('Tema kaydedilemedi:', err.message)
    }
    for (const panel of BrowserWindow.getAllWindows()) {
      panel.setBackgroundColor(theme === 'dark' ? '#090b0e' : '#f2f6f7')
      panel.webContents.send('campus:theme', theme)
    }
  })
}

function createPanel(hash = '') {
  const panel = new BrowserWindow({
    title: productName,
    width: 1320,
    height: 940,
    autoHideMenuBar: true,
    backgroundColor: theme === 'dark' ? '#090b0e' : '#f2f6f7',
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: path.join(__dirname, 'theme-preload.cjs'),
      additionalArguments: ['--campus-theme=' + theme]
    }
  })
  panel.webContents.on('will-navigate', event => event.preventDefault())
  panel.webContents.setWindowOpenHandler(({url}) => {
    if (url === entry || url.startsWith(entry + '#')) {
      createPanel(new URL(url).hash)
    } else if (url === 'https://www.openstreetmap.org/copyright') {
      shell.openExternal(url)
    }
    return {action: 'deny'}
  })
  panel.loadURL(entry + hash)
  panel.webContents.on('console-message', event => { if (event.level === 'error') console.error(event.message) })
}

app.whenReady().then(async () => {
  const configPath = path.join(app.getPath('userData'), 'campus-auth.json')
  entry = (await require('./api.cjs').start({ configPath })).url
  setupTheme()
  session.defaultSession.setPermissionRequestHandler((contents, permission, reply) => reply(false))
  createPanel()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createPanel()
  })
})
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
