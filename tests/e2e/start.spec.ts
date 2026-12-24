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
    await expect(page.getByRole('button', { name: 'Import MIDI…' })).toBeDisabled()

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
