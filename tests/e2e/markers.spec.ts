import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { closeApp, pressAccelerator } from './app-helpers'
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

/** Opens measure N's tab popup by hovering its tab. */
const openTab = async (page: Page, tick: number, measure: number) => {
  const p = await tabPoint(page, tick)
  await page.mouse.move(p.x + 40, p.y - 40)
  await page.mouse.move(p.x, p.y)
  const popup = page.getByRole('dialog', { name: `Measure ${String(measure)}` })
  await expect(popup).toBeVisible()
  return popup
}

test('adds a tempo change from the tab popup, and undo takes it away', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const popup = await openTab(page, 3840, 3)
    await popup.getByRole('button', { name: '+ Tempo change' }).click()
    const editor = page.getByRole('dialog', { name: 'Tempo · measure 3' })
    await expect(editor).toBeVisible()
    // The number is selected on open: typing replaces it.
    await page.keyboard.type('90')
    await page.keyboard.press('Enter')
    await expect(editor).toBeHidden()
    await expect(host).toHaveAttribute('data-marker-labels', /♩=90/)
    await pressAccelerator(app, 'Z')
    await expect(host).not.toHaveAttribute('data-marker-labels', /♩=90/)
  } finally {
    await closeApp(app, userData)
  }
})

test('a meter change re-bars the measures after it', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const popup = await openTab(page, 1920, 2)
    await popup.getByRole('button', { name: '+ Meter change' }).click()
    const dialog = page.getByRole('dialog', { name: 'Meter · measure 2' })
    await dialog.getByRole('button', { name: '3/4' }).click()
    await dialog.getByRole('button', { name: 'Apply' }).click()
    await expect(dialog).toBeHidden()
    await expect(host).toHaveAttribute('data-marker-labels', /3\/4/)
    // Measure 3 now starts a 3/4 measure after measure 2, at 1920 + 1440.
    await openTab(page, 3360, 3)
  } finally {
    await closeApp(app, userData)
  }
})

test('adds a minor key change', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const popup = await openTab(page, 3840, 3)
    await popup.getByRole('button', { name: '+ Key change' }).click()
    const editor = page.getByRole('dialog', { name: 'Key · measure 3' })
    await editor.getByRole('radio', { name: 'Minor' }).click()
    await editor.getByRole('button', { name: 'D 1♭' }).click()
    await editor.getByRole('button', { name: 'Apply' }).click()
    await expect(editor).toBeHidden()
    await expect(host).toHaveAttribute('data-marker-labels', /(^|\| )Dm($| \|)/)
  } finally {
    await closeApp(app, userData)
  }
})

test('Edit › Add Change opens the tab popup at the insertion point’s measure', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const box = await host.boundingBox()
    const raw = await host.getAttribute('data-note-area')
    if (!box || !raw) throw new Error('The canvas has no note area yet')
    const [x, y, w, h] = raw.split(',').map(Number) as [number, number, number, number]
    // Scroll later music into view, so measure 4 (ticks 5760–7680) is on screen.
    await page.mouse.move(box.x + x + w / 2, box.y + y + h / 2)
    await page.mouse.wheel(0, -300)
    await expect.poll(async () => Number(await host.getAttribute('data-scroll'))).toBeGreaterThan(0)
    const zoom = Number(await host.getAttribute('data-zoom'))
    const scroll = Number(await host.getAttribute('data-scroll'))
    const at = h - (6000 - scroll) * zoom
    expect(at).toBeGreaterThan(0)
    expect(at).toBeLessThan(h)
    // A click on empty space sets the insertion point.
    await page.mouse.click(box.x + x + w / 2, box.y + y + at)
    await app.evaluate(({ Menu }) => {
      Menu.getApplicationMenu()
        ?.getMenuItemById('edit.addChange')
        ?.click({ triggeredByAccelerator: false })
    })
    await expect(page.getByRole('dialog', { name: 'Measure 4' })).toBeVisible()
  } finally {
    await closeApp(app, userData)
  }
})

