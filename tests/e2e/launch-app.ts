import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, type ElectronApplication } from '@playwright/test'

const mainEntry = resolve(__dirname, '../../out/main/index.js')
// Launched from the repository root (as `pnpm dev` does), app.getAppPath() is the root,
// where main finds resources/soundfonts in development; from mainEntry it is out/main.
const appRoot = resolve(__dirname, '../..')

/**
 * Launches the built app with its own user-data folder, so settings and recent files
 * never carry over between tests or touch the developer's own. Pass `userData` to
 * relaunch on the same folder. The caller deletes the folder when done.
 */
export const launchApp = async (
  options: { args?: string[]; userData?: string; root?: boolean } = {},
): Promise<{ app: ElectronApplication; userData: string }> => {
  const userData = options.userData ?? mkdtempSync(join(tmpdir(), 'user-data-'))
  const app = await electron.launch({
    args: [
      options.root ? appRoot : mainEntry,
      `--test-user-data=${userData}`,
      ...(options.args ?? []),
    ],
  })
  return { app, userData }
}
