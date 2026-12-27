import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { answerMessageBoxes, closeApp, pressAccelerator } from './app-helpers'
import { launchApp } from './launch-app'

const menuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId)
    return { enabled: item?.enabled }
  }, id)

test('slice smoke: create notes, select, delete and undo in both views', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Notes')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const hint = page.getByText('Double-click to place your first note.')
    await expect(hint).toBeVisible()

    const counts = async (notes: number, selected: number): Promise<void> => {
      await expect(host).toHaveAttribute('data-note-count', String(notes))
      await expect(host).toHaveAttribute('data-selection-count', String(selected))
    }
    // Page coordinates of a fraction of the note area, read from the host.
    const at = async (fx: number, fy: number): Promise<{ x: number; y: number }> => {
      const box = await host.boundingBox()
      const raw = await host.getAttribute('data-note-area')
      if (!box || !raw) throw new Error('The canvas has no note area yet')
      const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
      return { x: box.x + x + w * fx, y: box.y + y + h * fy }
    }
    const doubleClick = async (fx: number, fy: number): Promise<void> => {
      const p = await at(fx, fy)
      await page.mouse.dblclick(p.x, p.y)
    }

    // Place two notes.
    await doubleClick(0.4, 0.5)
    await counts(1, 1)
    await expect(hint).toBeHidden()
    await doubleClick(0.6, 0.5)
    await counts(2, 1)
    await pressAccelerator(app, 'A')
    await counts(2, 2)

    // Delete and undo/redo.
    await page.keyboard.press('Delete')
    await counts(0, 0)
    await expect(hint).toBeVisible()
    await pressAccelerator(app, 'Z')
    await counts(2, 2)
    await pressAccelerator(app, 'Z', true)
    await counts(0, 0)
    await pressAccelerator(app, 'Z')
    await counts(2, 2)

    // Click empty space, then box select both notes.
    const empty = await at(0.2, 0.2)
    await page.mouse.click(empty.x, empty.y)
    await counts(2, 0)
    const from = await at(0.2, 0.2)
    const to = await at(0.8, 0.8)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 8 })
    await page.mouse.up()
    await counts(2, 2)

    // The same in the piano roll.
    await pressAccelerator(app, 'F', true)
    await expect(host).toHaveAttribute('data-orientation', 'roll')
    await doubleClick(0.5, 0.2)
    await counts(3, 1)
    await pressAccelerator(app, 'Z')
    // The double-click's first click had cleared the selection, so undo restores none.
    await counts(2, 0)
    await pressAccelerator(app, 'A')
    await counts(2, 2)

    // The menu follows.
    // Undo and Redo stay enabled in the menu for text fields, so Delete shows the state.
    await expect.poll(() => menuItem(app, 'edit.delete')).toMatchObject({ enabled: true })
    // The arrangement was never saved, so leaving asks first.
    await answerMessageBoxes(app, 1)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
    await expect.poll(() => menuItem(app, 'edit.delete')).toMatchObject({ enabled: false })
  } finally {
    await closeApp(app, userData)
  }
})

test('dragging a note sideways moves it to another key', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Drag')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    const start = { x: box.x + x + w * 0.5, y: box.y + y + h * 0.5 }
    await page.mouse.dblclick(start.x, start.y)
    await expect(host).toHaveAttribute('data-note-count', '1')
    const before = await host.getAttribute('data-note-pitches')
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 40, start.y, { steps: 8 })
    await page.mouse.up()
    await expect(host).toHaveAttribute('data-note-count', '1')
    await expect.poll(() => host.getAttribute('data-note-pitches')).not.toBe(before)
  } finally {
    await closeApp(app, userData)
  }
})

