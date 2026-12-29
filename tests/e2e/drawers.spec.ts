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

    // Esc drops the typed text and closes the drawer.
    await title.fill('Dropped')
    await title.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(topBar).toHaveText('First')
    await page.getByRole('button', { name: 'Project', exact: true }).click()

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

test('the Look drawer sets hand colors, one undo step each', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page, 'Colors')
    await page.getByRole('button', { name: 'Look', exact: true }).click()
    const drawer = page.getByRole('complementary', { name: 'Look' })
    const left = drawer.getByRole('button', { name: 'Left hand color' })
    const right = drawer.getByRole('button', { name: 'Right hand color' })
    const LEFT = 'rgb(244, 162, 89)'
    const RIGHT = 'rgb(69, 211, 196)'
    await expect(left).toHaveCSS('background-color', LEFT)

    // A preset.
    await left.click()
    const picker = page.getByRole('dialog', { name: 'Left hand color' })
    // The arrow keys belong to the color at once, not to the selected notes.
    await expect(picker.getByRole('slider', { name: 'Saturation and brightness' })).toBeFocused()
    await picker.getByRole('button', { name: '#5b8cff' }).click()
    await expect(left).toHaveCSS('background-color', 'rgb(91, 140, 255)')
    await pressAccelerator(app, 'Z')
    await expect(left).toHaveCSS('background-color', LEFT)

    // A drag on the square previews live and is one step when it ends.
    const square = picker.getByRole('slider', { name: 'Saturation and brightness' })
    const box = await square.boundingBox()
    if (!box) throw new Error('No square')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 1, box.y + 20, { steps: 4 })
    // Past the corner: clamped to white.
    await page.mouse.move(box.x - 30, box.y - 30, { steps: 4 })
    await expect(left).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await page.mouse.up()
    await expect(left).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await pressAccelerator(app, 'Z')
    await expect(left).toHaveCSS('background-color', LEFT)

    // The hex field, then Default.
    const hex = picker.getByRole('textbox', { name: 'Hex' })
    await hex.fill('f00')
    await hex.press('Enter')
    await expect(left).toHaveCSS('background-color', 'rgb(255, 0, 0)')
    await picker.getByRole('button', { name: 'Default' }).click()
    await expect(left).toHaveCSS('background-color', LEFT)

    // Esc in the middle of a drag goes back to the color before it.
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 5, box.y + 20, { steps: 4 })
    await expect(left).not.toHaveCSS('background-color', LEFT)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect(picker).toBeHidden()
    await expect(left).toHaveCSS('background-color', LEFT)
    await left.click()

    // Arrow keys: a held key is one step, made when it's released.
    await square.focus()
    await page.keyboard.down('ArrowDown')
    await page.keyboard.down('ArrowDown')
    await page.keyboard.up('ArrowDown')
    await expect(left).not.toHaveCSS('background-color', LEFT)
    await pressAccelerator(app, 'Z')
    await expect(left).toHaveCSS('background-color', LEFT)

    // Esc closes the picker, then the drawer. A second click on the swatch closes it too.
    await page.keyboard.press('Escape')
    await expect(picker).toBeHidden()
    await expect(drawer).toBeVisible()
    await left.click()
    await expect(picker).toBeVisible()
    await left.click()
    await expect(picker).toBeHidden()

    // Reset is one undo step for both hands.
    await left.click()
    await picker.getByRole('button', { name: '#ffd166' }).click()
    await right.click()
    await page
      .getByRole('dialog', { name: 'Right hand color' })
      .getByRole('button', { name: '#ff6fb1' })
      .click()
    await drawer.getByRole('button', { name: 'Reset to defaults' }).click()
    await expect(left).toHaveCSS('background-color', LEFT)
    await expect(right).toHaveCSS('background-color', RIGHT)
    await pressAccelerator(app, 'Z')
    await expect(left).toHaveCSS('background-color', 'rgb(255, 209, 102)')
    await expect(right).toHaveCSS('background-color', 'rgb(255, 111, 177)')
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('the Look drawer sets how Showcase looks, and previews it', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page, 'Looks')
    const undo = page.getByRole('button', { name: 'Undo' })
    const undoAll = async (steps: number): Promise<void> => {
      for (let i = 0; i < steps; i++) await undo.click()
      await expect(undo).toBeDisabled()
    }
    await page.getByRole('button', { name: 'Look', exact: true }).click()
    const drawer = page.getByRole('complementary', { name: 'Look' })
    const background = drawer.getByRole('radiogroup', { name: 'Background' })
    const midnight = background.getByRole('radio', { name: 'Midnight' })
    const ember = background.getByRole('radio', { name: 'Ember' })
    const noteNames = drawer.getByRole('switch', { name: 'Note names' })
    const effect = drawer.getByRole('radiogroup', { name: 'Effect' })
    await expect(midnight).toBeChecked()
    await expect(drawer.getByRole('switch', { name: 'Guide lines' })).toBeChecked()

    // One undo step each.
    await ember.click()
    await noteNames.click()
    await effect.getByRole('radio', { name: 'Key glow' }).click()
    await expect(ember).toBeChecked()
    await expect(page.getByTestId('unsaved-dot')).toBeVisible()
    await undoAll(3)
    await expect(midnight).toBeChecked()
    await expect(noteNames).not.toBeChecked()
    await expect(effect.getByRole('radio', { name: 'None' })).toBeChecked()

    // A drag shows its speed as it goes, and is one step when it ends.
    const slider = drawer.getByRole('slider', { name: 'Fall speed' })
    const readout = (seconds: string) => drawer.getByText(`Notes take ${seconds} s to fall`)
    await expect(readout('3')).toBeVisible()
    await slider.scrollIntoViewIfNeeded()
    const box = await slider.boundingBox()
    if (!box) throw new Error('No slider')
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.75, y, { steps: 4 })
    await page.mouse.move(box.x + box.width + 20, y, { steps: 4 })
    await expect(readout('10')).toBeVisible()
    await expect(undo).toBeDisabled()
    await page.mouse.up()
    await expect(undo).toBeEnabled()
    await undoAll(1)
    await expect(readout('3')).toBeVisible()

    // Arrow keys move the slider and not the selected note.
    await page.keyboard.press('Escape')
    const spot = await at(page, 0.4, 0.5)
    await page.mouse.dblclick(spot.x, spot.y)
    await page.getByRole('button', { name: 'Look', exact: true }).click()
    await slider.focus()
    await page.keyboard.press('ArrowRight')
    await expect(readout('3.5')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(readout('4')).toBeVisible()
    // Held down, it's one step, made when it's released.
    await page.keyboard.down('ArrowLeft')
    await page.keyboard.down('ArrowLeft')
    await page.keyboard.down('ArrowLeft')
    await page.keyboard.up('ArrowLeft')
    await expect(readout('2.5')).toBeVisible()
    // The note, and three steps of the slider.
    await undoAll(4)

    await ember.click()
    await drawer.getByRole('button', { name: 'Preview in Showcase' }).click()
    await expect(page.getByTestId('showcase')).toHaveAttribute('data-background', 'ember')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('editor-canvas')).toBeVisible()
    await undoAll(1)
  } finally {
    await closeApp(app, userData)
  }
})
