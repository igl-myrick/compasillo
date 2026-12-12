import { expect, test, type Page } from '@playwright/test'
import { closeApp } from './app-helpers'
import { launchApp } from './launch-app'

const newArrangement = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Markers')
  await dialog.getByRole('button', { name: 'Create' }).click()
}

/**
 * Page coordinates of a measure's add tab in the falling view: it sits at the left
 * end of the downbeat line, 14px long (render/markers.ts).
 */
const tabPoint = async (page: Page, tick: number): Promise<{ x: number; y: number }> => {
  const host = page.getByTestId('editor-canvas')
  const box = await host.boundingBox()
  const raw = await host.getAttribute('data-note-area')
  const zoom = Number(await host.getAttribute('data-zoom'))
  const scroll = Number(await host.getAttribute('data-scroll'))
  if (!box || !raw) throw new Error('The canvas has no note area yet')
  const [x, y, , h] = raw.split(',').map(Number) as [number, number, number, number]
  return { x: box.x + x + 7, y: box.y + y + h - (tick - scroll) * zoom }
}

test('hovering a tab opens the tab popup; Esc closes it', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const p = await tabPoint(page, 1920)
    await page.mouse.move(p.x + 40, p.y - 40)
    await page.mouse.move(p.x, p.y)
    const popup = page.getByRole('dialog', { name: 'Measure 2' })
    await expect(popup).toBeVisible()
    for (const name of ['+ Tempo change', '+ Meter change', '+ Key change']) {
      await expect(popup.getByRole('button', { name })).toBeVisible()
    }
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
  } finally {
    await closeApp(app, userData)
  }
})
