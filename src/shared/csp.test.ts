import { describe, expect, it } from 'vitest'
import { cspFor } from './csp'

describe('cspFor', () => {
  it('production policy', () => {
    expect(cspFor('production')).toBe(
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; " +
        "font-src 'self'; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob:; " +
        "object-src 'none'; base-uri 'none'; form-action 'none'",
    )
  })
  it('development only adds what Vite HMR needs', () => {
    const dev = cspFor('development')
    expect(dev).toContain("style-src 'self' 'unsafe-inline'")
    expect(dev).toContain("connect-src 'self' ws://localhost:*")
    expect(dev).toContain("script-src 'self' 'wasm-unsafe-eval';")
    // WebAssembly only: JS eval stays blocked in both modes.
    expect(dev).not.toContain("'unsafe-eval'")
  })
})

describe('cspFor meta delivery', () => {
  it('omits directives that browsers ignore in a meta tag', () => {
    for (const mode of ['development', 'production'] as const) {
      expect(cspFor(mode)).not.toMatch(/frame-ancestors|report-uri|sandbox/)
    }
  })
})
