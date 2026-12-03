// Sandboxed preload: only `electron` may be required at runtime. Shared code is
// bundled in, and the shared imports here are types or plain constants.
import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type AppInfo, type PreloadApi } from '@shared/ipc'

const api: PreloadApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.appGetInfo) as Promise<AppInfo>,
}

contextBridge.exposeInMainWorld('api', api)
