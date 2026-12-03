/** The platforms the app ships on. Main narrows process.platform to this. */
export type AppPlatform = 'win32' | 'darwin' | 'linux'

export interface AppInfo {
  appName: string
  platform: AppPlatform
  version: string
}

/** Every IPC channel's request and response types. */
export interface IpcChannels {
  'app:get-info': { request: undefined; response: AppInfo }
}

export const IPC_CHANNELS = {
  appGetInfo: 'app:get-info',
} as const satisfies Record<string, keyof IpcChannels>

/** The API the preload script exposes to the renderer as `window.api`. */
export interface PreloadApi {
  getAppInfo(): Promise<IpcChannels['app:get-info']['response']>
}
