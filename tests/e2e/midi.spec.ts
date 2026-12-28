import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
