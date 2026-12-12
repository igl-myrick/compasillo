import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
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
    const startButton = page.getByRole('button', { name: 'Start' })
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
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()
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
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()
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
