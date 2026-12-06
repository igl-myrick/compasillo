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

/** Request/response channels (`invoke`/`handle`). */
export interface IpcChannels {
  'app:get-info': { request: undefined; response: AppInfo }
  /** The path is decided in main; the renderer never sends one. */
  'audio:read-soundfont': {
    request: undefined
    response:
      | { ok: true; bytes: ArrayBuffer; name: string }
      | { ok: false; reason: 'missing' | 'unreadable' }
  }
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
}

export const IPC_CHANNELS = {
  appGetInfo: 'app:get-info',
  audioReadSoundfont: 'audio:read-soundfont',
  menuCommand: 'menu:command',
  menuSetState: 'menu:set-state',
  menuSetTextFocus: 'menu:set-text-focus',
  menuSetKeyLabels: 'menu:set-key-labels',
} as const satisfies Record<string, keyof IpcChannels | keyof IpcEvents>

/** The API the preload script exposes to the renderer as `window.api`. */
export interface PreloadApi {
  getAppInfo(): Promise<IpcChannels['app:get-info']['response']>
  readSoundfont(): Promise<IpcChannels['audio:read-soundfont']['response']>
  /** Returns a function that stops listening. */
  onMenuCommand(cb: (id: CommandId) => void): () => void
  setMenuState(state: MenuState): void
  setTextFocus(focused: boolean): void
  setKeyLabels(labels: Record<string, string>): void
}
