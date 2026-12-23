import { expect, test, type Page } from '@playwright/test'
import { closeApp, pressAccelerator } from './app-helpers'
import { launchApp } from './launch-app'

const newArrangement = async (page: Page, title: string): Promise<void> => {
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill(title)
  await dialog.getByRole('button', { name: 'Create' }).click()
}

/** Page coordinates `fx`, `fy` of the way across and down the note area. */
const at = async (page: Page, fx: number, fy: number): Promise<{ x: number; y: number }> => {
  const host = page.getByTestId('editor-canvas')
  const box = await host.boundingBox()
  const raw = await host.getAttribute('data-note-area')
  if (!box || !raw) throw new Error('The canvas has no note area yet')
  const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
  return { x: box.x + x + w * fx, y: box.y + y + h * fy }
}

test('the Project drawer edits the title, one undo step each', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page, 'First')
    await page.getByRole('button', { name: 'Project', exact: true }).click()
    const drawer = page.getByRole('complementary', { name: 'Project' })
    const title = drawer.getByRole('textbox', { name: 'Title' })
    const topBar = page.getByRole('heading', { level: 1 })

    await title.fill('Second')
    await title.press('Enter')
    await expect(topBar).toHaveText('Second')
    await pressAccelerator(app, 'Z')
    await expect(topBar).toHaveText('First')
    await expect(title).toHaveValue('First')

    // A blank title is refused in place, and leaving the field brings the old one back.
    await title.fill('')
    await expect(drawer.getByText('Title required')).toBeVisible()
    await title.press('Tab')
    await expect(title).toHaveValue('First')

    // Passing over a measure's tab must not close the drawer on what's being typed.
    await title.fill('Third')
    const tab = await at(page, 0, 1)
    await page.mouse.move(tab.x + 60, tab.y - 60)
    await page.mouse.move(tab.x + 10, tab.y - 4)
    await expect(title).toHaveValue('Third')
    await expect(page.getByRole('dialog', { name: 'Measure 1' })).toBeHidden()
    // A press on the canvas leaves the field, which keeps the text.
    const empty = await at(page, 0.3, 0.3)
    await page.mouse.click(empty.x, empty.y)
    await expect(topBar).toHaveText('Third')
  } finally {
    await closeApp(app, userData)
  }
})

test('the Project drawer changes the keyboard, and says why it can’t', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page, 'Keys')
    const host = page.getByTestId('editor-canvas')
    await expect(host).toHaveAttribute('data-layout', '88')
    // The lowest key of 88, A0, isn't on a 61-key keyboard.
    const lowest = await at(page, 0.012, 0.8)
    await page.mouse.dblclick(lowest.x, lowest.y)
    await expect(host).toHaveAttribute('data-note-count', '1')
    const empty = await at(page, 0.3, 0.3)
    await page.mouse.click(empty.x, empty.y)
    await expect(host).toHaveAttribute('data-selection-count', '0')

    await page.getByRole('button', { name: 'Project', exact: true }).click()
    const drawer = page.getByRole('complementary', { name: 'Project' })
    const small = drawer.getByRole('radio', { name: '61 C2–C7' })
    await expect(small).toBeDisabled()
    await expect(drawer.getByText('1 note is outside 61 keys (measure 1).')).toBeVisible()
    await drawer.getByRole('button', { name: 'Select them' }).click()
    await expect(host).toHaveAttribute('data-selection-count', '1')

    await page.keyboard.press('Delete')
    await expect(host).toHaveAttribute('data-note-count', '0')
    await small.click()
    await expect(host).toHaveAttribute('data-layout', '61')

    const warning = drawer.getByText("Notes outside the soundfont's range may be silent.")
    await expect(warning).toBeHidden()
    await drawer.getByRole('radio', { name: '128 Extended' }).click()
    await expect(host).toHaveAttribute('data-layout', '128')
    await expect(warning).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})
