import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { buildMidi, note } from '../../src/renderer/src/midi/testing/build-midi'
import {
  answerMessageBoxes,
  answerOpenDialog,
  answerSaveDialog,
  closeApp,
  messageBoxes,
  pressAccelerator,
} from './app-helpers'
import { launchApp } from './launch-app'

const midi = (name: string): string => resolve(__dirname, '../fixtures/midi', name)
const wrongFormat = resolve(__dirname, '../fixtures/projects/wrong-format.json')

test('imports a MIDI file into the Editor as an unsaved arrangement', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await answerOpenDialog(app, midi('named-hands.mid'))
    await page.getByRole('button', { name: 'Import MIDI…' }).click()
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-note-count', '13')
    await expect(page.getByRole('heading', { name: 'named-hands' })).toBeVisible()
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('imports straight into Showcase, by keyboard, and goes on to the Editor', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await answerOpenDialog(app, midi('named-hands.mid'))
    const more = page.getByRole('button', { name: 'More import options' })
    const item = page.getByRole('menuitem', { name: 'Import into Showcase' })
    await more.focus()
    await page.keyboard.press('ArrowDown')
    await expect(item).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(item).toBeHidden()
    await expect(more).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(item).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(page.getByTestId('showcase')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Editor', exact: true }).click()
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-note-count', '13')
    await expect(page.getByText('Imported 13 notes')).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('a file that isn’t MIDI shows a message and stays on the start screen', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await answerMessageBoxes(app, 0)
    await answerOpenDialog(app, wrongFormat)
    await page.getByRole('button', { name: 'Import MIDI…' }).click()
    await expect.poll(() => messageBoxes(app)).toEqual(["This MIDI file couldn't be read."])
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('the summary lists limited and rescaled tempos, and the saved file has them', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'midi-e2e-'))
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await answerOpenDialog(app, midi('tempo-limits.mid'))
    await page.getByRole('button', { name: 'Import MIDI…' }).click()
    await expect(page.getByText(/^Imported .* with warnings$/)).toBeVisible()
    const details = page.getByRole('list', { name: 'Import summary' })
    await expect(details).toBeHidden()
    await page.getByRole('button', { name: 'View summary' }).click()
    await expect(details).toContainText('Measure 5: tempo 480 BPM changed to 400 BPM.')
    await page.getByRole('button', { name: 'Dismiss' }).click()
    await expect(details).toBeHidden()
    await expect(page.getByText(/^Imported .* with warnings$/)).toBeHidden()

    const saved = async (name: string): Promise<string> => {
      const path = join(folder, name)
      await answerSaveDialog(app, path)
      await pressAccelerator(app, 'S')
      await expect(page.getByTestId('unsaved-dot')).toBeHidden()
      return readFileSync(path, 'utf8')
    }
    expect(await saved('limits.cmps')).toContain('"bpm": 400')

    await answerOpenDialog(app, midi('fast-main-tempo.mid'))
    await pressAccelerator(app, 'I')
    // The tempo note isn't a warning, but it's still there to read.
    await expect(page.getByText(/^Imported \d+ notes$/)).toBeVisible()
    expect(await saved('fast.cmps')).toContain('"bpm": 240')

    // Another file's summary starts closed.
    await page.getByRole('button', { name: 'View summary' }).click()
    await expect(details).toContainText(
      'Tempo changed from 480 to 240, with note lengths halved to match.',
    )
    await answerOpenDialog(app, midi('tempo-limits.mid'))
    await pressAccelerator(app, 'I')
    await expect(page.getByText(/^Imported .* with warnings$/)).toBeVisible()
    await expect(details).toBeHidden()
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

// By shortcut only, so the piano has to load without a click on the page.
test('warns about notes the piano can’t play', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'midi-e2e-'))
  const file = join(folder, 'Low.mid')
  writeFileSync(file, buildMidi({ tracks: [[...note(2, 0, 480), ...note(60, 0, 480)]] }))
  const { app, userData } = await launchApp({ root: true })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('button', { name: 'Import MIDI…' })).toBeVisible()
    await answerOpenDialog(app, file)
    await pressAccelerator(app, 'I')
    await expect(page.getByText('Imported 2 notes with warnings')).toBeVisible({ timeout: 20_000 })
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('slice smoke: exports both hands, stays unsaved, and imports the file again', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'midi-e2e-'))
  const file = join(folder, 'Two hands.mid')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    const host = page.getByTestId('editor-canvas')
    const dot = page.getByTestId('unsaved-dot')
    const canExport = (): Promise<boolean | undefined> =>
      app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('file.export')?.enabled)
    expect(await canExport()).toBe(false)

    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Two hands')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(host).toBeVisible()
    // Nothing to export yet.
    expect(await canExport()).toBe(false)

    const placeNote = async (fx: number): Promise<void> => {
      const box = await host.boundingBox()
      const area = await host.getAttribute('data-note-area')
      if (!box || !area) throw new Error('The canvas has no note area yet')
      const [x, y, w, h] = area.split(',').map(Number) as [number, number, number, number]
      await page.mouse.dblclick(box.x + x + w * fx, box.y + y + h * 0.5)
    }
    await placeNote(0.6)
    await page.keyboard.press('e')
    await placeNote(0.4)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect.poll(canExport).toBe(true)

    await answerSaveDialog(app, file)
    await pressAccelerator(app, 'E')
    await expect.poll(() => existsSync(file)).toBe(true)
    const bytes = readFileSync(file, 'latin1')
    expect(bytes).toContain('Right Hand')
    expect(bytes).toContain('Left Hand')
    await expect(dot).toBeVisible()

    // Showcase exports too.
    rmSync(file)
    await page.getByRole('button', { name: 'Showcase' }).click()
    await expect(page.getByTestId('showcase')).toBeVisible()
    await pressAccelerator(app, 'E')
    await expect.poll(() => existsSync(file)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(host).toBeVisible()

    // Don't Save, then the file brings both notes back.
    await answerMessageBoxes(app, 1)
    await answerOpenDialog(app, file)
    await pressAccelerator(app, 'I')
    await expect(page.getByText('Imported 2 notes')).toBeVisible()
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(page.getByRole('heading', { name: 'Two hands' })).toBeVisible()
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})
