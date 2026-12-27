import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import { answerMessageBoxes, closeApp, pressAccelerator } from './app-helpers'
import { launchApp } from './launch-app'

const rendererAssets = resolve(__dirname, '../../out/renderer/assets')

const menuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId)
    return { enabled: item?.enabled, checked: item?.checked }
  }, id)

test('slice smoke: create an arrangement, zoom, scroll and switch views', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()

    // 1. New arrangement → Editor.
    await page.getByRole('button', { name: 'New arrangement' }).click()
    const dialog = page.getByRole('dialog', { name: 'New arrangement' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill('Smoke')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(page.getByRole('heading', { name: 'Smoke' })).toBeVisible()
    const host = page.getByTestId('editor-canvas')
    await expect(host).toHaveAttribute('data-orientation', 'falling')

    // 2. The backing store matches the CSS size times the device pixel ratio.
    const canvas = host.locator('canvas')
    await expect
      .poll(() =>
        canvas.evaluate((c: HTMLCanvasElement) => ({
          width: c.width === Math.round(c.clientWidth * devicePixelRatio) && c.width > 0,
          height: c.height === Math.round(c.clientHeight * devicePixelRatio) && c.height > 0,
        })),
      )
      .toEqual({ width: true, height: true })

    // 3. Manrope loads from its own file, never inlined. Resource Timing lists no
    // file:// loads, so the font's source is read from its @font-face rule instead.
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready
      const sources = Array.from(document.styleSheets)
        .flatMap((sheet: CSSStyleSheet) => Array.from(sheet.cssRules))
        .filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
        .map((rule) => rule.style.getPropertyValue('src'))
      return { loaded: document.fonts.check('12px Manrope'), sources }
    })
    expect(fonts.loaded).toBe(true)
    expect(fonts.sources.some((src) => /Manrope[^)]*\.(ttf|woff2)/.test(src))).toBe(true)
    for (const file of readdirSync(rendererAssets).filter((f) => f.endsWith('.css'))) {
      expect(readFileSync(join(rendererAssets, file), 'utf8')).not.toContain('data:font')
    }

    // 4. Zoom shortcuts.
    await pressAccelerator(app, '=')
    await expect(host).toHaveAttribute('data-zoom', '0.125')
    await pressAccelerator(app, '-')
    await expect(host).toHaveAttribute('data-zoom', '0.1')
    await expect(host).toHaveAttribute('data-scroll', '0')

    // 5. Wheel up shows later music in falling view.
    const box = await canvas.boundingBox()
    if (!box) throw new Error('The canvas has no box')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -300)
    await expect.poll(async () => Number(await host.getAttribute('data-scroll'))).toBeGreaterThan(0)

    // 6. Views, from the menu and from the shortcut.
    await app.evaluate(({ Menu }) => {
      Menu.getApplicationMenu()?.getMenuItemById('view.roll')?.click()
    })
    await expect(host).toHaveAttribute('data-orientation', 'roll')
    await expect.poll(() => menuItem(app, 'view.roll')).toMatchObject({ checked: true })
    await pressAccelerator(app, 'F', true)
    await expect(host).toHaveAttribute('data-orientation', 'falling')

    // 7. The Shortcuts drawer.
    await pressAccelerator(app, '/')
    const drawer = page.getByRole('complementary', { name: 'Keyboard shortcuts' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByText('Active hand: left')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()

    // 8. Back to the start screen.
    await expect.poll(() => menuItem(app, 'file.close')).toMatchObject({ enabled: true })
    // The arrangement was never saved, so leaving asks first.
    await answerMessageBoxes(app, 1)
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByRole('button', { name: 'New arrangement' })).toBeVisible()
    await expect.poll(() => menuItem(app, 'file.close')).toMatchObject({ enabled: false })
  } finally {
    await closeApp(app, userData)
  }
})
