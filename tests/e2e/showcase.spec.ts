import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { answerOpenDialog, closeApp, messageBoxes, pressAccelerator } from './app-helpers'
import { launchApp } from './launch-app'

const newArrangement = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Showcase test')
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

const clickMenuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    Menu.getApplicationMenu()?.getMenuItemById(itemId)?.click({ triggeredByAccelerator: false })
  }, id)

const menuEnabled = (app: ElectronApplication, id: string) =>
  app.evaluate(
    ({ Menu }, itemId) => Menu.getApplicationMenu()?.getMenuItemById(itemId)?.enabled,
    id,
  )

const showcase = (page: Page) => page.getByTestId('showcase')
const number = async (page: Page, name: string): Promise<number> =>
  Number(await showcase(page).getAttribute(`data-${name}`))

test('opens waiting, plays with hidden controls, and leaves the Editor as it was', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    await place(page, 0.4, 0.7)
    const undo = page.getByRole('button', { name: 'Undo' })
    await undo.click()
    await expect(undo).toBeDisabled()
    await page.getByRole('button', { name: 'Redo' }).click()
    const editorPlayhead = page.getByTestId('editor-canvas')
    await expect(editorPlayhead).toHaveAttribute('data-playhead', '0')

    await page.getByRole('button', { name: 'Showcase' }).click()
    await expect(page.getByRole('button', { name: 'Editor' })).toBeVisible()
    await expect(showcase(page)).toHaveAttribute('data-playing', 'false')
    expect(await number(page, 'position')).toBeLessThan(0)
    expect(await menuEnabled(app, 'view.zoomIn')).toBe(false)
    expect(await menuEnabled(app, 'view.showcase')).toBe(false)

    await page.keyboard.press('Space')
    await expect(showcase(page)).toHaveAttribute('data-playing', 'true')
    await expect(showcase(page)).toHaveAttribute('data-controls', 'hidden')
    await page.mouse.move(300, 300)
    await page.mouse.move(320, 320)
    await expect(showcase(page)).toHaveAttribute('data-controls', 'shown')

    await page.keyboard.press('Escape')
    await expect(editorPlayhead).toHaveAttribute('data-playhead', '0')
    await expect(editorPlayhead).toHaveAttribute('data-note-count', '1')
    // Still the one edit: Showcase added none.
    await undo.click()
    await expect(undo).toBeDisabled()
  } finally {
    await closeApp(app, userData)
  }
})

test('starts from the current location, and Home reaches the real beginning', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    await place(page, 0.4, 0.7)
    await pressAccelerator(app, 'G')
    const dialog = page.getByRole('dialog', { name: 'Go to measure' })
    await dialog.getByRole('textbox', { name: 'Measure' }).fill('3')
    await dialog.getByRole('button', { name: 'Go', exact: true }).click()
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-playhead', '3840')

    await clickMenuItem(app, 'view.showcaseFromPlayhead')
    await expect(showcase(page)).toHaveAttribute('data-position', '3840')
    await expect(showcase(page)).toHaveAttribute('data-playing', 'false')
    await page.keyboard.press('Home')
    await expect.poll(() => number(page, 'position')).toBeLessThan(0)

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-playhead', '3840')
  } finally {
    await closeApp(app, userData)
  }
})

test('auto-play starts it at once, from either place', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'Settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await settings.getByRole('switch', { name: 'Auto-play when Showcase opens' }).click()
    await settings.getByRole('button', { name: 'Close' }).click()
    await newArrangement(page)
    await place(page, 0.4, 0.3)
    for (const id of ['view.showcase', 'view.showcaseFromPlayhead']) {
      await clickMenuItem(app, id)
      await expect(showcase(page)).toHaveAttribute('data-playing', 'true')
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('editor-canvas')).toBeVisible()
    }
  } finally {
    await closeApp(app, userData)
  }
})

test('scrubbing moves the picture, and playing to the end brings the controls back', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    await place(page, 0.4, 0.95)
    await clickMenuItem(app, 'view.showcase')
    const scrubber = page.getByRole('slider', { name: 'Position' })
    const box = await scrubber.boundingBox()
    if (!box) throw new Error('no scrubber')
    const start = await number(page, 'position')
    // Grabbed while playing: silent while held, and playing again once let go.
    await page.keyboard.press('Space')
    await expect(showcase(page)).toHaveAttribute('data-playing', 'true')
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2)
    // Hidden controls can't be clicked; a press right after the move would miss them.
    await expect(showcase(page)).toHaveAttribute('data-controls', 'shown')
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 4 })
    await expect(showcase(page)).toHaveAttribute('data-playing', 'false')
    expect(await number(page, 'position')).toBeGreaterThan(start)
    await page.mouse.up()
    await expect(showcase(page)).toHaveAttribute('data-playing', 'true')

    await expect(showcase(page)).toHaveAttribute('data-playing', 'false', { timeout: 10_000 })
    await expect(showcase(page)).toHaveAttribute('data-controls', 'shown')
    expect(await number(page, 'position')).toBeGreaterThan(480)
  } finally {
    await closeApp(app, userData)
  }
})

