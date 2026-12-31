import { describe, expect, it } from 'vitest'
import { APP_LICENSE_TEXT, CREDITS } from './credits'

describe('CREDITS', () => {
  it('gives every item an author and its full license', () => {
    for (const credit of CREDITS) {
      expect(credit.author, credit.name).not.toBe('')
      expect(credit.text.length, credit.name).toBeGreaterThan(1000)
    }
    expect(APP_LICENSE_TEXT).toContain('GNU GENERAL PUBLIC LICENSE')
  })

  it('says that SpessaSynth was changed, as Apache-2.0 asks', () => {
    const synth = CREDITS.find((c) => c.package === 'spessasynth_lib')
    expect(synth?.notes).toMatch(/^Changes: /m)
  })

  it('attributes the soundfont as CC BY 3.0 asks', () => {
    const piano = CREDITS.find((c) => c.name === 'YDP Grand Piano')
    expect(piano?.license).toBe('CC BY 3.0')
    expect(piano?.author).toContain('roberto@zenvoid.org')
    expect(piano?.notes).toContain('FreePats')
    expect(piano?.notes).toContain('https://freepats.zenvoid.org/')
    expect(piano?.notes).toContain('http://creativecommons.org/licenses/by/3.0/')
    expect(piano?.notes).toMatch(/converted from SF2 to SF3/i)
    expect(piano?.text).toContain('Zenph Studios')
    expect(piano?.text).toContain('Attribution 3.0 Unported')
  })
})
