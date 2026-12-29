import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { APP_NAME } from '../../src/shared/constants'
import {
  answerMessageBoxes,
  answerOpenDialog,
  answerSaveDialog,
  closeApp,
  messageBoxes,
  pressAccelerator,
} from './app-helpers'
import { launchApp } from './launch-app'

const wrongFormat = resolve(__dirname, '../fixtures/projects/wrong-format.json')

const DONT_SAVE = 1
const CANCEL = 2

const createArrangement = async (page: Page, title: string): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill(title)
  await dialog.getByRole('button', { name: 'Create' }).click()
}

/** Double-clicks a fraction of the note area to place a note there. */
const placeNote = async (page: Page, fx: number, fy: number): Promise<void> => {
  const host = page.getByTestId('editor-canvas')
  const box = await host.boundingBox()
  const raw = await host.getAttribute('data-note-area')
  if (!box || !raw) throw new Error('The canvas has no note area yet')
  const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
  await page.mouse.dblclick(box.x + x + w * fx, box.y + y + h * fy)
}

test('slice smoke: save, reopen, the unsaved prompt and opening a non-project', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'files-e2e-'))
  const saved = join(folder, 'Round trip.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    const host = page.getByTestId('editor-canvas')
    const dot = page.getByTestId('unsaved-dot')
    const startButton = page.getByRole('button', { name: 'Start', exact: true })
    const newButton = page.getByRole('button', { name: 'New arrangement' })

    // 1. A new arrangement is unsaved; saving writes the file and clears the dot.
    await createArrangement(page, 'Round trip')
    await placeNote(page, 0.4, 0.5)
    await placeNote(page, 0.6, 0.5)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(dot).toBeVisible()
    await answerSaveDialog(app, saved)
    await pressAccelerator(app, 'S')
    await expect(dot).toBeHidden()
    expect(existsSync(saved)).toBe(true)
    expect(readFileSync(saved, 'utf8')).toContain('"title": "Round trip"')
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle()))
      .toBe(`Round trip — ${APP_NAME}`)

    // 2. Close (nothing to ask), then Open… brings it back clean.
    await startButton.click()
    await expect(newButton).toBeVisible()
    await answerOpenDialog(app, saved)
    await page.getByRole('button', { name: 'Open…' }).click()
    await expect(page.getByRole('heading', { name: 'Round trip' })).toBeVisible()
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(dot).toBeHidden()

    // 3. With unsaved work, ‹ Start asks: Cancel stays, Don't Save leaves.
    await placeNote(page, 0.5, 0.2)
    await expect(dot).toBeVisible()
    await answerMessageBoxes(app, CANCEL)
    await startButton.click()
    await expect.poll(() => messageBoxes(app)).toEqual(['Save changes to “Round trip”?'])
    await expect(page.getByRole('heading', { name: 'Round trip' })).toBeVisible()
    await answerMessageBoxes(app, DONT_SAVE)
    await startButton.click()
    await expect(newButton).toBeVisible()

    // 4. A file that isn't a project shows the message and stays on the start screen.
    await answerOpenDialog(app, wrongFormat)
    await page.getByRole('button', { name: 'Open…' }).click()
    await expect
      .poll(async () => (await messageBoxes(app)).at(-1))
      .toBe(`This file isn't a ${APP_NAME} project.`)
    await expect(newButton).toBeVisible()
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

