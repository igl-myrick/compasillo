import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { answerMessageBoxes, answerOpenDialog, closeApp, messageBoxes } from './app-helpers'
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
