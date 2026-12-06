// Sandboxed preload: only `electron` may be required at runtime. Shared code is
// bundled in, and the shared imports here are types or plain constants.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC_CHANNELS, type AppInfo, type IpcChannels, type PreloadApi } from '@shared/ipc'
import { isCommandId } from '@shared/shortcuts'

const api: PreloadApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.appGetInfo) as Promise<AppInfo>,
  readSoundfont: () =>
    ipcRenderer.invoke(IPC_CHANNELS.audioReadSoundfont) as Promise<
      IpcChannels['audio:read-soundfont']['response']
    >,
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
}

contextBridge.exposeInMainWorld('api', api)