test('arrows nudge the selection, Shift+digits and G drive the grid, overlaps are refused', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Nudge')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    const place = async (fy: number): Promise<void> => {
      await page.mouse.dblclick(box.x + x + w * 0.5, box.y + y + h * fy)
    }
    const start = async (): Promise<number> =>
      Number(await host.getAttribute('data-selection-start'))

    // The bar's Grid control reads the choice, and a nudge moves one grid value.
    await place(0.3)
    await expect(host).toHaveAttribute('data-selection-count', '1')
    const first = await start()
    await page.keyboard.press('ArrowUp')
    await expect(host).toHaveAttribute('data-selection-start', String(first + 240))
    await page.keyboard.press('ArrowDown')
    await expect(host).toHaveAttribute('data-selection-start', String(first))

    await page.keyboard.press('Shift+Digit5')
    await expect(page.getByRole('button', { name: 'Grid: Quarter', exact: true })).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Shift+Digit3')
    await expect(
      page.getByRole('button', { name: 'Grid: Quarter triplet', exact: true }),
    ).toBeVisible()
    const snap = page.getByRole('button', { name: 'Snap to grid' })
    await expect(snap).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('KeyG')
    await expect(snap).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('KeyG')
    await expect(snap).toHaveAttribute('aria-pressed', 'true')

    // Move the second note toward the first until the move is refused.
    await place(0.7)
    await expect(host).toHaveAttribute('data-note-count', '2')
    const second = await start()
    const arrow = second > first ? 'ArrowDown' : 'ArrowUp'
    let before = second
    for (let i = 0; i < 120; i++) {
      await page.keyboard.press(arrow)
      // A refused move leaves the start where it was.
      await page.waitForTimeout(40)
      const now = await start()
      if (now === before) break
      before = now
    }
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(page.getByText(/Would overlap another/)).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('the Grid selector hands focus back to the editor after a mouse choice only', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Focus')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    await page.mouse.dblclick(box.x + x + w * 0.5, box.y + y + h * 0.5)
    await expect(host).toHaveAttribute('data-selection-count', '1')
    const first = Number(await host.getAttribute('data-selection-start'))

    // A mouse choice: the next arrow nudges the note instead of reopening the list.
    await page.getByRole('button', { name: /^Grid:/ }).click()
    const list = page.getByRole('listbox')
    await expect(list).toBeVisible()
    await list.getByRole('option', { name: 'Quarter', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Grid: Quarter', exact: true })).toBeVisible()
    await page.keyboard.press('ArrowUp')
    await expect(list).toBeHidden()
    await expect(host).not.toHaveAttribute('data-selection-start', String(first))

    // A keyboard choice keeps focus on the control.
    const button = page.getByRole('button', { name: /^Grid:/ })
    await button.focus()
    await page.keyboard.press('ArrowDown')
    await expect(list).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(list).toBeHidden()
    await expect(button).toBeFocused()
  } finally {
    await closeApp(app, userData)
  }
})

test('copy and paste at the insertion point, and duplicate', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Clipboard')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    const click = async (fy: number, double: boolean): Promise<void> => {
      const at = { x: box.x + x + w * 0.5, y: box.y + y + h * fy }
      if (double) await page.mouse.dblclick(at.x, at.y)
      else await page.mouse.click(at.x, at.y)
    }

    await click(0.3, true)
    await expect(host).toHaveAttribute('data-note-count', '1')
    await pressAccelerator(app, 'C')
    // A click on empty space sets the insertion point there and deselects.
    await click(0.7, false)
    await expect(host).toHaveAttribute('data-selection-count', '0')
    const spot = await host.getAttribute('data-insertion')
    expect(spot).toMatch(/^\d+,\d+$/)
    // Clicking a note drops the outline, so a paste would land on that note: refused.
    await click(0.3, false)
    await expect(host).toHaveAttribute('data-selection-count', '1')
    await expect(host).toHaveAttribute('data-insertion', '')
    await pressAccelerator(app, 'V')
    await page.waitForTimeout(200)
    await expect(host).toHaveAttribute('data-note-count', '1')
    // Back to an empty spot: the paste goes there, and the outline hides behind it.
    await click(0.7, false)
    await expect(host).toHaveAttribute('data-insertion', spot ?? '')
    await pressAccelerator(app, 'V')
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(host).toHaveAttribute('data-selection-count', '1')
    await expect(host).toHaveAttribute('data-insertion', '')
    await pressAccelerator(app, 'Z')
    await expect(host).toHaveAttribute('data-insertion', spot ?? '')
    await pressAccelerator(app, 'V')
    await expect(host).toHaveAttribute('data-note-count', '2')
    await pressAccelerator(app, 'D')
    await expect(host).toHaveAttribute('data-note-count', '3')
  } finally {
    await closeApp(app, userData)
  }
})

