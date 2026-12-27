import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { closeApp } from '../e2e/app-helpers'
import { launchApp } from '../e2e/launch-app'
import { denseProject } from './dense-project'

const SECONDS = 20
/** A 60 Hz frame takes 16.7 ms; one over this was late. */
const LATE_MS = 20

type Result = {
  width: number
  height: number
  median: number
  p95: number
  p99: number
  late: number
}

/** The times between animation frames while the dense piece plays. */
const measure = async (page: Page): Promise<Result> => {
  await page.keyboard.press('Space')
  await expect(page.getByTestId('showcase')).toHaveAttribute('data-playing', 'true')
  // Past the title card and the empty lead-in, so the screen is full of notes.
  await page.waitForTimeout(9600)
  const gaps = await page.evaluate(
    (ms) =>
      new Promise<number[]>((resolve) => {
        const times: number[] = []
        const frame = (now: number): void => {
          times.push(now)
          if (now - (times[0] ?? now) < ms) requestAnimationFrame(frame)
          else resolve(times.slice(1).map((t, i) => t - (times[i] ?? t)))
        }
        requestAnimationFrame(frame)
      }),
    SECONDS * 1000,
  )
  await expect(page.getByTestId('showcase')).toHaveAttribute('data-playing', 'true')
  const canvas = await page
    .getByTestId('showcase')
    .locator('canvas')
    .evaluate((c: HTMLCanvasElement) => ({ width: c.width, height: c.height }))
  const sorted = [...gaps].sort((a, b) => a - b)
  const at = (share: number): number => sorted[Math.floor(sorted.length * share)] ?? Infinity
  return {
    ...canvas,
    median: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    late: gaps.filter((g) => g > LATE_MS).length / gaps.length,
  }
}

const report = (name: string, r: Result): void => {
  console.log(
    `${name}: ${String(r.width)}×${String(r.height)} px, median ${r.median.toFixed(1)} ms, ` +
      `95% ${r.p95.toFixed(1)} ms, 99% ${r.p99.toFixed(1)} ms, ` +
      `over ${String(LATE_MS)} ms: ${(r.late * 100).toFixed(2)}%`,
  )
}

for (const fourK of [false, true]) {
  const name = fourK ? '4K-equivalent' : 'Full screen'
  test(`${name}: a dense piece in Showcase`, async ({}, testInfo) => {
    const file = join(testInfo.outputDir, 'dense.cmps')
    writeFileSync(testInfo.outputPath('dense.cmps'), JSON.stringify(denseProject()))
    // From the repository root, so the real soundfont plays too.
    const { app, userData } = await launchApp({ args: [file], root: true })
    try {
      const page = await app.firstWindow()
      await page.getByRole('button', { name: 'Showcase' }).click()
      await page.getByRole('button', { name: 'Full screen' }).click()
      await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeAttached()
      if (fourK) {
        // Four times the pixels of 1080p on any display, scaled down to fit it.
        const session = await page.context().newCDPSession(page)
        await session.send('Emulation.setDeviceMetricsOverride', {
          width: 1920,
          height: 1080,
          deviceScaleFactor: 2,
          mobile: false,
        })
      }
      const result = await measure(page)
      report(name, result)
      // 4K is measured but not required (ARCHITECTURE_SPEC §7).
      if (!fourK) expect(result.late).toBeLessThanOrEqual(0.01)
    } finally {
      await closeApp(app, userData)
    }
  })
}