test('a removal that would stack two changes says why, and changes nothing', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    let popup = await openTab(page, 1920, 2)
    await popup.getByRole('button', { name: '+ Meter change' }).click()
    const meter = page.getByRole('dialog', { name: 'Meter · measure 2' })
    await meter.getByRole('button', { name: '2/4' }).click()
    await meter.getByRole('button', { name: 'Apply' }).click()
    await expect(meter).toBeHidden()
    // Key changes at measures 3 and 4; without the 2/4 both would land on one line.
    for (const [tick, measure] of [
      [2880, 3],
      [3840, 4],
    ] as const) {
      popup = await openTab(page, tick, measure)
      await popup.getByRole('button', { name: '+ Key change' }).click()
      const key = page.getByRole('dialog', { name: `Key · measure ${String(measure)}` })
      await key.getByRole('button', { name: 'D 2♯' }).click()
      await key.getByRole('button', { name: 'Apply' }).click()
      await expect(key).toBeHidden()
    }
    popup = await openTab(page, 1920, 2)
    await popup.getByRole('button', { name: 'Remove meter change' }).click()
    await expect(popup.getByRole('status')).toHaveText(
      'Would move the key change at measure 3 onto another',
    )
    await expect(host).toHaveAttribute('data-marker-labels', /2\/4/)

    // The meter editor's Remove says the same.
    await popup.getByRole('button', { name: 'Edit meter change' }).click()
    const editor = page.getByRole('dialog', { name: 'Meter · measure 2' })
    await editor.getByRole('button', { name: 'Remove' }).click()
    await expect(editor.getByRole('status')).toHaveText(
      'Would move the key change at measure 3 onto another',
    )
    await expect(host).toHaveAttribute('data-marker-labels', /2\/4/)
  } finally {
    await closeApp(app, userData)
  }
})

test('keys in the meter dialog and the key editor leave the selected notes alone', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const host = page.getByTestId('editor-canvas')
    const tab = await tabPoint(page, 960)
    await page.mouse.dblclick(tab.x + 500, tab.y)
    await expect(host).toHaveAttribute('data-selection-count', '1')
    const pitch = (await host.getAttribute('data-note-pitches')) ?? ''

    const inMeter = await openTab(page, 1920, 2)
    await inMeter.getByRole('button', { name: '+ Meter change' }).click()
    const meter = page.getByRole('dialog', { name: 'Meter · measure 2' })
    await meter.getByRole('button', { name: '3/4' }).click()
    await page.keyboard.press('Delete')
    await expect(host).toHaveAttribute('data-note-count', '1')
    await page.keyboard.press('Escape')
    await expect(meter).toBeHidden()
    await expect(host).toHaveAttribute('data-selection-count', '1')

    const inKey = await openTab(page, 1920, 2)
    await inKey.getByRole('button', { name: '+ Key change' }).click()
    const key = page.getByRole('dialog', { name: 'Key · measure 2' })
    await expect(key).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Delete')
    await expect(host).toHaveAttribute('data-note-pitches', pitch)
    await page.keyboard.press('Escape')
    await expect(key).toBeHidden()

    // Back in the editor the same keys work on the notes again.
    await page.keyboard.press('Delete')
    await expect(host).toHaveAttribute('data-note-count', '0')
  } finally {
    await closeApp(app, userData)
  }
})

test('hovering a mid-measure tempo change shows what it is', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'markers-e2e-'))
  const file = join(folder, 'Mid.cmps')
  const source = readFileSync(resolve(__dirname, '../fixtures/projects/basic-v1.cmps'), 'utf8')
  const project = JSON.parse(source) as { tempoChanges: { tick: number; bpm: number }[] }
  project.tempoChanges.splice(1, 0, { tick: 2400, bpm: 92 })
  writeFileSync(file, JSON.stringify(project))
  const { app, userData } = await launchApp({ args: [file] })
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('heading', { name: 'Fixture' })).toBeVisible()
    const hint = page.getByText('♩=92, mid-measure')
    const p = await tabPoint(page, 2400)
    await page.mouse.move(p.x + 60, p.y - 20)
    await expect(hint).toBeHidden()
    await page.mouse.move(p.x - 3, p.y)
    await expect(hint).toBeAttached()
    await page.mouse.move(p.x + 60, p.y - 20)
    await expect(hint).not.toBeAttached()
    // A click opens the editor, which says the same, so the hint goes.
    await page.mouse.click(p.x - 3, p.y)
    await expect(page.getByRole('dialog', { name: 'Tempo · measure 2, beat 2' })).toBeVisible()
    await expect(hint).not.toBeAttached()
  } finally {
    await closeApp(app, userData)
    rmSync(folder, { recursive: true, force: true })
  }
})

test('Settings over a tempo editor closes the editor, and one Esc closes Settings', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    await newArrangement(page)
    const popup = await openTab(page, 1920, 2)
    await popup.getByRole('button', { name: '+ Tempo change' }).click()
    const editor = page.getByRole('dialog', { name: 'Tempo · measure 2' })
    await expect(editor).toBeVisible()
    await pressAccelerator(app, ',')
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await expect(settings).toBeVisible()
    await expect(editor).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(settings).toBeHidden()
  } finally {
    await closeApp(app, userData)
  }
})