// Linux dialogs return the name as typed; Windows and macOS add the extension themselves.
test('Linux: saving a name typed without an extension adds it, and asks before replacing', async () => {
  test.skip(process.platform !== 'linux', 'Only Linux needs it')
  const folder = mkdtempSync(join(tmpdir(), 'files-e2e-'))
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    const dot = page.getByTestId('unsaved-dot')
    await createArrangement(page, 'Typed')
    await answerSaveDialog(app, join(folder, 'Typed'))
    writeFileSync(join(folder, 'Typed.cmps'), 'already here')

    // Cancel leaves the file and the unsaved mark alone.
    await answerMessageBoxes(app, 1)
    await pressAccelerator(app, 'S')
    await expect
      .poll(() => messageBoxes(app))
      .toEqual(['“Typed.cmps” already exists. Do you want to replace it?'])
    await expect(dot).toBeVisible()
    expect(readFileSync(join(folder, 'Typed.cmps'), 'utf8')).toBe('already here')

    // Replace saves, and only under the full name.
    await answerMessageBoxes(app, 0)
    await pressAccelerator(app, 'S')
    await expect(dot).toBeHidden()
    expect(readFileSync(join(folder, 'Typed.cmps'), 'utf8')).toContain('"title": "Typed"')
    expect(existsSync(join(folder, 'Typed'))).toBe(false)
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('closing the window with unsaved changes asks first', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Closing')
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()

    // Cancel keeps the window open.
    await answerMessageBoxes(app, CANCEL)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.close()
    })
    await expect.poll(() => messageBoxes(app)).toEqual(['Save changes to “Closing”?'])
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1)

    // Don't Save closes it: the app exits, except on macOS, where only the window goes.
    await answerMessageBoxes(app, DONT_SAVE)
    if (process.platform === 'darwin') {
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.close()
      })
      await expect
        .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length))
        .toBe(0)
    } else {
      const exited = app.waitForEvent('close')
      await app
        .evaluate(({ BrowserWindow }) => {
          BrowserWindow.getAllWindows()[0]?.close()
        })
        .catch(() => undefined)
      await exited
    }
  } finally {
    await closeApp(app, userData)
  }
})

const basicProject = resolve(__dirname, '../fixtures/projects/basic-v1.cmps')

const windowTitle = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle() ?? '')

test('a project passed at launch opens in the editor', async () => {
  const { app, userData } = await launchApp({ args: [basicProject] })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect.poll(() => windowTitle(app)).toBe(`Fixture — ${APP_NAME}`)
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    // It joins the recent list like any other opened file.
    await expect
      .poll(async () => (await page.evaluate(() => window.api.getSettings())).recent.length)
      .toBe(1)
  } finally {
    await closeApp(app, userData)
  }
})

test('macOS: a file handed over with open-file opens', async () => {
  test.skip(process.platform !== 'darwin', 'open-file is a macOS event')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
    await app.evaluate(({ app: electronApp }, path) => {
      electronApp.emit('open-file', { preventDefault: () => undefined }, path)
    }, basicProject)
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect.poll(() => windowTitle(app)).toBe(`Fixture — ${APP_NAME}`)
  } finally {
    await closeApp(app, userData)
  }
})

// Review Focus 5: a file from a second instance never throws away unsaved work unasked.
test('a file from a second instance asks about unsaved work first', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Unsaved work')
    await placeNote(page, 0.5, 0.5)
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()
    const secondInstance = (): Promise<void> =>
      app.evaluate(({ app: electronApp }, path) => {
        // Shaped like a development second instance: Electron, the app's path, the file.
        const argv = [process.execPath, electronApp.getAppPath(), path]
        electronApp.emit('second-instance', {}, argv, process.cwd())
      }, basicProject)

    await answerMessageBoxes(app, CANCEL)
    await secondInstance()
    await expect.poll(async () => (await messageBoxes(app)).length).toBe(1)
    expect((await messageBoxes(app))[0]).toBe('Save changes to “Unsaved work”?')
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-note-count', '1')
    await expect.poll(() => windowTitle(app)).toBe(`Unsaved work — ${APP_NAME}`)

    await answerMessageBoxes(app, DONT_SAVE)
    await secondInstance()
    await expect.poll(() => windowTitle(app)).toBe(`Fixture — ${APP_NAME}`)
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
  } finally {
    await closeApp(app, userData)
  }
})

