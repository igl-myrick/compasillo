import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { answerMessageBoxes, answerOpenDialog, closeApp, messageBoxes } from './app-helpers'
import { launchApp } from './launch-app'

const bundled = resolve(__dirname, '../../resources/soundfonts/YDP-GrandPiano-20160804.sf3')

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  return page.getByRole('dialog', { name: 'Settings' })
}

test("the user's own soundfont is remembered, and replaced when it's gone", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'soundfont-'))
  const mine = join(dir, 'My Piano.sf3')
  copyFileSync(bundled, mine)
  const text = join(dir, 'notes.sf2')
  writeFileSync(text, 'Not a soundfont')
  const broken = join(dir, 'broken.sf2')
  writeFileSync(broken, Buffer.from('RIFF\x04\0\0\0sfbk', 'latin1'))

  const first = await launchApp({ root: true })
  const userData = first.userData
  try {
    let page = await first.app.firstWindow()
    let settings = await openSettings(page)
    await expect(settings.getByText('YDP Grand Piano (built-in)')).toBeVisible()
    await expect(settings.getByRole('button', { name: 'Use built-in' })).toBeDisabled()

    await answerOpenDialog(first.app, mine)
    await settings.getByRole('button', { name: 'Choose…' }).click()
    await expect(settings.getByText('My Piano.sf3')).toBeVisible()

    // Main refuses the first and the page the second; the name stays.
    await answerMessageBoxes(first.app, 0)
    for (const [i, bad] of [text, broken].entries()) {
      await answerOpenDialog(first.app, bad)
      await settings.getByRole('button', { name: 'Choose…' }).click()
      await expect
        .poll(() => messageBoxes(first.app))
        .toEqual(Array(i + 1).fill("This soundfont couldn't be loaded."))
      await expect(settings.getByText('My Piano.sf3')).toBeVisible()
    }
    await closeApp(first.app)

    const second = await launchApp({ root: true, userData })
    page = await second.app.firstWindow()
    settings = await openSettings(page)
    await expect(settings.getByText('My Piano.sf3')).toBeVisible()
    await closeApp(second.app)

    rmSync(mine)
    const third = await launchApp({ root: true, userData })
    try {
      page = await third.app.firstWindow()
      const notice = page.getByText("Your soundfont wasn't found. Using the built-in piano.")
      await expect(notice).toBeVisible()
      settings = await openSettings(page)
      await expect(settings.getByText('My Piano.sf3 (not found)')).toBeVisible()
      await settings.getByRole('button', { name: 'Use built-in' }).click()
      await expect(settings.getByText('YDP Grand Piano (built-in)')).toBeVisible()
      await expect(notice).toBeHidden()
    } finally {
      await closeApp(third.app)
    }
  } finally {
    await closeApp(first.app, userData)
    rmSync(dir, { recursive: true, force: true })
  }
})