test('the selection strip shows velocity and length, edits velocity, and says mixed', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Strip')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    const place = async (fy: number): Promise<void> => {
      await page.mouse.dblclick(box.x + x + w * 0.5, box.y + y + h * fy)
    }
    const velocity = page.getByRole('textbox', { name: 'Velocity' })
    const length = page.getByTestId('selection-length')

    await place(0.5)
    await expect(host).toHaveAttribute('data-selection-count', '1')
    await expect(velocity).toHaveValue('80')
    await expect(length).toHaveText('quarter')

    await velocity.fill('100')
    await velocity.press('Enter')
    await expect(velocity).toHaveValue('100')
    await pressAccelerator(app, 'Z')
    await expect(velocity).toHaveValue('80')

    // Two notes with different velocities read "mixed".
    await velocity.fill('100')
    await velocity.press('Enter')
    await place(0.8)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await pressAccelerator(app, 'A')
    await expect(host).toHaveAttribute('data-selection-count', '2')
    await expect(velocity).toHaveValue('mixed')
  } finally {
    await closeApp(app, userData)
  }
})

test('a typed velocity is applied once when the canvas is clicked instead of Enter', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Strip click')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    const at = (fy: number) => ({ x: box.x + x + w * 0.5, y: box.y + y + h * fy })
    const velocity = page.getByRole('textbox', { name: 'Velocity' })

    await page.mouse.dblclick(at(0.5).x, at(0.5).y)
    await expect(velocity).toHaveValue('80')
    await velocity.fill('100')
    // Clicking empty canvas deselects; the typed value must not be lost.
    await page.mouse.click(at(0.9).x, at(0.9).y)
    await expect(host).toHaveAttribute('data-selection-count', '0')
    await page.mouse.click(at(0.5).x, at(0.5).y)
    await expect(velocity).toHaveValue('100')
    // One undo step, not two.
    await pressAccelerator(app, 'Z')
    await expect(velocity).toHaveValue('80')
  } finally {
    await closeApp(app, userData)
  }
})

/** Opens a new arrangement and returns the canvas host and its note-area center. */
const openEditor = async (app: ElectronApplication, title: string) => {
  const page = await app.firstWindow()
  await page.getByRole('button', { name: 'New arrangement' }).click()
  const dialog = page.getByRole('dialog', { name: 'New arrangement' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill(title)
  await dialog.getByRole('button', { name: 'Create' }).click()
  const host = page.getByTestId('editor-canvas')
  const box = await host.boundingBox()
  const raw = await host.getAttribute('data-note-area')
  if (!box || !raw) throw new Error('The canvas has no note area yet')
  const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
  return { page, host, center: { x: box.x + x + w * 0.5, y: box.y + y + h * 0.5 } }
}

const audioMenuItem = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById('playback.audition')
    return { enabled: item?.enabled, checked: item?.checked }
  })

test('the first edit starts audio, and Preview Note Audio toggles', async () => {
  const errors: string[] = []
  const { app, userData } = await launchApp({ root: true })
  try {
    const { page, host, center } = await openEditor(app, 'Audio')
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text())
    })
    await expect(host).toHaveAttribute('data-audio-status', 'idle')
    await page.mouse.dblclick(center.x, center.y)
    await expect(host).toHaveAttribute('data-note-count', '1')
    await expect(host).toHaveAttribute('data-audio-status', 'ready', { timeout: 10_000 })
    // Now audio is ready, placing a note auditions it, so the synth decodes its SF3
    // samples (WebAssembly). Decoding has no visible signal; give it a moment to log.
    await page.mouse.dblclick(center.x - 80, center.y)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await page.waitForTimeout(1500)

    await expect.poll(() => audioMenuItem(app)).toMatchObject({ enabled: true, checked: true })
    await app.evaluate(({ Menu }) => {
      const item = Menu.getApplicationMenu()?.getMenuItemById('playback.audition')
      if (!item) throw new Error('No Preview Note Audio item')
      // Electron types MenuItem.click as a bare Function.
      const click = item.click as () => void
      click()
    })
    await expect.poll(() => audioMenuItem(app)).toMatchObject({ checked: false })
    // Placing another note rebuilds the menu from the renderer's state: still off.
    await page.mouse.dblclick(center.x + 80, center.y)
    await expect(host).toHaveAttribute('data-note-count', '3')
    await expect.poll(() => audioMenuItem(app)).toMatchObject({ checked: false })
    // The SF3 decoder (WebAssembly) must not be blocked by the CSP.
    expect(errors.filter((e) => /Vorbis|WebAssembly|Content Security/.test(e))).toEqual([])
  } finally {
    await closeApp(app, userData)
  }
})

