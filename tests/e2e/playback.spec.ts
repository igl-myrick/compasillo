import { expect, test, type Locator, type Page } from '@playwright/test'
import { closeApp, pressAccelerator } from './app-helpers'
import { launchApp } from './launch-app'

const newArrangement = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Playback')
  await dialog.getByRole('button', { name: 'Create' }).click()
}

/** Double-clicks at fractions of the note area. */
const place = async (page: Page, fx: number, fy: number): Promise<void> => {
  const host = page.getByTestId('editor-canvas')
  const box = await host.boundingBox()
  const raw = await host.getAttribute('data-note-area')
  if (!box || !raw) throw new Error('The canvas has no note area yet')
  const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
  await page.mouse.dblclick(box.x + x + w * fx, box.y + y + h * fy)
}

const stopsChanging = async (position: Locator): Promise<void> => {
  const before = await position.textContent()
  await position.page().waitForTimeout(400)
  expect(await position.textContent()).toBe(before)
}

test('Space plays and pauses, and Home goes back to the start', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const position = page.getByTestId('position')
    const play = page.getByRole('button', { name: 'Play', exact: true })
    const pause = page.getByRole('button', { name: 'Pause', exact: true })
    await expect(position).toHaveText('1 · 1 · 1')
    await expect(play).toBeDisabled()

    await place(page, 0.4, 0.7)
    // Later in the piece, so there's time to look while it plays.
    await place(page, 0.6, 0.1)
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-note-count', '2')

    await page.keyboard.press('Space')
    await expect(pause).toBeVisible()
    await expect(position).not.toHaveText('1 · 1 · 1')
    await page.keyboard.press('Space')
    await expect(play).toBeVisible()
    await stopsChanging(position)
    await page.keyboard.press('Home')
    await expect(position).toHaveText('1 · 1 · 1')

    // A button clicked with the mouse doesn't keep Space.
    await page
      .getByRole('radio', { name: 'Falling' })
      .or(page.getByRole('button', { name: 'Falling' }))
      .first()
      .click()
    await page.keyboard.press('Space')
    await expect(pause).toBeVisible()
    await page.keyboard.press('Space')
    await expect(play).toBeVisible()

    // One reached with the keyboard does.
    const undo = page.getByRole('button', { name: 'Undo' })
    for (let i = 0; i < 60; i++) {
      if (await undo.evaluate((el) => el === document.activeElement)) break
      await page.keyboard.press('Tab')
    }
    await expect(undo).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-note-count', '1')
    await expect(play).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('Go to Measure moves the playhead, and the view follows while playing', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const position = page.getByTestId('position')
    const pause = page.getByRole('button', { name: 'Pause', exact: true })

    await pressAccelerator(app, 'G')
    const dialog = page.getByRole('dialog', { name: 'Go to measure' })
    const field = dialog.getByRole('textbox', { name: 'Measure' })
    await expect(field).toBeFocused()
    await field.fill('999')
    await expect(dialog.getByText(/^Measures 1–\d+$/)).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Go', exact: true })).toBeDisabled()
    await field.fill('5')
    await field.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(position).toHaveText('5 · 1 · 1')
    await expect(host).toHaveAttribute('data-playhead', '7680')

    // A note a little after measure 5, so it plays from there.
    await place(page, 0.5, 0.1)
    const number = async (name: string): Promise<number> =>
      Number(await host.getAttribute(`data-${name}`))
    for (const orientation of ['falling', 'roll']) {
      if (orientation === 'roll') await pressAccelerator(app, 'F', true)
      await expect(host).toHaveAttribute('data-orientation', orientation)
      const area = await host.boundingBox()
      if (!area) throw new Error('no canvas')
      await page.mouse.move(area.x + area.width / 2, area.y + area.height / 3)
      const before = await number('playhead')
      await page.keyboard.press('Space')
      await expect(pause).toBeVisible()
      await page.waitForTimeout(500)
      await page.keyboard.press('Space')
      await expect(pause).toBeHidden()
      const playhead = await number('playhead')
      const scroll = await number('scroll')
      expect(playhead).toBeGreaterThan(before)
      expect(playhead).toBeGreaterThanOrEqual(scroll)
      if (orientation === 'falling') expect(playhead).toBeCloseTo(scroll, 3)
      expect((playhead - scroll) * (await number('zoom'))).toBeLessThan(area.width)
    }
  } finally {
    await closeApp(app, userData)
  }
})

test('a clicked button leaves Space to playback after the window regains focus', async () => {
  // The CI display has no window manager to make a window full screen.
  test.skip(process.platform === 'linux' && !!process.env['CI'], 'no window manager')
  const { app, userData } = await launchApp()
  const setFullScreen = (on: boolean) =>
    app.evaluate(({ BrowserWindow }, on) => {
      BrowserWindow.getAllWindows()[0]?.setFullScreen(on)
    }, on)
  const isFullScreen = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isFullScreen())
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    await place(page, 0.4, 0.7)
    await place(page, 0.6, 0.1)
    await page.getByRole('button', { name: 'Zoom in' }).click()
    const zoom = await page.getByTestId('editor-canvas').getAttribute('data-zoom')
    await setFullScreen(true)
    await expect.poll(isFullScreen).toBe(true)
    await page.waitForTimeout(300)
    await page.keyboard.press('Space')
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-zoom', zoom ?? '')
  } finally {
    await closeApp(app, userData)
  }
})
