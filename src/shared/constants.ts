// The single source of the app's identity. package.json (productName) and
// identity.json are shared with the CommonJS electron-builder config.
import { productName } from '../../package.json'
import { appId, projectExtension } from './identity.json'

export const APP_NAME: string = productName
export const APP_ID: string = appId

/** Without the leading dot. */
export const PROJECT_EXTENSION: string = projectExtension

/** Identifies project files by content. Permanent: never changes with the app name. */
export const PROJECT_FORMAT_ID = 'compasillo-project' as const

/** Ticks per quarter note for all stored musical time. */
export const PPQ = 480 as const
