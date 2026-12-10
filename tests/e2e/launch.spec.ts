import { expect, test } from '@playwright/test'
import { APP_NAME } from '../../src/shared/constants'
import { cspFor } from '../../src/shared/csp'
import { closeApp } from './app-helpers'
import { launchApp } from './launch-app'

test('launches one secure window', async () => {
  const { app, userData } = await launchApp()
  try {
    const page = await app.firstWindow()
    const consoleErrors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    page.on('pageerror', (error) => consoleErrors.push(error.message))
    await page.waitForLoadState('domcontentloaded')

    // Proves the bundled script ran under the production CSP.
    await expect(page.locator('#root > main')).toBeAttached()
    expect(await page.title()).toBe(APP_NAME)
    expect(app.windows()).toHaveLength(1)

    // getLastWebPreferences exists at runtime but isn't in Electron's type
    // definitions, so it is reached through a narrow structural type.
    const prefs = await app.evaluate(({ BrowserWindow }) => {
      type WithPrefs = {
        getLastWebPreferences(): {
          contextIsolation?: boolean
          nodeIntegration?: boolean
          sandbox?: boolean
        } | null
      }
      const contents = BrowserWindow.getAllWindows()[0]?.webContents as unknown as
        WithPrefs | undefined
      const p = contents?.getLastWebPreferences()
      return { ci: p?.contextIsolation, ni: p?.nodeIntegration, sb: p?.sandbox }
    })
    expect(prefs).toEqual({ ci: true, ni: false, sb: true })

    expect(await page.evaluate(() => typeof (window as { require?: unknown }).require)).toBe(
      'undefined',
    )
    expect(await page.evaluate(() => typeof (globalThis as { process?: unknown }).process)).toBe(
      'undefined',
    )

    const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content')
    expect(csp).toBe(cspFor('production'))

    const info = await page.evaluate(() => window.api.getAppInfo())
    expect(info.appName).toBe(APP_NAME)
    expect(['win32', 'darwin', 'linux']).toContain(info.platform)

    // Every permission request is denied until a slice needs one (e.g. MIDI input).
    expect(await page.evaluate(() => Notification.requestPermission())).toBe('denied')

    // Tests never read or write the developer's own settings.
    expect(await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData'))).toBe(
      userData,
    )
    expect(await page.evaluate(() => window.api.getSettings())).toMatchObject({
      grid: 'eighth',
      recent: [],
    })

    expect(consoleErrors).toEqual([])
  } finally {
    await closeApp(app, userData)
  }
})