// Slice 5's "Done" line (ARCHITECTURE_SPEC §9).
test('an arrangement with hands and changes survives quitting', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'files-e2e-'))
  const saved = join(folder, 'Survivor.cmps')

  const notePoint = async (page: Page, fx: number): Promise<{ x: number; y: number }> => {
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    return { x: box.x + x + w * fx, y: box.y + y + h * 0.7 }
  }
  /** Scrolls measure 4 well into view. */
  const scrollOn = async (page: Page): Promise<void> => {
    const p = await notePoint(page, 0.5)
    await page.mouse.move(p.x, p.y)
    await page.mouse.wheel(0, -200)
    await expect
      .poll(async () => Number(await page.getByTestId('editor-canvas').getAttribute('data-scroll')))
      .toBeGreaterThan(0)
  }
  /** Clicks the add tab at `tick`, measure `measure`, and picks a kind of change. */
  const addChange = async (
    page: Page,
    tick: number,
    measure: number,
    name: string,
  ): Promise<void> => {
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    const zoom = Number(await host.getAttribute('data-zoom'))
    const scroll = Number(await host.getAttribute('data-scroll'))
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, , h] = raw.split(',').map(Number) as [number, number, number, number]
    await page.mouse.click(box.x + x + 7, box.y + y + h - (tick - scroll) * zoom)
    await page
      .getByRole('dialog', { name: `Measure ${String(measure)}` })
      .getByRole('button', { name })
      .click()
  }

  let userData: string | undefined
  try {
    const first = await launchApp()
    userData = first.userData
    try {
      const page = await first.app.firstWindow()
      const host = page.getByTestId('editor-canvas')
      await createArrangement(page, 'Survivor')
      const activeHand = page.getByRole('radiogroup', { name: 'Active hand' })
      await activeHand.getByRole('radio', { name: 'Left hand' }).click()
      const left = await notePoint(page, 0.4)
      await page.mouse.dblclick(left.x, left.y)
      await activeHand.getByRole('radio', { name: 'Right hand' }).click()
      const right = await notePoint(page, 0.6)
      await page.mouse.dblclick(right.x, right.y)
      await expect(host).toHaveAttribute('data-note-count', '2')

      await addChange(page, 1920, 2, '+ Tempo change')
      await expect(page.getByRole('dialog', { name: 'Tempo · measure 2' })).toBeVisible()
      await page.keyboard.type('90')
      await page.keyboard.press('Enter')
      await addChange(page, 3840, 3, '+ Meter change')
      const meter = page.getByRole('dialog', { name: 'Meter · measure 3' })
      await meter.getByRole('button', { name: '3/4' }).click()
      await meter.getByRole('button', { name: 'Apply' }).click()
      await scrollOn(page)
      // Measure 3 is now 3/4, so measure 4 starts at 3840 + 1440.
      await addChange(page, 5280, 4, '+ Key change')
      const key = page.getByRole('dialog', { name: 'Key · measure 4' })
      await key.getByRole('button', { name: 'D 2♯' }).click()
      await key.getByRole('button', { name: 'Apply' }).click()
      await expect(key).toBeHidden()

      await answerSaveDialog(first.app, saved)
      await pressAccelerator(first.app, 'S')
      await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    } finally {
      await closeApp(first.app)
    }

    // Opened the way a double-click does: the file's path on the command line.
    const second = await launchApp({ userData, args: [saved] })
    try {
      const page = await second.app.firstWindow()
      const host = page.getByTestId('editor-canvas')
      await expect(page.getByRole('heading', { name: 'Survivor' })).toBeVisible()
      await expect(page.getByTestId('unsaved-dot')).toBeHidden()
      await expect(host).toHaveAttribute('data-note-count', '2')
      const left = await notePoint(page, 0.4)
      await page.mouse.click(left.x, left.y)
      await expect(host).toHaveAttribute('data-selection-hand', 'left')
      const right = await notePoint(page, 0.6)
      await page.mouse.click(right.x, right.y)
      await expect(host).toHaveAttribute('data-selection-hand', 'right')
      await expect(host).toHaveAttribute('data-marker-labels', /♩=90 \| 3\/4/)
      await scrollOn(page)
      await expect(host).toHaveAttribute('data-marker-labels', /3\/4 \| D($| \|)/)
    } finally {
      await closeApp(second.app)
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
    if (userData) rmSync(userData, { recursive: true, force: true })
  }
})

