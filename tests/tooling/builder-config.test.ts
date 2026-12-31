import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import identity from '../../src/shared/identity.json'

interface BuilderConfig {
  appId: string
  productName: string
  fileAssociations: Array<{ ext: string; name: string; role: string }>
  extraResources: unknown[]
  files: string[]
  publish: null
  win: { target: string[] }
  mac: {
    target: unknown[]
    identity: string
    hardenedRuntime: boolean
    notarize: boolean
    extraResources: unknown[]
  }
  linux: { target: string[] }
}

const require = createRequire(import.meta.url)
const config = require('../../electron-builder.config.cjs') as BuilderConfig

describe('electron-builder config', () => {
  it('takes identity from single sources', () => {
    expect(config.appId).toBe(identity.appId)
    expect(config.productName).toBe(pkg.productName)
    expect(config.fileAssociations[0]?.ext).toBe(identity.projectExtension)
  })
  it('ships soundfonts as separate resources', () => {
    expect(config.extraResources).toContainEqual({
      from: 'resources/soundfonts',
      to: 'soundfonts',
      filter: ['**/*', '!README.md'],
    })
  })
  it('ships the Manrope license next to the app, as OFL 1.1 requires', () => {
    expect(config.extraResources).toContainEqual({
      from: 'src/renderer/src/assets/fonts/OFL.txt',
      to: 'licenses/Manrope-OFL.txt',
    })
  })
  it('ships the soundfont’s license text, and Chromium’s where Electron doesn’t', () => {
    expect(config.extraResources).toContainEqual({
      from: 'resources/licenses/CC-BY-3.0.txt',
      to: 'licenses/CC-BY-3.0.txt',
    })
    // On Windows and Linux Electron already puts it beside the app.
    expect(config.mac.extraResources).toEqual([
      {
        from: 'node_modules/electron/dist/LICENSES.chromium.html',
        to: 'licenses/LICENSES.chromium.html',
      },
    ])
  })
  it('packages only the build output', () => {
    expect(config.files).toEqual(['out/**'])
  })
  it('targets', () => {
    expect(config.win.target).toEqual(['nsis'])
    expect(config.mac.target).toEqual([{ target: 'dmg', arch: ['arm64', 'x64'] }])
    expect(config.mac.identity).toBe('-')
    expect(config.mac.hardenedRuntime).toBe(false)
    expect(config.mac.notarize).toBe(false)
    expect(config.linux.target).toEqual(['AppImage', 'deb', 'rpm'])
  })
  it('never publishes or auto-updates', () => {
    expect(config.publish).toBeNull()
  })
})
