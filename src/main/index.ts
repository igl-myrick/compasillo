import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  powerSaveBlocker,
  session,
  type FileFilter,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type MessageBoxOptions,
} from 'electron'
import { existsSync, realpathSync } from 'fs'
import { totalmem } from 'os'
import { basename, dirname, join } from 'path'
import {
  APP_ID,
  APP_NAME,
  MIDI_EXTENSIONS,
  PROJECT_EXTENSION,
  SOUNDFONT_CHUNK_BYTES,
  SOUNDFONT_EXTENSIONS,
} from '@shared/constants'
import {
  IPC_CHANNELS,
  type AppInfo,
  type AppPlatform,
  type DocumentInfo,
  type ExportResult,
  type ImportDialogResult,
  type MenuState,
  type IpcChannels,
  type OpenResult,
  type SaveResult,
  type UnsavedChoice,
} from '@shared/ipc'
import {
  confirmUnsavedSchema,
  documentInfoSchema,
  exportMidiSchema,
  fullScreenSchema,
  keyLabelsSchema,
  menuStateSchema,
  noPayloadSchema,
  readFileSchema,
  readSoundfontChunkSchema,
  readSoundfontSchema,
  readThumbnailSchema,
  removeRecentSchema,
  saveFileSchema,
  settingsPatchSchema,
  showErrorSchema,
  showcaseStateSchema,
  textFocusSchema,
  thumbnailSaveSchema,
} from '@shared/ipc-schemas'
import {
  createPathRegistry,
  defaultFileName,
  readProjectFile,
  withExtension,
  writeFileAtomic,
} from './files'
import type { CommandId } from '@shared/shortcuts'
import { TEXT_COMMANDS, WINDOWLESS_COMMANDS, buildMenuTemplate } from './menu'
import { projectPathsFromArgv } from './launch-paths'
import { createLeaving } from './leaving'
import { readMidiFile } from './midi-files'
import { createSettingsStore, type SettingsStore } from './settings'
import {
  createCrashWatch,
  createTransfers,
  openChosenSoundfont,
  openSoundfont,
  soundfontPath,
} from './soundfont'
import { isOwnAppUrl } from './navigation'
import { createThumbnailStore, type ThumbnailStore } from './thumbnails'
import { createWindowMode } from './window-mode'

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
const menuInputs: {
  state: MenuState
  labels: Record<string, string>
  textFocus: boolean
  recent: readonly { path: string; title: string }[]
} = {
  state: { enabled: [], checked: [] },
  labels: {},
  textFocus: false,
  recent: [],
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
  if (!window || !launchPathsTaken) {
    if (!WINDOWLESS_COMMANDS.includes(id)) return
    waitingCommand = id
    if (!window) createWindow()
    return
  }
  const textAction = TEXT_ACTIONS[id]
  if (textAction && TEXT_COMMANDS.has(id) && menuInputs.textFocus) {
    window.webContents[textAction]()
    return
  }
  window.webContents.send(IPC_CHANNELS.menuCommand, id)
}

// Every path the renderer may name. It only ever sends back a path main handed it.
const paths = createPathRegistry()

// The open arrangement, as the renderer last reported it.
let documentInfo: DocumentInfo = null

const PROJECT_FILTERS: FileFilter[] = [
  { name: `${APP_NAME} projects`, extensions: [PROJECT_EXTENSION] },
  // Files are identified by content, so any file may be opened.
  { name: 'All files', extensions: ['*'] },
]

const MIDI_FILTER: FileFilter = { name: 'MIDI files', extensions: [...MIDI_EXTENSIONS] }

const MIDI_FILTERS: FileFilter[] = [MIDI_FILTER, { name: 'All files', extensions: ['*'] }]

const SOUNDFONT_FILTERS: FileFilter[] = [
  { name: 'Soundfonts', extensions: [...SOUNDFONT_EXTENSIONS] },
  { name: 'All files', extensions: ['*'] },
]

const crashWatch = createCrashWatch(() => performance.now())
const transfers = createTransfers(SOUNDFONT_CHUNK_BYTES)
/** The user's soundfont the page was last given. */
let watchedTransfer: { id: number; path: string } | null = null
const watchTransfer = (id: number, path: string): void => {
  watchedTransfer = { id, path }
  crashWatch.given(path)
}