test('a missing built-in soundfont leaves auditions silent and editing working', async () => {
  const emptyDir = mkdtempSync(join(tmpdir(), 'soundfont-missing-'))
  const { app, userData } = await launchApp({ root: true, args: [`--soundfont-dir=${emptyDir}`] })
  try {
    const { page, host, center } = await openEditor(app, 'No sound')
    await page.mouse.dblclick(center.x, center.y)
    await expect(host).toHaveAttribute('data-note-count', '1')
    await expect(host).toHaveAttribute('data-audio-status', 'missing', { timeout: 10_000 })
    await page.mouse.dblclick(center.x + 80, center.y)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await page.mouse.click(center.x, center.y)
    await expect(host).toHaveAttribute('data-selection-count', '1')
  } finally {
    await closeApp(app, userData)
    rmSync(emptyDir, { recursive: true, force: true })
  }
})

test('the digit keys and a resize set the new-note length, and the grid leaves it alone', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Sticky')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [, areaY, , areaH] = raw.split(',').map(Number) as [number, number, number, number]
    const zoom = Number(await host.getAttribute('data-zoom'))
    const scroll = Number(await host.getAttribute('data-scroll'))
    // Falling view: time runs up from the note area's bottom edge.
    const yAt = (tick: number): number => box.y + areaY + areaH - (tick - scroll) * zoom
    const bar = page.getByTestId('new-note-length')
    const length = page.getByTestId('selection-length')
    const dragEnd = async (fromTick: number, toTick: number): Promise<void> => {
      await page.mouse.move(center.x, yAt(fromTick) + 2)
      await page.mouse.down()
      await page.mouse.move(center.x, yAt(toTick) - 2, { steps: 8 })
      await page.mouse.up()
    }

    // 1. A quarter to start; the digit 4 makes it an eighth.
    await expect(bar).toHaveText('New notes: quarter')
    await page.keyboard.press('Digit4')
    await expect(bar).toHaveText('New notes: eighth')
    await page.mouse.dblclick(center.x, center.y)
    await expect(length).toHaveText('eighth')
    const start = Number(await host.getAttribute('data-selection-start'))

    // 2. Resizing a note to a quarter makes new notes a quarter long.
    await dragEnd(start + 240, start + 480)
    await expect(length).toHaveText('quarter')
    await expect(bar).toHaveText('New notes: quarter')

    // 3. A double-click elsewhere places a quarter note.
    await page.mouse.dblclick(center.x - 60, center.y)
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(length).toHaveText('quarter')

    // 4. Picking a grid value leaves it alone; the digit 4 sets it again.
    await page.keyboard.press('Shift+Digit5')
    await expect(page.getByRole('button', { name: 'Grid: Quarter', exact: true })).toBeVisible()
    await expect(bar).toHaveText('New notes: quarter')
    await page.keyboard.press('Shift+Digit4')
    await page.keyboard.press('Digit4')
    await expect(bar).toHaveText('New notes: eighth')

    // 5. A refused resize leaves it alone: an eighth right after the quarter blocks it.
    // The selection strip floats above the selected note; clear it so it covers nothing.
    await page.keyboard.press('Escape')
    await expect(host).toHaveAttribute('data-selection-count', '0')
    await page.mouse.dblclick(center.x, yAt(start + 600))
    await expect(host).toHaveAttribute('data-note-count', '3')
    // Grab note 1's end at the seam with note 3, and check the refusal really shows.
    await page.mouse.move(center.x, yAt(start + 480) + 2)
    await page.mouse.down()
    await page.mouse.move(center.x, yAt(start + 720) - 2, { steps: 8 })
    await expect(page.getByText(/Would overlap another/)).toBeVisible()
    await page.mouse.up()
    await expect(host).toHaveAttribute('data-note-count', '3')
    // Note 1 was the one grabbed, and it kept its place and length.
    await expect(host).toHaveAttribute('data-selection-start', String(start))
    await expect(length).toHaveText('quarter')
    await expect(bar).toHaveText('New notes: eighth')
  } finally {
    await closeApp(app, userData)
  }
})

