import { readFileSync } from 'node:fs'
import { SoundBankLoader } from 'spessasynth_core'
import { describe, expect, it } from 'vitest'
import { withoutSampleCopies } from '../../synth-processor'

const processor = readFileSync(
  'node_modules/spessasynth_lib/dist/spessasynth_processor.min.js',
  'utf8',
)

describe('the synth processor without sample copies', () => {
  it('changes one default in the installed file and nothing else', () => {
    const changed = withoutSampleCopies(processor)
    expect(changed).toHaveLength(processor.length)
    let differences = 0
    for (let i = 0; i < changed.length; i++) if (changed[i] !== processor[i]) differences++
    expect(differences).toBe(1)
  })

  it('fails rather than shipping a file it could not change', () => {
    expect(() => withoutSampleCopies('something else')).toThrow()
    expect(() => withoutSampleCopies(processor + processor)).toThrow()
  })

  it('gives the same sound', () => {
    const file = readFileSync('resources/soundfonts/YDP-GrandPiano-20160804.sf3')
    const samples = (copySampleData: boolean) =>
      SoundBankLoader.fromArrayBuffer(new Uint8Array(file).buffer, {
        sampleData: true,
        copySampleData,
      }).samples
    const copied = samples(true)
    samples(false)
      .slice(0, 5)
      .forEach((sample, i) => {
        expect(sample.getAudioData()).toEqual(copied[i]?.getAudioData())
      })
  })
})
