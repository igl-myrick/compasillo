import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { answerMessageBoxes, closeApp } from './app-helpers'
import { launchApp } from './launch-app'

/** Clicks a menu item as the mouse would; key-bound items read the click's event. */
const clickMenuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    Menu.getApplicationMenu()?.getMenuItemById(itemId)?.click({ triggeredByAccelerator: false })
  }, id)

const menuChecked = (app: ElectronApplication, id: string) =>
  app.evaluate(
    ({ Menu }, itemId) => Menu.getApplicationMenu()?.getMenuItemById(itemId)?.checked,
    id,
  )

const openEditor = async (page: Page, title: string): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill(title)
  await dialog.getByRole('button', { name: 'Create' }).click()
}

test('the grid, snap and preview audio are remembered after a relaunch', async () => {
  const first = await launchApp()
  const userData = first.userData
  try {
    const page = await first.app.firstWindow()
    await openEditor(page, 'Remembered')
    await expect(page.getByRole('button', { name: 'Grid: Eighth' })).toBeVisible()
    await clickMenuItem(first.app, 'grid.quarter')
    await expect(page.getByRole('button', { name: 'Grid: Quarter' })).toBeVisible()
    await page.getByRole('button', { name: 'Snap to grid' }).click()
    await expect(page.getByRole('button', { name: 'Snap to grid' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    // Preview audio is turned off from the Settings dialog, opened from the start screen.
    // The untitled arrangement is unsaved, so leaving it asks first: Don't Save.
    await answerMessageBoxes(first.app, 1)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByRole('button', { name: 'Settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Settings' })
    const preview = settings.getByRole('switch', { name: 'Preview note audio' })
    await expect(preview).toBeChecked()
    await preview.click()
    await expect(preview).not.toBeChecked()
    await settings.getByRole('switch', { name: 'Hand side bars' }).click()
    const autoplay = settings.getByRole('switch', { name: 'Auto-play when Showcase opens' })
    await expect(autoplay).not.toBeChecked()
    await autoplay.click()
    await page.keyboard.press('Escape')
    await expect(settings).toBeHidden()

    await expect
      .poll(() => JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8')) as unknown)
      .toMatchObject({
        grid: 'quarter',
        snap: false,
        auditionNotes: false,
        handSideBars: true,
        showcaseAutoplay: true,
      })
  } finally {
    await closeApp(first.app)
  }

  const second = await launchApp({ userData })
  try {
    const page = await second.app.firstWindow()
    expect(await menuChecked(second.app, 'playback.audition')).toBe(false)
    await openEditor(page, 'Again')
    await expect(page.getByRole('button', { name: 'Grid: Quarter' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Snap to grid' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await answerMessageBoxes(second.app, 1)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await page.getByRole('button', { name: 'Settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await expect(settings.getByRole('switch', { name: 'Preview note audio' })).not.toBeChecked()
    await expect(settings.getByRole('switch', { name: 'Hand side bars' })).toBeChecked()
    await expect(
      settings.getByRole('switch', { name: 'Auto-play when Showcase opens' }),
    ).toBeChecked()
    await settings.getByRole('button', { name: 'Close' }).click()
    await expect(settings).toBeHidden()
  } finally {
    await closeApp(second.app, userData)
  }
})

test('File › Settings opens the dialog from the Editor too', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await openEditor(page, 'Menu')
    await clickMenuItem(app, 'app.settings')
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})
