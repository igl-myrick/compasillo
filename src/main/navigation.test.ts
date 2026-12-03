import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isOwnAppUrl } from './navigation'

const indexFile =
  process.platform === 'win32' ? 'C:\app\out\renderer\index.html' : '/app/out/renderer/index.html'
const indexUrl = pathToFileURL(indexFile).href

describe('isOwnAppUrl', () => {
  it('allows the packaged index page, with or without a hash or query', () => {
    expect(isOwnAppUrl(indexUrl, { indexFile })).toBe(true)
    expect(isOwnAppUrl(`${indexUrl}#/editor`, { indexFile })).toBe(true)
    expect(isOwnAppUrl(`${indexUrl}?a=1`, { indexFile })).toBe(true)
  })
  it('rejects the same path on another host (UNC share)', () => {
    const remote = new URL(indexUrl)
    remote.host = 'attacker'
    expect(isOwnAppUrl(remote.href, { indexFile })).toBe(false)
  })
  it('rejects other files and other schemes', () => {
    expect(isOwnAppUrl(pathToFileURL(`${indexFile}.evil`).href, { indexFile })).toBe(false)
    expect(isOwnAppUrl('https://example.com/', { indexFile })).toBe(false)
  })
  it('in development allows only the dev server origin', () => {
    const devServerUrl = 'http://localhost:5173/'
    expect(isOwnAppUrl('http://localhost:5173/#/x', { indexFile, devServerUrl })).toBe(true)
    expect(isOwnAppUrl('http://localhost:5174/', { indexFile, devServerUrl })).toBe(false)
    expect(isOwnAppUrl(indexUrl, { indexFile, devServerUrl })).toBe(false)
  })
  it('rejects unparsable URLs', () => {
    expect(isOwnAppUrl('not a url', { indexFile })).toBe(false)
  })
})
