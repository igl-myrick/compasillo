import { rmSync } from 'node:fs'
// Shared helpers for driving the app's menus and native dialogs from end-to-end tests.
import type { ElectronApplication } from '@playwright/test'

/**
 * Presses a menu shortcut. Playwright's keyboard dispatches synthetic events that
 * never reach Electron's menu accelerators, so these go through main's input path.
 * On macOS the menu bar matches key equivalents against real keyboard events only,
 * so there the menu item that owns the shortcut is found and clicked instead: that
 * still proves the key is bound to the right command. Real Cmd keys are checked by hand.
 */
export const pressAccelerator = (app: ElectronApplication, keyCode: string, shift = false) =>
  app.evaluate(
    ({ BrowserWindow, Menu }, { keyCode, shift }) => {
      if (process.platform === 'darwin') {
        const accelerator = ['CmdOrCtrl', ...(shift ? ['Shift'] : []), keyCode].join('+')
        const owners: Electron.MenuItem[] = []
        const walk = (menu: Electron.Menu | null | undefined): void => {
          for (const entry of menu?.items ?? []) {
            if (entry.accelerator === accelerator) owners.push(entry)
            walk(entry.submenu)
          }
        }
        walk(Menu.getApplicationMenu())
        const [owner] = owners
        if (owners.length !== 1 || !owner) {
          throw new Error(`${String(owners.length)} menu items own ${accelerator}`)
        }
        if (!owner.enabled) return
        // Electron types MenuItem.click as a bare Function.
        const click = owner.click as () => void
        click()
        return
      }
      const contents = BrowserWindow.getAllWindows()[0]?.webContents
      if (!contents) throw new Error('No window')
      const modifiers: Array<'shift' | 'control'> = ['control']
      if (shift) modifiers.push('shift')
      contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
      contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
    },
    { keyCode, shift },
  )

/** What main's replaced dialogs were asked, kept on main's global object. */
type DialogLog = { __messageBoxes?: string[] }

/**
 * Replaces the message box in main: it answers with the button at `response` and
 * records each message. Main looks `dialog.showMessageBox` up at call time.
 */
export const answerMessageBoxes = (app: ElectronApplication, response: number) =>
  app.evaluate(({ dialog }, response) => {
    const log = globalThis as DialogLog
    log.__messageBoxes ??= []
    const messages = log.__messageBoxes
    const reply = (...args: unknown[]): Promise<Electron.MessageBoxReturnValue> => {
      const options = (args.length > 1 ? args[1] : args[0]) as Electron.MessageBoxOptions
      messages.push(options.message)
      return Promise.resolve({ response, checkboxChecked: false })
    }
    dialog.showMessageBox = reply
  }, response)

/** The messages of every replaced message box shown so far. */
export const messageBoxes = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as DialogLog).__messageBoxes ?? [])

/** The Save dialog picks `path`. */
export const answerSaveDialog = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, path) => {
    const reply = (): Promise<Electron.SaveDialogReturnValue> =>
      Promise.resolve({ canceled: false, filePath: path })
    dialog.showSaveDialog = reply
  }, path)

/** The Open dialog picks `path`. */
export const answerOpenDialog = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, path) => {
    const reply = (): Promise<Electron.OpenDialogReturnValue> =>
      Promise.resolve({ canceled: false, filePaths: [path] })
    dialog.showOpenDialog = reply
  }, path)

/**
 * Quits the app, discarding unsaved work: quitting asks Save / Don't Save / Cancel
 * first, and a real native box would wait forever. Safe after the app has exited.
 * Deletes the test's user-data folder (from launchApp) once the app is gone.
 */
export const closeApp = async (app: ElectronApplication, userData?: string): Promise<void> => {
  try {
    await answerMessageBoxes(app, 1)
  } catch {
    // The app is already gone.
  }
  await app.close()
  if (userData) rmSync(userData, { recursive: true, force: true })
}