test('closing the window while typing a title asks about it', async () => {
  const { app, userData } = await launchApp({ args: [basicProject] })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('heading', { name: 'Fixture' })).toBeVisible()
    await page.getByRole('button', { name: 'Project', exact: true }).click()
    const title = page.getByRole('complementary').getByRole('textbox', { name: 'Title' })
    await title.fill('Typed')
    await answerMessageBoxes(app, CANCEL)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.close()
    })
    await expect.poll(() => messageBoxes(app)).toEqual(['Save changes to “Typed”?'])
    await expect(page.getByRole('heading', { name: 'Typed' })).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

// Linux dialogs replace a file without asking unless told to ask.
test('the Save dialog asks before replacing a file', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Replace')
    await app.evaluate(({ dialog }) => {
      const reply = (...args: unknown[]): Promise<Electron.SaveDialogReturnValue> => {
        const options = (args.length > 1 ? args[1] : args[0]) as Electron.SaveDialogOptions
        ;(globalThis as { __saveProperties?: unknown }).__saveProperties = options.properties
        return Promise.resolve({ canceled: true, filePath: '' })
      }
      dialog.showSaveDialog = reply
    })
    await pressAccelerator(app, 'S')
    await expect
      .poll(() =>
        app.evaluate(() => (globalThis as { __saveProperties?: unknown }).__saveProperties),
      )
      .toEqual(['showOverwriteConfirmation'])
  } finally {
    await closeApp(app, userData)
  }
})

test('a window whose page crashed can still be closed', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Crash')
    await placeNote(page, 0.5, 0.5)
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()
    await app.evaluate(async ({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents
      if (!contents) throw new Error('No window')
      const gone = new Promise((done) => contents.once('render-process-gone', done))
      contents.forcefullyCrashRenderer()
      await gone
    })
    const closed = app.evaluate(async ({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      if (!window) throw new Error('No window')
      window.close()
      await new Promise((done) => setTimeout(done, 1000))
      return BrowserWindow.getAllWindows().length === 0
    })
    // Off macOS the app exits with its window, which ends the call.
    expect(await closed.catch(() => true)).toBe(true)
  } finally {
    await closeApp(app, userData)
  }
})

test('macOS: New and Open… work with no window open', async () => {
  test.skip(process.platform !== 'darwin', 'only macOS runs without a window')
  const { app, userData } = await launchApp()
  const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
  const closeWindow = () =>
    app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.close()
    })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
    await closeWindow()
    await expect.poll(windows).toBe(0)
    const newWindow = app.waitForEvent('window')
    await pressAccelerator(app, 'N')
    await expect((await newWindow).getByRole('dialog', { name: 'New arrangement' })).toBeVisible()

    await closeWindow()
    await expect.poll(windows).toBe(0)
    await answerOpenDialog(app, basicProject)
    const openWindow = app.waitForEvent('window')
    await pressAccelerator(app, 'O')
    await expect((await openWindow).getByRole('heading', { name: 'Fixture' })).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('macOS: canceling the save while quitting drops the quit', async () => {
  test.skip(process.platform !== 'darwin', 'elsewhere closing the window always quits')
  const { app, userData } = await launchApp()
  const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Quitting')
    await answerMessageBoxes(app, 0)
    await app.evaluate(({ app: electronApp, dialog }) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: true, filePath: '' })
      electronApp.quit()
    })
    await expect.poll(async () => (await messageBoxes(app)).length).toBe(1)
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()

    // Closing the window later closes only the window: the app is still there to ask.
    await answerMessageBoxes(app, DONT_SAVE)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.close()
    })
    await expect.poll(windows).toBe(0)
    await new Promise((done) => setTimeout(done, 500))
    expect(await windows()).toBe(0)
  } finally {
    await closeApp(app, userData)
  }
})
