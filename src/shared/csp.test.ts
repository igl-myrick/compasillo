import { describe, expect, it } from 'vitest'
import { cspFor } from './csp'

describe('cspFor', () => {
  it('production policy', () => {
    expect(cspFor('production')).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
        "font-src 'self'; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob:; " +
        "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )
  })
  it('development only adds what Vite HMR needs', () => {
    const dev = cspFor('development')
    expect(dev).toContain("style-src 'self' 'unsafe-inline'")
    expect(dev).toContain("connect-src 'self' ws://localhost:*")
    expect(dev).not.toContain('unsafe-eval')
  })
})
