import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { projectPathsFromArgv } from './launch-paths'

describe('projectPathsFromArgv', () => {
  it('packaged: skips the executable and returns the file', () => {
    expect(projectPathsFromArgv(['C:\\App\\app.exe', 'C:\\a.cmps'], true)).toEqual([
      resolve('C:\\a.cmps'),
    ])
  })

  it('development: skips electron and the app path, and every switch', () => {
    expect(projectPathsFromArgv(['electron', '.', '--test-user-data=x', 'b.cmps'], false)).toEqual([
      resolve('b.cmps'),
    ])
  })

  it('ignores switches Chromium or a debugger adds', () => {
    expect(
      projectPathsFromArgv(['app', '--inspect', '--allow-file-access', 'c.cmps'], true),
    ).toEqual([resolve('c.cmps')])
  })

  it('keeps any extension: files are identified by their content', () => {
    expect(projectPathsFromArgv(['app', 'song.json'], true)).toEqual([resolve('song.json')])
  })

  it("resolves relative paths against the given folder (a second instance's own)", () => {
    const cwd = resolve('/somewhere/else')
    expect(projectPathsFromArgv(['app', 'd.cmps'], true, cwd)).toEqual([resolve(cwd, 'd.cmps')])
  })

  it('no file gives an empty list', () => {
    expect(projectPathsFromArgv(['app'], true)).toEqual([])
    expect(projectPathsFromArgv(['electron', '.'], false)).toEqual([])
    expect(projectPathsFromArgv([], true)).toEqual([])
  })
})
