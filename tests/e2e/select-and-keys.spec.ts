import { expect, test, type Page } from '@playwright/test'
import { closeApp, pressAccelerator } from './app-helpers'
import { launchApp } from './launch-app'

type Point = { x: number; y: number }

const newArrangement = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Keys')
  await dialog.getByRole('button', { name: 'Create' }).click()
}

/** The canvas and its note area, in page coordinates. */
const areas = async (page: Page) => {
  const host = page.getByTestId('editor-canvas')
  const box = await host.boundingBox()
  const raw = await host.getAttribute('data-note-area')
  if (!box || !raw) throw new Error('The canvas has no note area yet')
  const [x, y, width, height] = raw.split(',').map(Number) as [number, number, number, number]
  return { canvas: box, notes: { x: box.x + x, y: box.y + y, width, height } }
}

test('a box keeps the notes it started with when the wheel scrolls them away', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const { notes } = await areas(page)
    const at = (fx: number, fy: number): Point => ({
      x: notes.x + notes.width * fx,
      y: notes.y + notes.height * fy,
    })
    const scroll = async (): Promise<number> => Number(await host.getAttribute('data-scroll'))

    // One note near the start, and one a screen later.
    const spot = at(0.5, 0.6)
    await page.mouse.dblclick(spot.x, spot.y)
    await page.mouse.wheel(0, -notes.height)
    await expect.poll(scroll).toBeGreaterThan(0)
    await page.mouse.dblclick(spot.x, spot.y)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await page.mouse.wheel(0, notes.height * 3)
    await expect.poll(scroll).toBe(0)

    const from = at(0.2, 0.9)
    const to = at(0.8, 0.4)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 5 })
    await expect(host).toHaveAttribute('data-selection-count', '1')
    // The pointer stays still from here on.
    await page.mouse.wheel(0, -notes.height)
    await expect(host).toHaveAttribute('data-selection-count', '2')
    await page.mouse.up()
    await expect(host).toHaveAttribute('data-selection-count', '2')
  } finally {
    await closeApp(app, userData)
  }
})

test('the on-screen keyboard plays the key under the pointer in both views', async () => {
  const { app, userData } = await launchApp({ root: true })
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')

    const playTwoKeys = async (first: Point, second: Point, away: Point): Promise<void> => {
      await page.mouse.move(first.x, first.y)
      await page.mouse.down()
      await expect(host).toHaveAttribute('data-held-key', /^\d+$/)
      const pitch = await host.getAttribute('data-held-key')
      await page.mouse.move(second.x, second.y)
      await expect(host).toHaveAttribute('data-held-key', /^\d+$/)
      expect(await host.getAttribute('data-held-key')).not.toBe(pitch)
      await page.mouse.move(away.x, away.y)
      await expect(host).toHaveAttribute('data-held-key', '')
      await page.mouse.move(first.x, first.y)
      await expect(host).toHaveAttribute('data-held-key', pitch ?? '')
      await page.mouse.up()
      await expect(host).toHaveAttribute('data-held-key', '')
    }

    const falling = await areas(page)
    const row = falling.canvas.y + falling.canvas.height - 6
    const middle = falling.canvas.x + falling.canvas.width / 2
    await playTwoKeys(
      { x: middle, y: row },
      { x: middle + 80, y: row },
      { x: middle, y: falling.notes.y + 50 },
    )
    await expect(host).toHaveAttribute('data-audio-status', 'ready')

    await pressAccelerator(app, 'F', true)
    await expect(host).toHaveAttribute('data-orientation', 'roll')
    const roll = await areas(page)
    const left = roll.canvas.x + 6
    const center = roll.canvas.y + roll.canvas.height / 2
    await playTwoKeys(
      { x: left, y: center },
      { x: left, y: center + 80 },
      { x: roll.notes.x + 100, y: center },
    )
    await expect(host).toHaveAttribute('data-note-count', '0')
  } finally {
    await closeApp(app, userData)
  }
})