test('full screen: the button enters it, and Esc leaves it before Showcase', async () => {
  // The CI display has no window manager to make a window full screen (hand-tested).
  test.skip(process.platform === 'linux' && !!process.env['CI'], 'no window manager')
  const { app, userData } = await launchApp()
  const isFullScreen = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isFullScreen())
  const menuBar = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMenuBarVisible())
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    await place(page, 0.4, 0.7)
    await clickMenuItem(app, 'view.showcase')
    await page.getByRole('button', { name: 'Full screen' }).click()
    await expect.poll(isFullScreen).toBe(true)
    await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeAttached()
    if (process.platform !== 'darwin') await expect.poll(menuBar).toBe(false)
    // Entering it gives the window focus again; the clicked button must not take Space
    // or keep the controls up.
    await page.keyboard.press('Space')
    await expect(showcase(page)).toHaveAttribute('data-playing', 'true')
    await expect(showcase(page)).toHaveAttribute('data-controls', 'hidden')
    expect(await isFullScreen()).toBe(true)
    await page.keyboard.press('Space')
    await expect(showcase(page)).toHaveAttribute('data-playing', 'false')
    await page.keyboard.press('Escape')
    await expect.poll(isFullScreen).toBe(false)
    await expect(showcase(page)).toBeVisible()
    if (process.platform !== 'darwin') await expect.poll(menuBar).toBe(true)
    await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeAttached()
    // Leaving Showcase from full screen leaves both, even while macOS is still animating
    // into it.
    await page.getByRole('button', { name: 'Full screen', exact: true }).click()
    await expect.poll(isFullScreen).toBe(true)
    await page.mouse.move(200, 200)
    await page.getByRole('button', { name: 'Editor' }).click()
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await expect.poll(isFullScreen).toBe(false)
    if (process.platform !== 'darwin') await expect.poll(menuBar).toBe(true)
  } finally {
    await closeApp(app, userData)
  }
})

/** Two measures for both hands, with a tempo and a key change between them. Two seconds long. */
const TWO_MEASURES = {
  format: 'compasillo-project',
  schemaVersion: 1,
  title: 'From start to finish',
  composer: 'Traditional',
  layout: 88,
  tempoChanges: [
    { tick: 0, bpm: 240 },
    { tick: 1920, bpm: 200 },
  ],
  meterChanges: [{ tick: 0, numerator: 4, denominator: 4 }],
  keyChanges: [
    { tick: 0, tonic: 'C', mode: 'major' },
    { tick: 1920, tonic: 'Ab', mode: 'major' },
  ],
  showcase: {
    background: 'dusk',
    noteNames: false,
    titleCard: false,
    guideLines: true,
    handBars: false,
    effect: 'none',
    fallSeconds: 1,
  },
  tracks: [
    {
      id: 't',
      name: 'Piano',
      notes: [
        { pitch: 48, startTick: 0, durationTicks: 1920, hand: 'left' },
        { pitch: 64, startTick: 0, durationTicks: 960, hand: 'right' },
        { pitch: 67, startTick: 960, durationTicks: 960, hand: 'right' },
        { pitch: 44, startTick: 1920, durationTicks: 1920, hand: 'left' },
        { pitch: 63, startTick: 1920, durationTicks: 1920, hand: 'right' },
      ].map((n, i) => ({ ...n, id: `n${String(i)}`, velocity: 80 })),
    },
  ],
}

// Slice 6's "done": a saved arrangement plays from its title card to its end with nothing
// on screen but the picture.
test('a recent file plays from the title card to the end, with the controls hidden', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'showcase-e2e-'))
  const file = join(folder, 'Whole.cmps')
  writeFileSync(file, JSON.stringify(TWO_MEASURES))
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await answerOpenDialog(app, file)
    await page.getByRole('button', { name: 'Open…' }).click()
    await page.getByRole('button', { name: 'Look', exact: true }).click()
    const drawer = page.getByRole('complementary', { name: 'Look' })
    await drawer.getByRole('switch', { name: 'Title card' }).click()
    await drawer.getByRole('switch', { name: 'Note names' }).click()
    await drawer.getByRole('radio', { name: 'Key glow' }).click()
    const dot = page.getByTestId('unsaved-dot')
    await expect(dot).toBeVisible()
    await clickMenuItem(app, 'file.save')
    await expect(dot).toBeHidden()
    await page.getByRole('button', { name: 'Start', exact: true }).click()

    const recent = page.getByRole('region', { name: 'Recent' })
    await recent.getByRole('button', { name: 'Showcase ▶' }).click()
    await expect(showcase(page)).toHaveAttribute('data-playing', 'false')
    await page.keyboard.press('Space')
    // Watched from inside the page until it stops by itself.
    const seen = await showcase(page).evaluate(
      (screen) =>
        new Promise<{ position: number; hidden: boolean }[]>((resolve) => {
          const samples: { position: number; hidden: boolean }[] = []
          let started = false
          const timer = setInterval(() => {
            const { position, playing, controls } = screen.dataset
            if (playing === 'true') {
              started = true
              samples.push({ position: Number(position), hidden: controls === 'hidden' })
            } else if (started) {
              clearInterval(timer)
              resolve(samples)
            }
          }, 50)
        }),
    )
    const positions = seen.map((s) => s.position)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    // Once hidden, they stay hidden: during the card, the music and the empty ending.
    const hidden = seen.slice(seen.findIndex((s) => s.hidden))
    expect(hidden.every((s) => s.hidden)).toBe(true)
    const leadIn = -1920
    const lastNoteEnd = 3840
    const hiddenBetween = (from: number, to: number) =>
      hidden.some((s) => s.position >= from && s.position < to)
    expect(hiddenBetween(-Infinity, leadIn)).toBe(true)
    expect(hiddenBetween(960, 2880)).toBe(true)
    expect(hiddenBetween(lastNoteEnd, Infinity)).toBe(true)
    await expect(showcase(page)).toHaveAttribute('data-controls', 'shown')

    // Nothing changed, so leaving asks nothing.
    await page.keyboard.press('Escape')
    await expect(recent).toBeVisible()
    expect(await messageBoxes(app)).toEqual([])
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})