test('the active hand, Alt+double-click and Set Hand', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Hands')
    const hands = page.getByRole('radiogroup', { name: 'Active hand' })
    await expect(hands.getByRole('radio', { name: 'Right hand' })).toBeChecked()

    // E makes the left hand active; a double-click places a left-hand note.
    await page.keyboard.press('e')
    await expect(hands.getByRole('radio', { name: 'Left hand' })).toBeChecked()
    await page.mouse.dblclick(center.x, center.y)
    await expect(host).toHaveAttribute('data-note-count', '1')
    await expect(host).toHaveAttribute('data-selection-hand', 'left')

    // Alt+double-click places with the other hand.
    await page.keyboard.down('Alt')
    await page.mouse.dblclick(center.x + 120, center.y)
    await page.keyboard.up('Alt')
    await expect(host).toHaveAttribute('data-note-count', '2')
    await expect(host).toHaveAttribute('data-selection-hand', 'right')

    // Set Hand on both notes.
    await pressAccelerator(app, 'A')
    await expect(host).toHaveAttribute('data-selection-hand', 'mixed')
    await page.keyboard.press('Shift+R')
    await expect(host).toHaveAttribute('data-selection-hand', 'right')
    await page.keyboard.press('Shift+T')
    await expect(host).toHaveAttribute('data-selection-hand', 'left')
    await page.keyboard.press('Shift+Y')
    await expect(host).toHaveAttribute('data-selection-hand', 'unassigned')
    await pressAccelerator(app, 'Z')
    await expect(host).toHaveAttribute('data-selection-hand', 'left')

    // T flips the active hand; the L | R control sets it too.
    await page.keyboard.press('t')
    await expect(hands.getByRole('radio', { name: 'Right hand' })).toBeChecked()
    await hands.getByRole('radio', { name: 'Left hand' }).click()
    await expect(hands.getByRole('radio', { name: 'Left hand' })).toBeChecked()
  } finally {
    await closeApp(app, userData)
  }
})

test('hand buttons in the strip, and Split by pitch with Enter, undo and a keyboard key', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host } = await openEditor(app, 'Split')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [ax, ay, aw, ah] = raw.split(',').map(Number) as [number, number, number, number]
    // A low and a high note, either side of middle C on the 88-key layout.
    await page.mouse.dblclick(box.x + ax + aw * 0.2, box.y + ay + ah * 0.5)
    await page.mouse.dblclick(box.x + ax + aw * 0.8, box.y + ay + ah * 0.3)
    await expect(host).toHaveAttribute('data-note-count', '2')
    const pitches = ((await host.getAttribute('data-note-pitches')) ?? '').split(',').map(Number)
    expect(Math.min(...pitches)).toBeLessThan(60)
    expect(Math.max(...pitches)).toBeGreaterThanOrEqual(60)

    await pressAccelerator(app, 'A')
    const strip = page.getByTestId('selection-strip')
    await expect(strip.getByRole('button', { name: 'Right hand' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await strip.getByRole('button', { name: 'Left hand' }).click()
    await expect(host).toHaveAttribute('data-selection-hand', 'left')

    // Split at middle C: the low note stays left, the high one goes right.
    await strip.getByRole('button', { name: 'Split…' }).click()
    const popover = page.getByRole('dialog', { name: 'Split by pitch' })
    await expect(popover).toContainText('Split at C4')
    await page.keyboard.press('ArrowUp')
    await expect(popover).toContainText('Split at C♯4')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(popover).toBeHidden()
    await expect(host).toHaveAttribute('data-selection-hand', 'mixed')
    await pressAccelerator(app, 'Z')
    await expect(host).toHaveAttribute('data-selection-hand', 'left')

    // A key on the on-screen keyboard picks the split pitch: G4, a white key.
    await strip.getByRole('button', { name: 'Split…' }).click()
    await expect(popover).toContainText('Split at C4')
    const whiteKeys = Array.from({ length: 88 }, (_, i) => i + 21).filter(
      (p) => ![1, 3, 6, 8, 10].includes(p % 12),
    )
    const keyWidth = aw / whiteKeys.length
    const g4 = whiteKeys.indexOf(67)
    const keyboardTop = ay + ah
    await page.mouse.click(
      box.x + ax + keyWidth * (g4 + 0.5),
      box.y + keyboardTop + (box.height - keyboardTop) * 0.85,
    )
    await expect(popover).toContainText('Split at G4')
    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await expect(host).toHaveAttribute('data-selection-hand', 'left')
    await expect(host).toHaveAttribute('data-selection-count', '2')
  } finally {
    await closeApp(app, userData)
  }
})

