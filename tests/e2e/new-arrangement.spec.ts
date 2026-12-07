import { resolve } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import { closeApp } from './app-helpers'

const mainEntry = resolve(__dirname, '../../out/main/index.js')

test('new-arrangement dialog: typing stays in the text field, and Create opens the Editor', async () => {
  const app = await electron.launch({ args: [mainEntry] })
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()

    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await expect(dialog).toBeVisible()
    const title = dialog.getByRole('textbox', { name: 'Title' })
    await expect(title).toBeFocused()
    await expect(title).toHaveValue('Untitled')
    expect(
      await title.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd]),
    ).toEqual([0, 'Untitled'.length])

    // Record every command main sends, to prove plain keys never reach the menus.
    await page.evaluate(() => {
      const seen: string[] = []
      ;(window as unknown as { seenCommands: string[] }).seenCommands = seen
      window.api.onMenuCommand((id) => seen.push(id))
    })

    // Space, E and 3 are shortcuts elsewhere (play, left hand, sixteenth grid).
    await page.keyboard.type('Space test e3')
    await page.keyboard.press('Backspace')
    await expect(title).toHaveValue('Space test e')
    await expect(dialog).toBeVisible()
    expect(
      await page.evaluate(() => (window as unknown as { seenCommands: string[] }).seenCommands),
    ).toEqual([])

    // Select All from the menu acts on the text field.
    await app.evaluate(({ Menu }) => {
      Menu.getApplicationMenu()?.getMenuItemById('edit.selectAll')?.click()
    })
    await page.keyboard.type('X')
    await expect(title).toHaveValue('X')

    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('Y')
    await expect(title).toHaveValue('Y')

    await title.fill('')
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled()
    await expect(dialog.getByText('Title required')).toBeVisible()

    // Meter: a quick pick, then a grouped meter through the meter editor.
    const meterGroup = dialog.getByRole('radiogroup', { name: 'Meter' })
    await meterGroup.getByRole('radio', { name: '3/4' }).click()
    await meterGroup.getByRole('radio', { name: 'More…' }).click()
    const meterEditor = page.getByRole('dialog', { name: 'Meter' })
    await expect(meterEditor).toBeVisible()
    await meterEditor.getByRole('radio', { name: 'Group' }).click()
    await meterEditor.getByRole('textbox', { name: 'Beat groups' }).click()
    await page.keyboard.type('223')
    await expect(meterEditor.getByRole('textbox', { name: 'Beat groups' })).toHaveValue('2+2+3')
    await meterEditor
      .getByRole('radiogroup', { name: 'Bottom number' })
      .getByRole('radio', { name: '8' })
      .click()
    await expect(meterEditor.getByText('= 7')).toBeVisible()
    await meterEditor.getByRole('button', { name: 'Apply' }).click()
    await expect(meterEditor).toBeHidden()
    await expect(meterGroup.getByRole('radio', { name: '2+2+3/8' })).toBeChecked()

    // Key: D major (2 sharps).
    await dialog.getByRole('button', { name: 'Key' }).click()
    await page.getByRole('option', { name: 'D 2♯' }).click()
    await expect(dialog.getByRole('button', { name: 'Key' })).toContainText('D')

    await title.fill('Smoke')
    await title.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Smoke' })).toBeVisible()
  } finally {
    await closeApp(app)
  }
})

test('Esc closes the dialog and Space presses the focused button', async () => {
  const app = await electron.launch({ args: [mainEntry] })
  try {
    const page = await app.firstWindow()
    const open = page.getByRole('button', { name: 'New arrangement' })
    await open.focus()
    await page.keyboard.press('Space')
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  } finally {
    await closeApp(app)
  }
})

test('meter editor: a beat-group entry wider than the field keeps its end in view', async () => {
  const app = await electron.launch({ args: [mainEntry] })
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog
      .getByRole('radiogroup', { name: 'Meter' })
      .getByRole('radio', { name: 'More…' })
      .click()
    const meterEditor = page.getByRole('dialog', { name: 'Meter' })
    await meterEditor.getByRole('radio', { name: 'Group' }).click()
    const field = meterEditor.getByRole('textbox', { name: 'Beat groups' })
    await field.click()
    await page.keyboard.type('12+12+12+12+12+12+12')
    await expect(field).toHaveValue('12+12+12+12+12+12+12')

    const metrics = () =>
      field.evaluate((el: HTMLInputElement) => ({
        overflows: el.scrollWidth > el.clientWidth,
        hiddenAfterEnd: el.scrollWidth - el.clientWidth - el.scrollLeft,
      }))
    expect((await metrics()).overflows).toBe(true)
    await expect.poll(async () => (await metrics()).hiddenAfterEnd).toBeLessThanOrEqual(1)

    // Deleting keeps the end in view too.
    await page.keyboard.press('Backspace')
    await expect(field).toHaveValue('12+12+12+12+12+12+1')
    await expect.poll(async () => (await metrics()).hiddenAfterEnd).toBeLessThanOrEqual(1)
  } finally {
    await closeApp(app)
  }
})
