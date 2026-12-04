import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadProject, serializeProject } from '../../src/renderer/src/model/persistence'

const fixture = (name: string) =>
  readFileSync(resolve(import.meta.dirname, '../fixtures/projects', name), 'utf8')

describe('project fixtures', () => {
  it('basic-v1 loads cleanly and saves byte for byte', () => {
    const text = fixture('basic-v1.cmps')
    const result = loadProject(text)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.repairs).toEqual([])
    expect(result.needsSave).toBe(false)
    expect(serializeProject(result.project)).toBe(text)
  })

  it('overlapping-v1 is repaired and marked unsaved', () => {
    const result = loadProject(fixture('overlapping-v1.cmps'))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.repairs).toHaveLength(1)
    expect(result.repairs[0]).toMatchObject({ kind: 'trimmed', newDurationTicks: 480 })
    expect(result.needsSave).toBe(true)
  })

  // Identified by content only: the extension plays no part.
  it('wrong-format.json is rejected', () => {
    const result = loadProject(fixture('wrong-format.json'))
    expect(result.ok ? 'ok' : result.error.code).toBe('wrong-format')
  })

  it('newer-version is rejected', () => {
    const result = loadProject(fixture('newer-version.cmps'))
    expect(result.ok ? 'ok' : result.error.code).toBe('newer-version')
  })
})
