/// <reference types="vite/client" />
// The credits read each package's license through Vite.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CREDITS } from '../../src/renderer/src/features/credits/credits'

type Manifest = { version: string; license: string; dependencies?: Record<string, string> }
const manifest = (path: string): Manifest => JSON.parse(readFileSync(path, 'utf8')) as Manifest

/** Everything that ends up in the app: what package.json names, and what that needs. */
const shipped = (): Map<string, Manifest> => {
  const found = new Map<string, Manifest>()
  const add = (name: string, follow: boolean): void => {
    if (found.has(name)) return
    const pkg = manifest(join('node_modules', name, 'package.json'))
    found.set(name, pkg)
    if (follow) for (const dep of Object.keys(pkg.dependencies ?? {})) add(dep, true)
  }
  for (const name of Object.keys(manifest('package.json').dependencies ?? {})) add(name, true)
  // Development dependencies that are built into the app. Electron's own are its installer's.
  for (const name of ['react', 'react-dom']) add(name, true)
  add('electron', false)
  return found
}

describe('third-party notices', () => {
  const packages = [...shipped()]
  const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8')

  it.each(packages)('credits %s with its installed version and license', (name, pkg) => {
    const credit = CREDITS.find((c) => c.package === name)
    expect(credit).toMatchObject({ version: pkg.version, license: pkg.license })
    const row = notices.split('\n').find((line) => line.startsWith(`| ${name} `))
    expect(row?.split('|').map((cell) => cell.trim())).toEqual(
      expect.arrayContaining([pkg.version, pkg.license]),
    )
  })

  it('credits no package that is no longer shipped', () => {
    const names = packages.map(([name]) => name)
    for (const credit of CREDITS) if (credit.package) expect(names).toContain(credit.package)
  })
})
