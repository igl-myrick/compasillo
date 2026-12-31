import type { SettingsPatch, SettingsView } from './settings-schema'
import type { CommandId } from './shortcuts'

/** The platforms the app ships on. Main narrows process.platform to this. */
export type AppPlatform = 'win32' | 'darwin' | 'linux'

export interface AppInfo {
  appName: string
  platform: AppPlatform
  version: string
}

/** Which menu commands are enabled and which checkbox or radio items are checked. */
export interface MenuState {
  enabled: CommandId[]
  checked: CommandId[]
}

export type OpenedFile = { path: string; text: string }

export type OpenResult =
  | { ok: true; file: OpenedFile }
  | { ok: false; reason: 'canceled' | 'not-allowed' }
  | { ok: false; reason: 'io'; message: string }

/** `name` is the file's name without its extension. The renderer never learns the path. */
export type ImportDialogResult =
  | { ok: true; name: string; bytes: Uint8Array }
  | { ok: false; reason: 'canceled' }
  | { ok: false; reason: 'io'; message: string }

export type ExportResult =
  { ok: true } | { ok: false; reason: 'canceled' } | { ok: false; reason: 'io'; message: string }

export type SaveResult =
  | { ok: true; path: string }
  | { ok: false; reason: 'canceled' }
  | { ok: false; reason: 'io'; message: string }

/** What the renderer tells main about the open arrangement. null: no arrangement is open. */
export type DocumentInfo = { path: string | null; title: string; dirty: boolean } | null

export type UnsavedChoice = 'save' | 'discard' | 'cancel'

export type SaveRequest = { text: string; saveAs: boolean }

/** Request/response channels (`invoke`/`handle`). */
export interface IpcChannels {
  'app:get-info': { request: undefined; response: AppInfo }
  /**
   * The soundfont in the settings, or the built-in one. The path is decided in main; the
   * renderer never sends one.
   */
  'audio:read-soundfont': {
    request: { builtIn: boolean }
    response:
      | {
          ok: true
          /** What to ask `soundfont:read-chunk` for. */
          transfer: number
          size: number
          name: string
          builtIn: boolean
          /** Why the user's own soundfont wasn't the one read. */
          fellBack: 'missing' | 'unreadable' | null
        }
      | { ok: false; reason: 'missing' | 'unreadable' }
  }
  /** Shows the dialog and opens the file. Main remembers it but saves nothing yet. */
  'soundfont:choose': {
    request: undefined
    response:
      | { ok: true; transfer: number; size: number; name: string }
      | { ok: false; reason: 'canceled' | 'unreadable' | 'too-large' | 'no-memory' }
  }
  /** The next piece, in order; null when there is no more or the file can't be read. */
  'soundfont:read-chunk': { request: { transfer: number }; response: Uint8Array | null }
  /** Saves the file just chosen, once the renderer has loaded it. */
  'soundfont:keep': { request: undefined; response: SettingsView }
  'soundfont:use-built-in': { request: undefined; response: SettingsView }
  /** Shows the Open dialog; the chosen file is read and returned. */
  'file:open-dialog': { request: undefined; response: OpenResult }
  /** Shows the Import dialog; the chosen MIDI file is read and returned. */
  'midi:import-dialog': { request: undefined; response: ImportDialogResult }
  /** Asks where, then writes. Never touches the arrangement's own file. */
  'midi:export': { request: { bytes: Uint8Array }; response: ExportResult }
  /** Only a path main handed out earlier; anything else is 'not-allowed'. */
  'file:read': { request: { path: string }; response: OpenResult }
  /** Writes to the document's path, or asks for one when there's none or saveAs is set. */
  'file:save': { request: SaveRequest; response: SaveResult }
  'document:confirm-unsaved': { request: { title: string }; response: UnsavedChoice }
  'app:show-error': { request: { message: string; detail?: string }; response: undefined }
  'settings:get': { request: undefined; response: SettingsView }
  /** Returns the settings after the change. */
  'settings:update': { request: SettingsPatch; response: SettingsView }
  /** Takes a file off the recent list, e.g. one that no longer exists. */
  'settings:remove-recent': { request: { path: string }; response: SettingsView }
  /** Files passed at launch or while no page was ready; returned once, then cleared. */
  'file:take-launch-paths': { request: undefined; response: string[] }
  /** A recent file's picture (PNG); null when there is none. */
  'thumbnail:read': { request: { path: string }; response: Uint8Array | null }
}

/**
 * One-way channels and their payloads. Every renderer → main payload is validated
 * in main with the schemas in `ipc-schemas.ts`.
 */
