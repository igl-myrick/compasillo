// The app's file actions, bound to the preload API. Kept apart from file-actions.ts so
// its tests can run without a window.
import { createFileActions } from './file-actions'

export const fileActions = createFileActions(window.api)
