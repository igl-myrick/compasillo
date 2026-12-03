import { app, BrowserWindow, ipcMain, session } from 'electron'
import { join } from 'path'
import { APP_ID, APP_NAME } from '@shared/constants'
import { IPC_CHANNELS, type AppInfo, type AppPlatform } from '@shared/ipc'
import { isOwnAppUrl } from './navigation'

const rendererIndexFile = join(__dirname, '../renderer/index.html')
const devServerUrl = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined

function appPlatform(): AppPlatform {
  const platform = process.platform
  if (platform === 'win32' || platform === 'darwin' || platform === 'linux') return platform
  throw new Error(`Unsupported platform: ${platform}`)
}

const appLocation = { indexFile: rendererIndexFile, devServerUrl }

// Deny every permission request (camera, notifications, MIDI, ...) until a slice
// needs one; MIDI keyboard input will allow 'midi' explicitly.
function denyAllPermissions(): void {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false)
  })
  session.defaultSession.setPermissionCheckHandler(() => false)
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: APP_NAME,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // The app never opens other windows or leaves its own page.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isOwnAppUrl(url, appLocation)) event.preventDefault()
  })

  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(rendererIndexFile)
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.appGetInfo, (): AppInfo => ({
    appName: APP_NAME,
    platform: appPlatform(),
    version: app.getVersion(),
  }))
}

if (process.platform === 'win32') app.setAppUserModelId(APP_ID)

void app.whenReady().then(() => {
  denyAllPermissions()
  registerIpcHandlers()
  createWindow()

  // macOS convention: clicking the dock icon with no windows open makes a new one.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// macOS convention: closing the last window doesn't quit the app.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