export interface IpcEvents {
  /** main → renderer */
  'menu:command': CommandId
  /** renderer → main */
  'menu:set-state': MenuState
  /** renderer → main: whether a text field has focus */
  'menu:set-text-focus': boolean
  /** renderer → main: the keyboard-layout labels of the position-based keys */
  'menu:set-key-labels': Record<string, string>
  /** renderer → main: the open arrangement's path, title and unsaved state */
  'document:set-state': DocumentInfo
  /** main → renderer: the window is closing (or the app quitting) with unsaved changes */
  'app:close-requested': undefined
  /** renderer → main: it's fine to close; the unsaved changes were saved or discarded */
  'app:close-confirmed': undefined
  /** main → renderer: open this file (Open Recent, a double-click); the path is in the registry */
  'file:open-path': string
  /** main → renderer: main changed the settings itself (the recent list after a save or an open) */
  'settings:changed': SettingsView
  /** renderer → main */
  'window:set-full-screen': boolean
  /** renderer → main: whether Showcase is open and playing, for the menu bar and display sleep */
  'window:set-showcase': { active: boolean; playing: boolean }
  /** main → renderer: by the button, the menu, a shortcut or the system */
  'window:full-screen-changed': boolean
  /** renderer → main: a picture (PNG) of the file just saved or opened */
  'thumbnail:save': { path: string; png: Uint8Array }
}

export const IPC_CHANNELS = {
  appGetInfo: 'app:get-info',
  audioReadSoundfont: 'audio:read-soundfont',
  soundfontChoose: 'soundfont:choose',
  soundfontReadChunk: 'soundfont:read-chunk',
  soundfontKeep: 'soundfont:keep',
  soundfontUseBuiltIn: 'soundfont:use-built-in',
  menuCommand: 'menu:command',
  menuSetState: 'menu:set-state',
  menuSetTextFocus: 'menu:set-text-focus',
  menuSetKeyLabels: 'menu:set-key-labels',
  fileOpenDialog: 'file:open-dialog',
  midiImportDialog: 'midi:import-dialog',
  midiExport: 'midi:export',
  fileRead: 'file:read',
  fileSave: 'file:save',
  documentConfirmUnsaved: 'document:confirm-unsaved',
  appShowError: 'app:show-error',
  documentSetState: 'document:set-state',
  appCloseRequested: 'app:close-requested',
  appCloseConfirmed: 'app:close-confirmed',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsRemoveRecent: 'settings:remove-recent',
  fileTakeLaunchPaths: 'file:take-launch-paths',
  fileOpenPath: 'file:open-path',
  settingsChanged: 'settings:changed',
  windowSetFullScreen: 'window:set-full-screen',
  windowSetShowcase: 'window:set-showcase',
  windowFullScreenChanged: 'window:full-screen-changed',
  thumbnailSave: 'thumbnail:save',
  thumbnailRead: 'thumbnail:read',
} as const satisfies Record<string, keyof IpcChannels | keyof IpcEvents>

/** The API the preload script exposes to the renderer as `window.api`. */
export interface PreloadApi {
  getAppInfo(): Promise<IpcChannels['app:get-info']['response']>
  readSoundfont(builtIn: boolean): Promise<IpcChannels['audio:read-soundfont']['response']>
  chooseSoundfont(): Promise<IpcChannels['soundfont:choose']['response']>
  readSoundfontChunk(transfer: number): Promise<Uint8Array | null>
  keepSoundfont(): Promise<SettingsView>
  useBuiltInSoundfont(): Promise<SettingsView>
  /** Returns a function that stops listening. */
  onMenuCommand(cb: (id: CommandId) => void): () => void
  setMenuState(state: MenuState): void
  setTextFocus(focused: boolean): void
  setKeyLabels(labels: Record<string, string>): void
  openFileDialog(): Promise<OpenResult>
  importMidiDialog(): Promise<ImportDialogResult>
  exportMidi(bytes: Uint8Array): Promise<ExportResult>
  readFile(path: string): Promise<OpenResult>
  saveFile(request: SaveRequest): Promise<SaveResult>
  confirmUnsaved(title: string): Promise<UnsavedChoice>
  showError(message: string, detail?: string): Promise<void>
  setDocumentState(info: DocumentInfo): void
  /** Returns a function that stops listening. */
  onCloseRequested(cb: () => void): () => void
  confirmClose(): void
  getSettings(): Promise<SettingsView>
  updateSettings(patch: SettingsPatch): Promise<SettingsView>
  removeRecent(path: string): Promise<SettingsView>
  takeLaunchPaths(): Promise<string[]>
  /** Returns a function that stops listening. */
  onOpenPath(cb: (path: string) => void): () => void
  /** Returns a function that stops listening. */
  onSettingsChanged(cb: (view: SettingsView) => void): () => void
  setFullScreen(on: boolean): void
  setShowcase(state: IpcEvents['window:set-showcase']): void
  /** Returns a function that stops listening. */
  onFullScreenChanged(cb: (on: boolean) => void): () => void
  saveThumbnail(path: string, png: Uint8Array): void
  readThumbnail(path: string): Promise<IpcChannels['thumbnail:read']['response']>
}
