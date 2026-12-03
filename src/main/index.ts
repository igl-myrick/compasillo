import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'url'
import { APP_ID, APP_NAME } from '@shared/constants'
import { IPC_CHANNELS, type AppInfo, type AppPlatform } from '@shared/ipc'

const rendererIndexFile = join(__dirname, '../renderer/index.html')
const devServerUrl = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined

function appPlatform(): AppPlatform {
  const platform = process.platform
  if (platform === 'win32' || platform === 'darwin' || platform === 'linux') return platform
  throw new Error(`Unsupported platform: ${platform}`)
}

function isOwnAppUrl(url: string): boolean {
  if (devServerUrl) return new URL(url).origin === new URL(devServerUrl).origin
  const target = new URL(url)
  return (
    target.protocol === 'file:' && target.pathname === pathToFileURL(rendererIndexFile).pathname
  )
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
    if (!isOwnAppUrl(url)) event.preventDefault()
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