test('a double-click on the edge between two keys adds the note on the key pressed', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Edges')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    if (!box) throw new Error('The canvas has no size yet')
    const y = box.y + box.height * 0.4
    const pitchPressed = async (x: number): Promise<string | undefined> => {
      await page.mouse.click(x, y)
      return (await host.getAttribute('data-insertion'))?.split(',')[1]
    }
    // A key edge between a whole pixel and .8 past it: dblclick events report whole pixels.
    let x = Math.round(box.x + box.width / 2)
    let pressed: string | undefined
    for (const end = x + 200; x < end; x++) {
      const whole = await pitchPressed(x)
      pressed = await pitchPressed(x + 0.8)
      if (whole !== pressed) break
      pressed = undefined
    }
    if (pressed === undefined) throw new Error('No key edge found')
    await page.mouse.dblclick(x + 0.8, y)
    await expect(host).toHaveAttribute('data-note-pitches', pressed)
  } finally {
    await closeApp(app, userData)
  }
})

test('Ctrl-click toggles, Shift-click selects a box, Ctrl+drag copies', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Clicks')
    await dialog.getByRole('button', { name: 'Create' }).click()
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    type Spot = { x: number; y: number }
    const at = (fx: number, fy: number): Spot => ({
      x: box.x + x + w * fx,
      y: box.y + y + h * fy,
    })
    const click = async (p: Spot, ...keys: string[]): Promise<void> => {
      for (const key of keys) await page.keyboard.down(key)
      await page.mouse.click(p.x, p.y)
      for (const key of keys) await page.keyboard.up(key)
    }
    const counts = async (notes: number, selected: number): Promise<void> => {
      await expect(host).toHaveAttribute('data-note-count', String(notes))
      await expect(host).toHaveAttribute('data-selection-count', String(selected))
    }
    /** Ctrl+drags, calling `during` before the release. */
    const copyDrag = async (from: Spot, to: Spot, during: () => Promise<void>): Promise<void> => {
      await page.keyboard.down('ControlOrMeta')
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2)
      await page.mouse.move(to.x, to.y)
      await during()
      await page.mouse.up()
      await page.keyboard.up('ControlOrMeta')
    }

    const [a, b, c] = [at(0.4, 0.75), at(0.45, 0.5), at(0.5, 0.25)]
    for (const p of [a, b, c]) await page.mouse.dblclick(p.x, p.y)
    await counts(3, 1)

    await click(a)
    await counts(3, 1)
    await click(c, 'ControlOrMeta')
    await counts(3, 2)
    await click(a, 'ControlOrMeta')
    await counts(3, 1)
    // A missed click keeps the selection.
    await click(at(0.7, 0.5), 'ControlOrMeta')
    await counts(3, 1)

    await click(a)
    await click(c, 'Shift')
    await counts(3, 3)
    await click(b, 'Shift')
    await counts(3, 2)

    // Copies the two selected notes; the copies end up selected, in one undo step.
    await copyDrag(a, at(0.6, 0.75), async () => {
      await expect(host).toHaveCSS('cursor', 'copy')
      await counts(3, 2)
    })
    await counts(5, 2)
    await pressAccelerator(app, 'Z')
    await counts(3, 2)

    // A copy that lands on its own original is refused and says why.
    const message = page.getByText(/Would overlap another/)
    await copyDrag(c, { x: c.x, y: c.y - 24 }, async () => {
      await expect(message).toBeVisible()
      await expect(host).toHaveCSS('cursor', 'not-allowed')
    })
    await expect(message).toBeHidden()
    await counts(3, 2)
  } finally {
    await closeApp(app, userData)
  }
})

