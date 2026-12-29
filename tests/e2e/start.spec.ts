import { expect, test } from '@playwright/test'
import { APP_NAME } from '../../src/shared/constants'
import { closeApp } from './app-helpers'
import { launchApp } from './launch-app'

test('start screen offers a new arrangement and the menus follow it', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('heading', { name: APP_NAME })).toBeVisible()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Open…' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Import MIDI…' })).toBeEnabled()

    // The renderer reports its menu state once it has started.
    await expect
      .poll(() =>
        app.evaluate(({ Menu }) => {
          const menu = Menu.getApplicationMenu()
          return {
            newEnabled: menu?.getMenuItemById('file.new')?.enabled,
            closeEnabled: menu?.getMenuItemById('file.close')?.enabled,
          }
        }),
      )
      .toEqual({ newEnabled: true, closeEnabled: false })
  } finally {
    await closeApp(app, userData)
  }
})

test('Credits opens from the footer and from Help › About', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'Credits' }).click()
    const dialog = page.getByRole('dialog', { name: 'Credits & Licenses' })
    await expect(dialog.getByText('Licensed under GPL v3')).toBeVisible()
    const piano = dialog.getByText('Attribution 3.0 Unported')
    await expect(piano).toBeHidden()
    await dialog.getByText('YDP Grand Piano').click()
    await expect(piano).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    await app.evaluate(({ Menu }) => {
      Menu.getApplicationMenu()?.getMenuItemById('help.about')?.click()
    })
    await expect(dialog).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})
