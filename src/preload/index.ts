// Sandboxed preload: only `electron` may be required at runtime. Shared code is
// bundled in, and the shared imports here are types or plain constants.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  IPC_CHANNELS,
  type AppInfo,
  type ExportResult,
  type ImportDialogResult,
  type IpcChannels,
  type OpenResult,
  type PreloadApi,
  type SaveResult,
  type UnsavedChoice,
} from '@shared/ipc'
import type { SettingsView } from '@shared/settings-schema'
import { isCommandId } from '@shared/shortcuts'

const api: PreloadApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.appGetInfo) as Promise<AppInfo>,
  readSoundfont: (builtIn) =>
    ipcRenderer.invoke(IPC_CHANNELS.audioReadSoundfont, { builtIn }) as Promise<
      IpcChannels['audio:read-soundfont']['response']
    >,
  chooseSoundfont: () =>
    ipcRenderer.invoke(IPC_CHANNELS.soundfontChoose) as Promise<
      IpcChannels['soundfont:choose']['response']
    >,
  readSoundfontChunk: (transfer) =>
    ipcRenderer.invoke(IPC_CHANNELS.soundfontReadChunk, { transfer }) as Promise<Uint8Array | null>,
  keepSoundfont: () => ipcRenderer.invoke(IPC_CHANNELS.soundfontKeep) as Promise<SettingsView>,
  useBuiltInSoundfont: () =>
    ipcRenderer.invoke(IPC_CHANNELS.soundfontUseBuiltIn) as Promise<SettingsView>,
  onMenuCommand: (cb) => {
    const listener = (_event: IpcRendererEvent, id: unknown): void => {
      if (isCommandId(id)) cb(id)
    }
    ipcRenderer.on(IPC_CHANNELS.menuCommand, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.menuCommand, listener)
    }
  },
  setMenuState: (state) => {
    ipcRenderer.send(IPC_CHANNELS.menuSetState, state)
  },
  setTextFocus: (focused) => {
    ipcRenderer.send(IPC_CHANNELS.menuSetTextFocus, focused)
  },
  setKeyLabels: (labels) => {
    ipcRenderer.send(IPC_CHANNELS.menuSetKeyLabels, labels)
  },
  openFileDialog: () => ipcRenderer.invoke(IPC_CHANNELS.fileOpenDialog) as Promise<OpenResult>,
  importMidiDialog: () =>
    ipcRenderer.invoke(IPC_CHANNELS.midiImportDialog) as Promise<ImportDialogResult>,
  exportMidi: (bytes) =>
    ipcRenderer.invoke(IPC_CHANNELS.midiExport, { bytes }) as Promise<ExportResult>,
  readFile: (path) => ipcRenderer.invoke(IPC_CHANNELS.fileRead, { path }) as Promise<OpenResult>,
  saveFile: (request) => ipcRenderer.invoke(IPC_CHANNELS.fileSave, request) as Promise<SaveResult>,
  confirmUnsaved: (title) =>
    ipcRenderer.invoke(IPC_CHANNELS.documentConfirmUnsaved, { title }) as Promise<UnsavedChoice>,
  showError: async (message, detail) => {
    await ipcRenderer.invoke(
      IPC_CHANNELS.appShowError,
      detail === undefined ? { message } : { message, detail },
    )
  },
  setDocumentState: (info) => {
    ipcRenderer.send(IPC_CHANNELS.documentSetState, info)
  },
  onCloseRequested: (cb) => {
    const listener = (): void => {
      cb()
    }
    ipcRenderer.on(IPC_CHANNELS.appCloseRequested, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.appCloseRequested, listener)
    }
  },
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.settingsGet) as Promise<SettingsView>,
  updateSettings: (patch) =>
    ipcRenderer.invoke(IPC_CHANNELS.settingsUpdate, patch) as Promise<SettingsView>,
  removeRecent: (path) =>
    ipcRenderer.invoke(IPC_CHANNELS.settingsRemoveRecent, { path }) as Promise<SettingsView>,
  takeLaunchPaths: () => ipcRenderer.invoke(IPC_CHANNELS.fileTakeLaunchPaths) as Promise<string[]>,
  onOpenPath: (cb) => {
    const listener = (_event: IpcRendererEvent, path: unknown): void => {
      if (typeof path === 'string') cb(path)
    }
    ipcRenderer.on(IPC_CHANNELS.fileOpenPath, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.fileOpenPath, listener)
    }
  },
  onSettingsChanged: (cb) => {
    // From main itself, which builds the view; no shape check needed here.
    const listener = (_event: IpcRendererEvent, view: SettingsView): void => {
      cb(view)
    }
    ipcRenderer.on(IPC_CHANNELS.settingsChanged, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.settingsChanged, listener)
    }
  },
  setFullScreen: (on) => {
    ipcRenderer.send(IPC_CHANNELS.windowSetFullScreen, on)
  },
  setShowcase: (state) => {
    ipcRenderer.send(IPC_CHANNELS.windowSetShowcase, state)
  },
  onFullScreenChanged: (cb) => {
    const listener = (_event: IpcRendererEvent, on: unknown): void => {
      if (typeof on === 'boolean') cb(on)
    }
    ipcRenderer.on(IPC_CHANNELS.windowFullScreenChanged, listener)
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.windowFullScreenChanged, listener)
    }
  },
  saveThumbnail: (path, png) => {
    ipcRenderer.send(IPC_CHANNELS.thumbnailSave, { path, png })
  },
  readThumbnail: (path) =>
    ipcRenderer.invoke(IPC_CHANNELS.thumbnailRead, { path }) as Promise<
      IpcChannels['thumbnail:read']['response']
    >,
  confirmClose: () => {
    ipcRenderer.send(IPC_CHANNELS.appCloseConfirmed)
  },
}

contextBridge.exposeInMainWorld('api', api)
