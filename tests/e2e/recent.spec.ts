import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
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

const createArrangement = async (page: Page, title: string): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill(title)
  await dialog.getByRole('button', { name: 'Create' }).click()
}

const recentList = (page: Page) => page.getByRole('region', { name: 'Recent' })

const openRecentLabels = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => {
    const file = Menu.getApplicationMenu()?.items.find((i) => i.label === 'File')
    const recent = file?.submenu?.items.find((i) => i.label === 'Open Recent')
    return { enabled: recent?.enabled, labels: recent?.submenu?.items.map((i) => i.label) ?? [] }
  })

test('a saved file appears in the recent list and opens from it and from the menu', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const saved = join(folder, 'Recent one.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await expect(recentList(page)).toBeHidden()
    expect(await openRecentLabels(app)).toEqual({ enabled: false, labels: [] })

    await createArrangement(page, 'Recent one')
    await answerSaveDialog(app, saved)
    await pressAccelerator(app, 'S')
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    await expect
      .poll(() => openRecentLabels(app))
      .toEqual({ enabled: true, labels: ['Recent one'] })

    await page.getByRole('button', { name: 'Start', exact: true }).click()
    const row = recentList(page).getByRole('button', { name: /^Recent one/ })
    await expect(row).toBeVisible()
    await expect(row).toContainText('today')

    // Straight into Showcase and back, with nothing to save.
    await recentList(page).getByRole('button', { name: 'Showcase ▶' }).click()
    await expect(page.getByTestId('showcase')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(row).toBeVisible()
    expect(await messageBoxes(app)).toEqual([])

    await row.click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle()))
      .toContain('Recent one')

    // File › Open Recent, from the start screen.
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await app.evaluate(({ Menu }) => {
      const file = Menu.getApplicationMenu()?.items.find((i) => i.label === 'File')
      const recent = file?.submenu?.items.find((i) => i.label === 'Open Recent')
      recent?.submenu?.items[0]?.click()
    })
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('a recent file shows a picture of its opening, or a placeholder without one', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const saved = join(folder, 'Pictured.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Pictured')
    await answerSaveDialog(app, saved)
    await pressAccelerator(app, 'S')
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    const picture = recentList(page).locator('img')
    await expect(picture).toBeVisible()
    // Three times its shown size; a broken image has no natural size.
    await expect
      .poll(() =>
        picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]),
      )
      .toEqual([216, 144])
  } finally {
    await closeApp(app)
  }
  const thumbnails = join(userData, 'thumbnails')
  const files = readdirSync(thumbnails)
  expect(files).toHaveLength(1)
  for (const name of files) rmSync(join(thumbnails, name))

  const second = await launchApp({ userData })
  try {
    const page = await second.app.firstWindow()
    await expect(recentList(page).getByRole('button', { name: /^Pictured/ })).toBeVisible()
    // The placeholder also shows until main has answered.
    expect(await page.evaluate((path) => window.api.readThumbnail(path), saved)).toBeNull()
    await expect(recentList(page).getByTestId('thumbnail-placeholder')).toBeVisible()
    await expect(recentList(page).locator('img')).toHaveCount(0)
  } finally {
    await closeApp(second.app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('saving while quitting still updates the picture', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const saved = join(folder, 'Quit.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Quit')
    await answerSaveDialog(app, saved)
    // The unsaved prompt's Save.
    await answerMessageBoxes(app, 0)
    const closed = app.waitForEvent('close')
    await app.evaluate(({ app }) => {
      setTimeout(() => {
        app.quit()
      }, 0)
    })
    await closed
    expect(readdirSync(join(userData, 'thumbnails'))).toHaveLength(1)
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

// Review Focus 3: a file that fails to open never joins the list.
test('a file that is not a project is not added to the recent list', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await answerMessageBoxes(app, 0)
    await answerOpenDialog(app, wrongFormat)
    await page.getByRole('button', { name: 'Open…' }).click()
    await expect.poll(async () => (await messageBoxes(app)).length).toBe(1)
    await expect(recentList(page)).toBeHidden()
    expect(await openRecentLabels(app)).toEqual({ enabled: false, labels: [] })
    expect((await page.evaluate(() => window.api.getSettings())).recent).toEqual([])
  } finally {
    await closeApp(app, userData)
  }
})

test('a missing file is dimmed with Remove, and Remove lasts after a relaunch', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const saved = join(folder, 'Gone soon.cmps')
  const first = await launchApp()
  const userData = first.userData
  try {
    const page = await first.app.firstWindow()
    await createArrangement(page, 'Gone soon')
    await answerSaveDialog(first.app, saved)
    await pressAccelerator(first.app, 'S')
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    await expect.poll(() => openRecentLabels(first.app)).toMatchObject({ labels: ['Gone soon'] })
  } finally {
    await closeApp(first.app)
  }
  rmSync(saved)

  const second = await launchApp({ userData })
  try {
    const page = await second.app.firstWindow()
    const list = recentList(page)
    await expect(list.getByRole('button', { name: /^Gone soon/ })).toBeVisible()
    await expect(list.getByRole('button', { name: 'Showcase ▶' })).toHaveCount(0)
    await list.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(list).toBeHidden()
    expect(await openRecentLabels(second.app)).toEqual({ enabled: false, labels: [] })
  } finally {
    await closeApp(second.app)
  }

  const third = await launchApp({ userData })
  try {
    const page = await third.app.firstWindow()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
    await expect(recentList(page)).toBeHidden()
  } finally {
    await closeApp(third.app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('× takes a file off the recent list and leaves the file alone', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    const list = recentList(page)
    for (const title of ['Kept', 'Dropped']) {
      await createArrangement(page, title)
      await answerSaveDialog(app, join(folder, `${title}.cmps`))
      await pressAccelerator(app, 'S')
      await expect(page.getByTestId('unsaved-dot')).toBeHidden()
      await page.getByRole('button', { name: 'Start', exact: true }).click()
      await expect(list.getByRole('button', { name: new RegExp(`^${title}`) })).toBeVisible()
    }
    await list.getByRole('button', { name: 'Remove “Dropped” from recent files' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await expect(list.getByRole('button', { name: /^Kept/ })).toBeVisible()
    await expect.poll(async () => (await openRecentLabels(app)).labels).toEqual(['Kept'])
    expect(readFileSync(join(folder, 'Dropped.cmps'), 'utf8')).toContain('"title": "Dropped"')
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('a file deleted while the app is open becomes missing when it fails to open', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const saved = join(folder, 'Deleted.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Deleted')
    await answerSaveDialog(app, saved)
    await pressAccelerator(app, 'S')
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    const list = recentList(page)
    await expect(list.getByRole('button', { name: 'Remove', exact: true })).toBeHidden()
    rmSync(saved)
    await answerMessageBoxes(app, 0)
    await list.getByRole('button', { name: /^Deleted/ }).click()
    await expect.poll(() => messageBoxes(app)).toHaveLength(1)
    await expect(list.getByRole('button', { name: 'Remove', exact: true })).toBeVisible()
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('a file removed from the recent list comes back when it is opened again', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const saved = join(folder, 'Back again.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await createArrangement(page, 'Back again')
    await answerSaveDialog(app, saved)
    await pressAccelerator(app, 'S')
    await expect(page.getByTestId('unsaved-dot')).toBeHidden()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    const list = recentList(page)
    // Only a missing file offers Remove, so it goes missing and comes back.
    const text = readFileSync(saved)
    rmSync(saved)
    await answerMessageBoxes(app, 0)
    await list.getByRole('button', { name: /^Back again/ }).click()
    await list.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(list).toBeHidden()
    writeFileSync(saved, text)
    await answerOpenDialog(app, saved)
    await page.getByRole('button', { name: 'Open…' }).click()
    await expect(page.getByRole('heading', { name: 'Back again' })).toBeVisible()
    await expect.poll(async () => (await openRecentLabels(app)).labels).toEqual(['Back again'])
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('each recent file keeps its own title', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'recent-e2e-'))
  const first = join(folder, 'AAA.cmps')
  const second = join(folder, 'BBB.cmps')
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    const dot = page.getByTestId('unsaved-dot')
    for (const [title, path] of [
      ['AAA', first],
      ['BBB', second],
    ] as const) {
      await createArrangement(page, title)
      await answerSaveDialog(app, path)
      await pressAccelerator(app, 'S')
      await expect(dot).toBeHidden()
      await page.getByRole('button', { name: 'Start', exact: true }).click()
    }
    await answerOpenDialog(app, first)
    await page.getByRole('button', { name: 'Open…' }).click()
    await expect(page.getByRole('heading', { name: 'AAA' })).toBeVisible()
    // Straight from one file to the other, then to a new arrangement.
    await answerOpenDialog(app, second)
    await pressAccelerator(app, 'O')
    await expect(page.getByRole('heading', { name: 'BBB' })).toBeVisible()
    await expect.poll(async () => (await openRecentLabels(app)).labels).toEqual(['BBB', 'AAA'])
    await pressAccelerator(app, 'N')
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('CCC')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(page.getByRole('heading', { name: 'CCC' })).toBeVisible()
    await page.waitForTimeout(300)
    expect((await openRecentLabels(app)).labels).toEqual(['BBB', 'AAA'])
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})
