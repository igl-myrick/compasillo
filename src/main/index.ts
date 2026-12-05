import { app, BrowserWindow, ipcMain, Menu, session, type IpcMainEvent } from 'electron'
import { join } from 'path'
import { APP_ID, APP_NAME } from '@shared/constants'
import { IPC_CHANNELS, type AppInfo, type AppPlatform, type MenuState } from '@shared/ipc'
import { keyLabelsSchema, menuStateSchema, textFocusSchema } from '@shared/ipc-schemas'
import type { CommandId } from '@shared/shortcuts'
import { TEXT_COMMANDS, buildMenuTemplate } from './menu'
import { readSoundfont, soundfontPath } from './soundfont'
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

// What the renderer last reported. The app has one window, so one copy is enough.
const menuInputs: { state: MenuState; labels: Record<string, string>; textFocus: boolean } = {
  state: { enabled: [], checked: [] },
  labels: {},
  textFocus: false,
}

const TEXT_ACTIONS: Partial<
  Record<CommandId, 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll'>
> = {
  'edit.undo': 'undo',
  'edit.redo': 'redo',
  'edit.cut': 'cut',
  'edit.copy': 'copy',
  'edit.paste': 'paste',
  'edit.selectAll': 'selectAll',
}

// In a focused text field the standard edit commands act on the text; everything
// else goes to the renderer as a command ID.
function dispatchMenuCommand(id: CommandId): void {
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  if (!window) return
  const textAction = TEXT_ACTIONS[id]
  if (textAction && TEXT_COMMANDS.has(id) && menuInputs.textFocus) {
    window.webContents[textAction]()
    return
  }
  window.webContents.send(IPC_CHANNELS.menuCommand, id)
}

function rebuildMenu(): void {
  const template = buildMenuTemplate({
    platform: appPlatform(),
    appName: APP_NAME,
    state: menuInputs.state,
    labels: menuInputs.labels,
    dispatch: dispatchMenuCommand,
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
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
  // Pinch and Ctrl+wheel zoom the arrangement, never the page.
  void mainWindow.webContents.setVisualZoomLevelLimits(1, 1)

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

// Only the app's own page may talk to main.
function fromOwnPage(event: IpcMainEvent): boolean {
  const url = event.senderFrame?.url
  return url !== undefined && isOwnAppUrl(url, appLocation)
}

function registerIpcHandlers(): void {
  ipcMain.on(IPC_CHANNELS.menuSetState, (event, payload: unknown) => {
    const parsed = menuStateSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    menuInputs.state = parsed.data
    rebuildMenu()
  })
  ipcMain.on(IPC_CHANNELS.menuSetKeyLabels, (event, payload: unknown) => {
    const parsed = keyLabelsSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    menuInputs.labels = parsed.data
    rebuildMenu()
  })
  ipcMain.on(IPC_CHANNELS.menuSetTextFocus, (event, payload: unknown) => {
    const parsed = textFocusSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    menuInputs.textFocus = parsed.data
  })

  // A test switch for the missing-file path; soundfontPath ignores it when packaged.
  const soundfontDir = app.commandLine.hasSwitch('soundfont-dir')
    ? app.commandLine.getSwitchValue('soundfont-dir')
    : undefined
  ipcMain.handle(IPC_CHANNELS.audioReadSoundfont, () =>
    readSoundfont(
      soundfontPath(app.isPackaged, process.resourcesPath, app.getAppPath(), soundfontDir),
    ),
  )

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
  rebuildMenu()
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
