import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import identity from './identity.json'
import { APP_ID, APP_NAME, PPQ, PROJECT_EXTENSION, PROJECT_FORMAT_ID } from './constants'

describe('shared identity constants', () => {
  it('APP_NAME comes from package.json productName', () => {
    expect(APP_NAME).toBe(pkg.productName)
  })
  it('APP_ID comes from identity.json', () => {
    expect(APP_ID).toBe(identity.appId)
  })
  it('format id is permanent', () => {
    expect(PROJECT_FORMAT_ID).toBe('compasillo-project')
  })
  it('PPQ is 480', () => {
    expect(PPQ).toBe(480)
  })
  it('extension has no dot', () => {
    expect(PROJECT_EXTENSION).toBe('cmps')
  })
})
