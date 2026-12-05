import { resolve } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'

const mainEntry = resolve(__dirname, '../../out/main/index.js')

const menuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId)
    return { enabled: item?.enabled }
  }, id)

/**
 * Presses a menu shortcut. Playwright's keyboard dispatches synthetic events that
 * never reach Electron's menu accelerators, so these go through main's input path.
 * On macOS the menu bar matches key equivalents against real keyboard events only,
 * so there the menu item that owns the shortcut is found and clicked instead: that
 * still proves the key is bound to the right command. Real Cmd keys are checked by hand.
 */
const pressAccelerator = (app: ElectronApplication, keyCode: string, shift = false) =>
  app.evaluate(
    ({ BrowserWindow, Menu }, { keyCode, shift }) => {
      if (process.platform === 'darwin') {
        const accelerator = ['CmdOrCtrl', ...(shift ? ['Shift'] : []), keyCode].join('+')
        const owners: Electron.MenuItem[] = []
        const walk = (menu: Electron.Menu | null | undefined): void => {
          for (const entry of menu?.items ?? []) {
            if (entry.accelerator === accelerator) owners.push(entry)
            walk(entry.submenu)
          }
        }
        walk(Menu.getApplicationMenu())
        const [owner] = owners
        if (owners.length !== 1 || !owner) {
          throw new Error(`${String(owners.length)} menu items own ${accelerator}`)
        }
        if (!owner.enabled) return
        // Electron types MenuItem.click as a bare Function.
        const click = owner.click as () => void
        click()
        return
      }
      const contents = BrowserWindow.getAllWindows()[0]?.webContents
      if (!contents) throw new Error('No window')
      const modifiers: Array<'shift' | 'control'> = ['control']
      if (shift) modifiers.push('shift')
      contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
      contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
    },
    { keyCode, shift },
  )

test('slice smoke: create notes, select, delete and undo in both views', async () => {
  const app = await electron.launch({ args: [mainEntry] })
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
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
    await expect.poll(() => menuItem(app, 'edit.delete')).toMatchObject({ enabled: false })
  } finally {
    await app.close()
  }
})

test('dragging a note sideways moves it to another key', async () => {
  const app = await electron.launch({ args: [mainEntry] })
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
    await app.close()
  }
})