const leaving = createLeaving({
  closeWindow: () => {
    // The app has one window.
    for (const window of BrowserWindow.getAllWindows()) window.close()
  },
  quit: () => {
    app.quit()
  },
})

const windowMode = createWindowMode({
  platform: appPlatform(),
  // Hiding the bar keeps its shortcuts working; removing the menu would not.
  setMenuBarVisible: (on) => {
    // The app has one window.
    for (const window of BrowserWindow.getAllWindows()) window.setMenuBarVisibility(on)
  },
  startBlocker: () => powerSaveBlocker.start('prevent-display-sleep'),
  stopBlocker: (id) => {
    powerSaveBlocker.stop(id)
  },
})

function windowTitle(info: DocumentInfo): string {
  return info ? `${info.title} — ${APP_NAME}` : APP_NAME
}

type TitledWindow = Pick<BrowserWindow, 'setTitle' | 'setDocumentEdited' | 'setRepresentedFilename'>

function showDocumentState(window: TitledWindow): void {
  window.setTitle(windowTitle(documentInfo))
  if (process.platform === 'darwin') {
    window.setDocumentEdited(documentInfo?.dirty ?? false)
    window.setRepresentedFilename(documentInfo?.path ?? '')
  }
}

function rebuildMenu(): void {
  const template = buildMenuTemplate({
    platform: appPlatform(),
    appName: APP_NAME,
    state: menuInputs.state,
    labels: menuInputs.labels,
    dispatch: dispatchMenuCommand,
    recent: menuInputs.recent,
    openRecent: openPathInWindow,
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow(): void {
  // A new page hasn't taken its launch paths yet; anything opened from outside waits.
  launchPathsTaken = false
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

  // Main owns the window title (the document's title); the page's <title> never replaces it.
  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault()
  })
  showDocumentState(mainWindow)

  leaving.windowOpened({
    // A crashed page can't ask or save any more, so holding the close would only trap the user.
    isDirty: () => !mainWindow.webContents.isCrashed() && (documentInfo?.dirty ?? false),
    ask: () => {
      mainWindow.webContents.send(IPC_CHANNELS.appCloseRequested)
    },
  })
  mainWindow.on('close', (event) => {
    leaving.closing(event)
  })
  const reportFullScreen = (on: boolean): void => {
    windowMode.fullScreenChanged(on)
    mainWindow.webContents.send(IPC_CHANNELS.windowFullScreenChanged, on)
  }
  mainWindow.on('enter-full-screen', () => {
    reportFullScreen(true)
  })
  mainWindow.on('leave-full-screen', () => {
    // On Windows the event comes just before the window changes, which undoes anything
    // done to the menu bar here.
    setImmediate(() => {
      if (!mainWindow.isDestroyed()) reportFullScreen(false)
    })
  })
  mainWindow.webContents.on('render-process-gone', (_event, { reason }) => {
    windowMode.reset()
    void transfers.closeAll()
    if (reason === 'clean-exit') return
    // Else it would crash again at the next start, before the user could choose another.
    void settings().then(async (store) => {
      if (crashWatch.blames(store.get().soundfontPath)) await store.setSoundfont(null)
    })
  })
  mainWindow.on('closed', () => {
    windowMode.reset()
    windowMode.fullScreenChanged(false)
    documentInfo = null
    // On macOS the menu bar outlives the window, and the page can't report for it now.
    if (process.platform === 'darwin') {
      menuInputs.state = { enabled: [...WINDOWLESS_COMMANDS], checked: [] }
      menuInputs.textFocus = false
      rebuildMenu()
    }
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
function fromOwnPage(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url
  return url !== undefined && isOwnAppUrl(url, appLocation)
}

type Parser<T> = { safeParse(v: unknown): { success: true; data: T } | { success: false } }

/** Parses an invoke payload from the app's own page, or throws so the call rejects. */
function checked<T>(event: IpcMainInvokeEvent, schema: Parser<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload)
  if (!fromOwnPage(event) || !parsed.success) throw new Error('Rejected IPC request')
  return parsed.data
}

// The dialog functions are looked up on `dialog` at call time, never destructured,
// so the end-to-end tests can replace them.
async function showMessageBox(
  event: IpcMainInvokeEvent,
  options: MessageBoxOptions,
): Promise<number> {
  const window = BrowserWindow.fromWebContents(event.sender)
  const result = await (window
    ? dialog.showMessageBox(window, options)
    : dialog.showMessageBox(options))
  return result.response
}

/** The one file chosen, or null when canceled. */
async function chooseFile(
  event: IpcMainInvokeEvent,
  filters: FileFilter[],
): Promise<string | null> {
  const window = BrowserWindow.fromWebContents(event.sender)
  const options = { properties: ['openFile' as const], filters }
  const result = await (window
    ? dialog.showOpenDialog(window, options)
    : dialog.showOpenDialog(options))
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

async function openFromDialog(event: IpcMainInvokeEvent): Promise<OpenResult> {
  const path = await chooseFile(event, PROJECT_FILTERS)
  if (!path) return { ok: false, reason: 'canceled' }
  paths.allow(path)
  return readProjectFile(path)
}

async function importFromDialog(event: IpcMainInvokeEvent): Promise<ImportDialogResult> {
  const path = await chooseFile(event, MIDI_FILTERS)
  return path ? readMidiFile(path) : { ok: false, reason: 'canceled' }
}

/** Where to save, starting in the arrangement's folder; null when canceled. */
async function chooseTarget(
  event: IpcMainInvokeEvent,
  extensions: readonly [string, ...string[]],
  filters: FileFilter[],
): Promise<string | null> {
  const folder = documentInfo?.path ? dirname(documentInfo.path) : app.getPath('documents')
  const options = {
    defaultPath: join(folder, defaultFileName(documentInfo?.title ?? '', extensions[0])),
    filters,
    // Linux replaces an existing file unasked without this; the others always ask.
    properties: ['showOverwriteConfirmation' as const],
  }
  const window = BrowserWindow.fromWebContents(event.sender)
  const result = await (window
    ? dialog.showSaveDialog(window, options)
    : dialog.showSaveDialog(options))
  if (result.canceled || !result.filePath) return null
  // The dialogs on Windows and macOS add a missing extension themselves.
  if (process.platform !== 'linux') return result.filePath
  const target = withExtension(result.filePath, extensions)
  // The dialog only asked about the name as typed.
  if (target !== result.filePath && existsSync(target)) {
    const response = await showMessageBox(event, {
      type: 'warning',
      message: `“${basename(target)}” already exists. Do you want to replace it?`,
      buttons: ['Replace', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    })
    if (response !== 0) return null
  }
  return target
}

async function exportMidi(event: IpcMainInvokeEvent, bytes: Uint8Array): Promise<ExportResult> {
  const target = await chooseTarget(event, MIDI_EXTENSIONS, [MIDI_FILTER])
  if (!target) return { ok: false, reason: 'canceled' }
  try {
    await writeFileAtomic(target, bytes)
    return { ok: true }
  } catch (e) {
    return { ok: false, reason: 'io', message: e instanceof Error ? e.message : String(e) }
  }
}

async function saveDocument(
  event: IpcMainInvokeEvent,
  text: string,
  saveAs: boolean,
): Promise<SaveResult> {
  let target = !saveAs && documentInfo?.path ? documentInfo.path : null
  if (!target) {
    target = await chooseTarget(event, [PROJECT_EXTENSION], PROJECT_FILTERS)
    if (!target) return { ok: false, reason: 'canceled' }
    paths.allow(target)
  }
  try {
    await writeFileAtomic(target, text)
    return { ok: true, path: target }
  } catch (e) {
    return { ok: false, reason: 'io', message: e instanceof Error ? e.message : String(e) }
  }
}

const UNSAVED_CHOICES: readonly UnsavedChoice[] = ['save', 'discard', 'cancel']

function registerFileHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.fileOpenDialog, (event, payload: unknown) => {
    checked(event, noPayloadSchema, payload)
    return openFromDialog(event)
  })
  ipcMain.handle(IPC_CHANNELS.midiImportDialog, (event, payload: unknown) => {
    checked(event, noPayloadSchema, payload)
    return importFromDialog(event)
  })
  ipcMain.handle(IPC_CHANNELS.midiExport, (event, payload: unknown) => {
    const { bytes } = checked(event, exportMidiSchema, payload)
    return exportMidi(event, bytes)
  })
  ipcMain.handle(IPC_CHANNELS.fileRead, async (event, payload: unknown): Promise<OpenResult> => {
    const { path } = checked(event, readFileSchema, payload)
    if (!paths.has(path)) return { ok: false, reason: 'not-allowed' }
    const result = await readProjectFile(path)
    // It may have been deleted since the list was sent; sending it again checks each file.
    if (!result.ok) recentChanged(await settings())
    return result
  })
  ipcMain.handle(IPC_CHANNELS.settingsGet, async (event, payload: unknown) => {
    checked(event, noPayloadSchema, payload)
    return (await settings()).view()
  })
  ipcMain.handle(IPC_CHANNELS.settingsUpdate, async (event, payload: unknown) => {
    const patch = checked(event, settingsPatchSchema, payload)
    const store = await settings()
    await store.update(patch)
    return store.view()
  })
  ipcMain.handle(IPC_CHANNELS.settingsRemoveRecent, async (event, payload: unknown) => {
    const { path } = checked(event, removeRecentSchema, payload)
    const store = await settings()
    await store.removeRecent(path)
    recentChanged(store)
    forgetOldThumbnails(store)
    return store.view()
  })
  ipcMain.handle(IPC_CHANNELS.fileTakeLaunchPaths, (event, payload: unknown) => {
    checked(event, noPayloadSchema, payload)
    const taken = launchPaths
    launchPaths = []
    launchPathsTaken = true
    if (waitingCommand) event.sender.send(IPC_CHANNELS.menuCommand, waitingCommand)
    waitingCommand = null
    return taken
  })
  ipcMain.handle(IPC_CHANNELS.fileSave, async (event, payload: unknown) => {
    const { text, saveAs } = checked(event, saveFileSchema, payload)
    // The title in the saved text: it may be edited again while the file is written.
    const title = documentInfo?.title
    const result = await saveDocument(event, text, saveAs)
    leaving.saveFinished(result.ok)
    if (result.ok && title !== undefined) void rememberRecent(result.path, title)
    return result
  })
  ipcMain.handle(
    IPC_CHANNELS.documentConfirmUnsaved,
    async (event, payload: unknown): Promise<UnsavedChoice> => {
      const { title } = checked(event, confirmUnsavedSchema, payload)
      const response = await showMessageBox(event, {
        type: 'warning',
        message: `Save changes to “${title}”?`,
        buttons: ['Save', "Don't Save", 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
      })
      const choice = UNSAVED_CHOICES[response] ?? 'cancel'
      leaving.answered(choice)
      return choice
    },
  )
  ipcMain.handle(IPC_CHANNELS.appShowError, async (event, payload: unknown): Promise<void> => {
    const { message, detail } = checked(event, showErrorSchema, payload)
    await showMessageBox(event, { type: 'error', message, ...(detail ? { detail } : {}) })
  })
  ipcMain.on(IPC_CHANNELS.documentSetState, (event, payload: unknown) => {
    const parsed = documentInfoSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    const info = parsed.data
    if (info?.path && !paths.has(info.path)) return
    const opened = info?.path !== documentInfo?.path
    documentInfo = info
    // The app has one window.
    for (const window of BrowserWindow.getAllWindows()) showDocumentState(window)
    // Files that failed to open never get here: a path is reported once its arrangement is open.
    if (info?.path && opened) void rememberRecent(info.path, info.title)
  })
  ipcMain.on(IPC_CHANNELS.appCloseConfirmed, (event, payload: unknown) => {
    if (!fromOwnPage(event) || payload !== undefined) return
    leaving.confirmed()
  })
}

function registerThumbnailHandlers(): void {
  ipcMain.on(IPC_CHANNELS.thumbnailSave, (event, payload: unknown) => {
    const parsed = thumbnailSaveSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success || !paths.has(parsed.data.path)) return
    thumbnails()
      .save(parsed.data.path, parsed.data.png)
      .catch(() => {
        // The start screen shows the placeholder instead.
      })
  })
  ipcMain.handle(IPC_CHANNELS.thumbnailRead, (event, payload: unknown) => {
    const { path } = checked(event, readThumbnailSchema, payload)
    return paths.has(path) ? thumbnails().read(path) : null
  })
}

function registerIpcHandlers(): void {
  registerFileHandlers()
  registerThumbnailHandlers()
  ipcMain.on(IPC_CHANNELS.menuSetState, (event, payload: unknown) => {
    const parsed = menuStateSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    menuInputs.state = parsed.data
    rebuildMenu()
  })
  ipcMain.on(IPC_CHANNELS.windowSetFullScreen, (event, payload: unknown) => {
    const parsed = fullScreenSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    BrowserWindow.fromWebContents(event.sender)?.setFullScreen(parsed.data)
  })
  ipcMain.on(IPC_CHANNELS.windowSetShowcase, (event, payload: unknown) => {
    const parsed = showcaseStateSchema.safeParse(payload)
    if (!fromOwnPage(event) || !parsed.success) return
    windowMode.showcaseChanged(parsed.data)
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
  ipcMain.handle(IPC_CHANNELS.audioReadSoundfont, async (event, payload: unknown) => {
    const { builtIn } = checked(event, readSoundfontSchema, payload)
    const own = (await settings()).get().soundfontPath
    const opened = await openChosenSoundfont(
      own,
      soundfontPath(app.isPackaged, process.resourcesPath, app.getAppPath(), soundfontDir),
      builtIn,
      totalmem(),
    )
    if (!opened.ok) return opened
    const { file, ...shown } = opened
    const transfer = transfers.start(file, opened.size)
    if (!opened.builtIn && own !== null) watchTransfer(transfer, own)
    return { ...shown, transfer }
  })
  /** The file last chosen, until the renderer says it loaded. */
  let chosenSoundfont: string | null = null
  ipcMain.handle(
    IPC_CHANNELS.soundfontChoose,
    async (event, payload: unknown): Promise<IpcChannels['soundfont:choose']['response']> => {
      checked(event, noPayloadSchema, payload)
      chosenSoundfont = null
      const path = await chooseFile(event, SOUNDFONT_FILTERS)
      if (!path) return { ok: false, reason: 'canceled' }
      const opened = await openSoundfont(path, totalmem())
      if (!opened.ok) {
        return { ok: false, reason: opened.reason === 'missing' ? 'unreadable' : opened.reason }
      }
      chosenSoundfont = path
      const { file, size, name } = opened
      const transfer = transfers.start(file, size)
      watchTransfer(transfer, path)
      return { ok: true, transfer, size, name }
    },
  )
  ipcMain.handle(IPC_CHANNELS.soundfontReadChunk, (event, payload: unknown) => {
    const { transfer } = checked(event, readSoundfontChunkSchema, payload)
    // A large file can take longer to read than the watch lasts.
    const path = watchedTransfer?.id === transfer ? watchedTransfer.path : null
    if (path !== null) crashWatch.given(path)
    return transfers.next(transfer)
  })
  ipcMain.handle(IPC_CHANNELS.soundfontKeep, async (event, payload: unknown) => {
    checked(event, noPayloadSchema, payload)
    const store = await settings()
    if (chosenSoundfont !== null) await store.setSoundfont(chosenSoundfont)
    chosenSoundfont = null
    return store.view()
  })
  ipcMain.handle(IPC_CHANNELS.soundfontUseBuiltIn, async (event, payload: unknown) => {
    checked(event, noPayloadSchema, payload)
    const store = await settings()
    await store.setSoundfont(null)
    return store.view()
  })

  ipcMain.handle(IPC_CHANNELS.appGetInfo, (): AppInfo => ({
    appName: APP_NAME,
    platform: appPlatform(),
    version: app.getVersion(),
  }))
}

if (process.platform === 'win32') app.setAppUserModelId(APP_ID)

// Tests give each run its own user-data folder, so settings and recent files never
// leak between tests or into the developer's own. Ignored in a packaged app.
if (!app.isPackaged && app.commandLine.hasSwitch('test-user-data')) {
  app.setPath('userData', app.commandLine.getSwitchValue('test-user-data'))
}

/** Puts a file that was just opened or saved at the top of the recent list. */
async function rememberRecent(path: string, title: string): Promise<void> {
  const store = await settings()
  try {
    await store.addRecent(path, title)
  } catch {
    // Not remembered this time; the file itself is fine.
    return
  }
  recentChanged(store)
  forgetOldThumbnails(store)
}

/** Only files in the recent list keep a picture. */
function forgetOldThumbnails(store: SettingsStore): void {
  thumbnails()
    .keepOnly(store.get().recent.map((entry) => entry.path))
    .catch(() => {
      // Old pictures stay on disk until the list changes again.
    })
}

/** Keeps the menu, the path registry and the start screen in step with the recent list. */
function recentChanged(store: SettingsStore): void {
  const recent = store.get().recent
  // The start screen and Open Recent may open these without a dialog.
  for (const entry of recent) paths.allow(entry.path)
  menuInputs.recent = recent.map(({ path, title }) => ({ path, title }))
  rebuildMenu()
  const view = store.view()
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC_CHANNELS.settingsChanged, view)
  }
}

// Files to open that arrived before the page could take them: at launch, or on macOS
// while no window was open. The page takes them once, after its first render.
let launchPaths: string[] = []
let launchPathsTaken = false
// A menu command chosen with no window open, for the new window's page once it's ready.
let waitingCommand: CommandId | null = null

/**
 * Opens a file from outside the page: Open Recent, a double-click, a second instance.
 * The renderer asks about unsaved changes first. With no page ready yet the path waits.
 */
function openPathInWindow(path: string): void {
  paths.allow(path)
  const window = BrowserWindow.getAllWindows()[0]
  if (window && launchPathsTaken) {
    if (window.isMinimized()) window.restore()
    window.focus()
    window.webContents.send(IPC_CHANNELS.fileOpenPath, path)
    return
  }
  launchPaths.push(path)
  // macOS keeps running with no window; open one for the file.
  if (!window && app.isReady()) createWindow()
}

// One app at a time per user-data folder: a second launch (double-clicking another
// file) hands its files to this one and quits.
const firstInstance = app.requestSingleInstanceLock()
if (!firstInstance) app.quit()

for (const path of projectPathsFromArgv(process.argv, app.isPackaged)) openPathInWindow(path)

app.on('second-instance', (_event, argv, workingDirectory) => {
  const files = projectPathsFromArgv(argv, app.isPackaged, workingDirectory)
  const window = BrowserWindow.getAllWindows()[0]
  if (files.length === 0 && window) {
    if (window.isMinimized()) window.restore()
    window.focus()
  }
  for (const path of files) openPathInWindow(path)
  if (files.length === 0 && !window && app.isReady()) createWindow()
})

// macOS hands files over with open-file, at launch (before ready) and while running.
app.on('open-file', (event, path) => {
  event.preventDefault()
  openPathInWindow(path)
})

// Read once, when first needed after startup. Main is the settings file's only writer.
let settingsStore: Promise<SettingsStore> | null = null
function settings(): Promise<SettingsStore> {
  settingsStore ??= createSettingsStore(join(app.getPath('userData'), 'settings.json'), {
    now: () => new Date(),
    exists: (path) => existsSync(path),
    realPath,
    home: app.getPath('home'),
  })
  return settingsStore
}

/** Links followed, and on Windows the name's real capitals. */
function realPath(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

let thumbnailStore: ThumbnailStore | null = null
function thumbnails(): ThumbnailStore {
  thumbnailStore ??= createThumbnailStore(join(app.getPath('userData'), 'thumbnails'))
  return thumbnailStore
}

void app.whenReady().then(() => {
  // A second instance has handed its files over and is quitting; it shows nothing.
  if (!firstInstance) return
  denyAllPermissions()
  registerIpcHandlers()
  rebuildMenu()
  createWindow()
  void settings().then(recentChanged)

  // macOS convention: clicking the dock icon with no windows open makes a new one.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  leaving.quitting()
})

// macOS convention: closing the last window doesn't quit the app.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