test('the active hand and view buttons hand the arrow keys back after a click', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Arrows')
    await page.mouse.dblclick(center.x, center.y)
    await expect(host).toHaveAttribute('data-selection-count', '1')
    const first = Number(await host.getAttribute('data-selection-start'))

    const left = page
      .getByRole('radiogroup', { name: 'Active hand' })
      .getByRole('radio', { name: 'Left hand' })
    await left.click()
    await page.keyboard.press('ArrowUp')
    await expect(host).not.toHaveAttribute('data-selection-start', String(first))
    await expect(left).toBeChecked()

    await page.getByRole('radio', { name: 'Roll' }).click()
    await page.keyboard.press('ArrowLeft')
    await expect(host).toHaveAttribute('data-selection-start', String(first))
    await expect(host).toHaveAttribute('data-orientation', 'roll')

    // From the keyboard the buttons keep focus and their own arrows.
    await left.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Right hand' })).toBeFocused()
    await expect(host).toHaveAttribute('data-selection-start', String(first))
  } finally {
    await closeApp(app, userData)
  }
})

test('a refused double-click says why and adds nothing', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Refused')
    await page.mouse.dblclick(center.x, center.y)
    await expect(host).toHaveAttribute('data-note-count', '1')
    const start = Number(await host.getAttribute('data-selection-start'))
    const zoom = Number(await host.getAttribute('data-zoom'))
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [, y, , h] = raw.split(',').map(Number) as [number, number, number, number]
    // Half a quarter before the note: a new quarter there runs into it.
    await page.mouse.dblclick(center.x, box.y + y + h - (start - 200) * zoom)
    await expect(page.getByText(/^Would overlap another/)).toBeVisible()
    await expect(host).toHaveAttribute('data-note-count', '1')
    await expect(page.getByText(/^Would overlap another/)).toBeHidden()
  } finally {
    await closeApp(app, userData)
  }
})

test('Ctrl+arrow in a popover leaves the selected notes alone', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Split keys')
    await page.mouse.dblclick(center.x - 200, center.y)
    await expect(host).toHaveAttribute('data-selection-hand', 'right')
    const pitch = await host.getAttribute('data-note-pitches')

    await page.getByRole('button', { name: 'Split…' }).click()
    const popover = page.getByRole('dialog', { name: 'Split by pitch' })
    await expect(popover).toBeVisible()
    await page.keyboard.press('ControlOrMeta+ArrowRight')
    await expect(popover).toBeVisible()
    await expect(host).toHaveAttribute('data-note-pitches', pitch ?? '')
  } finally {
    await closeApp(app, userData)
  }
})

test('Enter on Split’s Cancel button cancels', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Split cancel')
    // Below middle C, so applying the split would move it to the left hand.
    await page.mouse.dblclick(center.x - 200, center.y)
    await expect(host).toHaveAttribute('data-selection-hand', 'right')
    await page.getByRole('button', { name: 'Split…' }).click()
    const popover = page.getByRole('dialog', { name: 'Split by pitch' })
    await popover.getByRole('button', { name: 'Cancel' }).focus()
    await page.keyboard.press('Enter')
    await expect(popover).toBeHidden()
    await expect(host).toHaveAttribute('data-selection-hand', 'right')
  } finally {
    await closeApp(app, userData)
  }
})

test('an arrow in the velocity field steps from the typed number', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, center } = await openEditor(app, 'Velocity')
    await page.mouse.dblclick(center.x, center.y)
    const velocity = page.getByRole('textbox', { name: 'Velocity' })
    await velocity.fill('100')
    await velocity.press('ArrowUp')
    await expect(velocity).toHaveValue('101')
    // One undo step for both.
    await velocity.press('Enter')
    await pressAccelerator(app, 'Z')
    await expect(velocity).toHaveValue('80')
  } finally {
    await closeApp(app, userData)
  }
})

test('the selection strip stays beside its note while the view scrolls and zooms', async () => {
  const { app, userData } = await launchApp()
  try {
    const { page, host, center } = await openEditor(app, 'Strip follows')
    await page.mouse.dblclick(center.x, center.y)
    const strip = page.getByTestId('selection-strip')
    const top = async (): Promise<number> => (await strip.boundingBox())?.y ?? NaN
    const before = await top()
    await page.mouse.wheel(0, -100)
    await expect(host).not.toHaveAttribute('data-scroll', '0')
    const moved = Number(await host.getAttribute('data-scroll')) * 0.1
    await expect.poll(async () => Math.round((await top()) - before - moved)).toBe(0)
    const scrolled = await top()
    await pressAccelerator(app, '=')
    await expect(host).not.toHaveAttribute('data-zoom', '0.1')
    await expect.poll(top).not.toBe(scrolled)
  } finally {
    await closeApp(app, userData)
  }
})
