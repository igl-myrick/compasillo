import { beforeEach, describe, expect, it } from 'vitest'
import { APP_NAME } from '@shared/constants'
import type {
  ExportResult,
  ImportDialogResult,
  OpenResult,
  SaveRequest,
  SaveResult,
  UnsavedChoice,
} from '@shared/ipc'
import { createProject } from '../../model/factory'
import { sequentialIds } from '../../model/ids'
import { addNotes } from '../../model/commands/notes'
import { setMetadata } from '../../model/commands/project'
import { loadProject } from '../../model/persistence'
import type { Project } from '../../model/types'
import { isDirty, startArrangement, useDocumentStore } from '../../state/document-store'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useThumbnailStore } from '../../state/thumbnail-store'
import { useUiStore } from '../../state/ui-store'
import { importMidi } from '../../midi/import-midi'
import { buildMidi, note } from '../../midi/testing/build-midi'
import { createFileActions, REPAIR_BANNER, type FileApi } from './file-actions'

// Read as text by Vite, so the test needs no Node APIs in the renderer's type project.
import basicV1 from '../../../../../tests/fixtures/projects/basic-v1.cmps?raw'
import newerVersion from '../../../../../tests/fixtures/projects/newer-version.cmps?raw'
import overlappingV1 from '../../../../../tests/fixtures/projects/overlapping-v1.cmps?raw'
import wrongFormat from '../../../../../tests/fixtures/projects/wrong-format.json?raw'

const FIXTURES: Record<string, string> = {
  'basic-v1.cmps': basicV1,
  'newer-version.cmps': newerVersion,
  'overlapping-v1.cmps': overlappingV1,
  'wrong-format.json': wrongFormat,
}

const fixture = (name: string): string => {
  const text = FIXTURES[name]
  if (text === undefined) throw new Error(`No fixture ${name}`)
  return text
}

type Calls = {
  saveFile: SaveRequest[]
  readFile: string[]
  importDialogs: number
  exportMidi: Uint8Array[]
  confirmUnsaved: string[]
  showError: { message: string; detail: string | undefined }[]
  saveThumbnail: { path: string; png: Uint8Array }[]
}

/** A fake preload API: records every call and answers from a script. */
const fakeApi = (script: {
  save?: SaveResult
  choice?: UnsavedChoice
  open?: OpenResult
  midi?: ImportDialogResult
  export?: ExportResult
}): { api: FileApi; calls: Calls } => {
  const calls: Calls = {
    saveFile: [],
    readFile: [],
    importDialogs: 0,
    exportMidi: [],
    confirmUnsaved: [],
    showError: [],
    saveThumbnail: [],
  }
  const api: FileApi = {
    openFileDialog: () => Promise.resolve(script.open ?? { ok: false, reason: 'canceled' }),
    readFile: (path) => {
      calls.readFile.push(path)
      return Promise.resolve(script.open ?? { ok: false, reason: 'not-allowed' })
    },
    importMidiDialog: () => {
      calls.importDialogs++
      return Promise.resolve(script.midi ?? { ok: false, reason: 'canceled' })
    },
    exportMidi: (bytes) => {
      calls.exportMidi.push(bytes)
      return Promise.resolve(script.export ?? { ok: true })
    },
    saveFile: (request) => {
      calls.saveFile.push(request)
      return Promise.resolve(script.save ?? { ok: false, reason: 'canceled' })
    },
    confirmUnsaved: (title) => {
      calls.confirmUnsaved.push(title)
      return Promise.resolve(script.choice ?? 'cancel')
    },
    showError: (message, detail) => {
      calls.showError.push({ message, detail })
      return Promise.resolve()
    },
    setDocumentState: () => undefined,
    saveThumbnail: (path, png) => {
      calls.saveThumbnail.push({ path, png })
    },
    readThumbnail: () => Promise.resolve(null),
  }
  return { api, calls }
}

const newArrangement = (title = 'Song'): void => {
  startArrangement(createProject({ title }, sequentialIds('f')))
}

beforeEach(() => {
  useProjectStore.getState().closeProject()
  useDocumentStore.getState().reset()
  useUiStore.getState().setScreen('start')
})

describe('save', () => {
  it('saves a never-saved arrangement and marks it clean', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: true, path: '/x/Song.cmps' } })
    expect(await createFileActions(api).save(false)).toBe(true)
    expect(calls.saveFile).toHaveLength(1)
    const request = calls.saveFile[0]
    if (!request) throw new Error('no save')
    expect(request.saveAs).toBe(false)
    const loaded = loadProject(request.text)
    expect(loaded.ok && loaded.project).toEqual(useProjectStore.getState().project)
    expect(isDirty()).toBe(false)
    expect(useDocumentStore.getState().path).toBe('/x/Song.cmps')
  })

  it('passes Save As through', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: true, path: '/y.cmps' } })
    await createFileActions(api).save(true)
    expect(calls.saveFile[0]?.saveAs).toBe(true)
  })

  // Review Focus 1
  it('a failed save shows the reason and stays unsaved', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: false, reason: 'io', message: 'Disk full' } })
    expect(await createFileActions(api).save(false)).toBe(false)
    expect(calls.showError).toEqual([
      { message: "This file couldn't be saved.", detail: 'Disk full' },
    ])
    expect(isDirty()).toBe(true)
  })

  it('a canceled save changes nothing and shows nothing', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: false, reason: 'canceled' } })
    expect(await createFileActions(api).save(false)).toBe(false)
    expect(calls.showError).toEqual([])
    expect(isDirty()).toBe(true)
  })
})

describe('confirmLeave', () => {
  it('clean: leaves without asking', async () => {
    newArrangement()
    useDocumentStore.getState().markSaved('/a.cmps')
    const { api, calls } = fakeApi({})
    expect(await createFileActions(api).confirmLeave()).toBe(true)
    expect(calls.confirmUnsaved).toEqual([])
  })

  it('no arrangement: leaves without asking', async () => {
    const { api, calls } = fakeApi({})
    expect(await createFileActions(api).confirmLeave()).toBe(true)
    expect(calls.confirmUnsaved).toEqual([])
  })

  it.each([
    ['cancel', undefined, false],
    ['discard', undefined, true],
    ['save', { ok: true, path: '/s.cmps' }, true],
    ['save', { ok: false, reason: 'canceled' }, false],
    ['save', { ok: false, reason: 'io', message: 'No' }, false],
  ] as const)('unsaved + %s (save → %j) → %s', async (choice, save, expected) => {
    newArrangement('Tune')
    const { api, calls } = fakeApi({ choice, ...(save ? { save } : {}) })
    expect(await createFileActions(api).confirmLeave()).toBe(expected)
    expect(calls.confirmUnsaved).toEqual(['Tune'])
  })
})

describe('openText (Review Focus 3)', () => {
  it('a file that is not a project shows the message and keeps the arrangement', async () => {
    newArrangement()
    const before = useProjectStore.getState().project
    const { api, calls } = fakeApi({})
    const opened = await createFileActions(api).openText({
      path: '/w.json',
      text: fixture('wrong-format.json'),
    })
    expect(opened).toBe(false)
    expect(calls.showError).toEqual([
      { message: `This file isn't a ${APP_NAME} project.`, detail: undefined },
    ])
    expect(useProjectStore.getState().project).toBe(before)
  })

  it('a newer file shows the newer-version message', async () => {
    const { api, calls } = fakeApi({})
    await createFileActions(api).openText({ path: '/n.cmps', text: fixture('newer-version.cmps') })
    expect(calls.showError[0]?.message).toBe(
      `This project was made with a newer version of ${APP_NAME}.`,
    )
    expect(useUiStore.getState().screen).toBe('start')
  })

  it('a repaired file opens unsaved with the banner', async () => {
    const { api } = fakeApi({})
    const opened = await createFileActions(api).openText({
      path: '/o.cmps',
      text: fixture('overlapping-v1.cmps'),
    })
    expect(opened).toBe(true)
    expect(useUiStore.getState().screen).toBe('editor')
    expect(useUiStore.getState().banner).toBe(
      'There was a problem while loading (overlapping notes), and some notes were trimmed. Save to overwrite.',
    )
    expect(useDocumentStore.getState().path).toBe('/o.cmps')
    expect(isDirty()).toBe(true)
  })

  it('a clean file opens clean with no banner', async () => {
    const { api } = fakeApi({})
    await createFileActions(api).openText({ path: '/b.cmps', text: fixture('basic-v1.cmps') })
    expect(isDirty()).toBe(false)
    expect(useUiStore.getState().banner).toBeNull()
  })
})

describe('openPath and close', () => {
  it('does not read when leaving is canceled', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ choice: 'cancel' })
    await createFileActions(api).openPath('/b.cmps')
    expect(calls.readFile).toEqual([])
  })

  it('reads and opens after leaving', async () => {
    const { api, calls } = fakeApi({
      open: { ok: true, file: { path: '/b.cmps', text: fixture('basic-v1.cmps') } },
    })
    await createFileActions(api).openPath('/b.cmps')
    expect(calls.readFile).toEqual(['/b.cmps'])
    expect(useDocumentStore.getState().path).toBe('/b.cmps')
  })

  it('an unreadable file shows the I/O message with the system reason', async () => {
    const { api, calls } = fakeApi({ open: { ok: false, reason: 'io', message: 'ENOENT' } })
    await createFileActions(api).openPath('/gone.cmps')
    expect(calls.showError).toEqual([
      { message: "This file couldn't be opened.", detail: 'ENOENT' },
    ])
  })

  it('close goes to the start screen after leaving', async () => {
    newArrangement()
    const { api } = fakeApi({ choice: 'discard' })
    await createFileActions(api).close()
    expect(useProjectStore.getState().project).toBeNull()
    expect(useDocumentStore.getState().path).toBeNull()
    expect(useUiStore.getState().screen).toBe('start')
  })

  it('close stays when canceled', async () => {
    newArrangement()
    const { api } = fakeApi({ choice: 'cancel' })
    await createFileActions(api).close()
    expect(useUiStore.getState().screen).toBe('editor')
  })
})

describe('openInShowcase', () => {
  const opened = (name: string): OpenResult => ({
    ok: true,
    file: { path: '/b.cmps', text: fixture(name) },
  })
  const openInShowcase = async (open: OpenResult) => {
    const { api, calls } = fakeApi({ open })
    const showcase = () => {
      useUiStore.getState().openShowcase('start')
    }
    await createFileActions(api, undefined, undefined, showcase).openInShowcase('/b.cmps')
    return calls
  }

  it('opens the file in Showcase, to go back to the start screen from', async () => {
    const calls = await openInShowcase(opened('basic-v1.cmps'))
    expect(calls.readFile).toEqual(['/b.cmps'])
    expect(useProjectStore.getState().project?.title).toBe('Fixture')
    expect(useUiStore.getState().screen).toBe('showcase')
    expect(useUiStore.getState().showcaseFrom).toBe('start')
    expect(isDirty()).toBe(false)
  })

  it('a repaired file opens in the Editor, where its notice is seen', async () => {
    await openInShowcase(opened('overlapping-v1.cmps'))
    expect(useUiStore.getState().screen).toBe('editor')
    expect(useUiStore.getState().banner).toBe(REPAIR_BANNER)
  })

  it.each([
    ['isn’t a project', opened('wrong-format.json')],
    ['can’t be read', { ok: false, reason: 'io', message: 'ENOENT' }],
  ] satisfies [string, OpenResult][])(
    'a file that %s shows the message and stays on the start screen',
    async (_name, open) => {
      const calls = await openInShowcase(open)
      expect(calls.showError).toHaveLength(1)
      expect(useUiStore.getState().screen).toBe('start')
      expect(useProjectStore.getState().project).toBeNull()
    },
  )
})

describe('importMidi', () => {
  const good: ImportDialogResult = {
    ok: true,
    name: 'My tune',
    bytes: buildMidi({ tracks: [[...note(60, 0, 480), ...note(48, 0, 480)]] }),
  }
  const showcase = () => {
    useUiStore.getState().openShowcase('start')
  }
  const runImport = async (
    script: Parameters<typeof fakeApi>[0],
    target: 'editor' | 'showcase' = 'editor',
  ) => {
    const { api, calls } = fakeApi(script)
    await createFileActions(api, undefined, undefined, showcase).importMidi(target)
    return calls
  }

  it('asks about unsaved work first, and Cancel shows no dialog', async () => {
    newArrangement()
    const calls = await runImport({ choice: 'cancel', midi: good })
    expect(calls.confirmUnsaved).toEqual(['Song'])
    expect(calls.importDialogs).toBe(0)
  })

  it('opens the file in the Editor, titled, unsaved and with a report', async () => {
    await runImport({ midi: good })
    expect(useProjectStore.getState().project?.title).toBe('My tune')
    expect(useDocumentStore.getState().path).toBeNull()
    expect(isDirty()).toBe(true)
    expect(useUiStore.getState().screen).toBe('editor')
    expect(useUiStore.getState().importReport?.notes).toBe(2)
  })

  it('opens it in Showcase, from the start screen, keeping the report', async () => {
    await runImport({ midi: good }, 'showcase')
    expect(useUiStore.getState().screen).toBe('showcase')
    expect(useUiStore.getState().showcaseFrom).toBe('start')
    expect(useUiStore.getState().importReport?.notes).toBe(2)
  })

  it.each([
    ['canceled', { ok: false, reason: 'canceled' }, []],
    [
      'unreadable',
      { ok: true, name: 'x', bytes: new Uint8Array([1, 2, 3]) },
      [{ message: "This MIDI file couldn't be read.", detail: undefined }],
    ],
    [
      'without notes',
      { ok: true, name: 'x', bytes: buildMidi({ tracks: [[]] }) },
      [{ message: 'This MIDI file has no notes to import.', detail: undefined }],
    ],
    [
      'gone',
      { ok: false, reason: 'io', message: 'ENOENT' },
      [{ message: "This file couldn't be opened.", detail: 'ENOENT' }],
    ],
  ] satisfies [string, ImportDialogResult, Calls['showError']][])(
    '%s: keeps the open arrangement and its undo history',
    async (_name, midi, errors) => {
      newArrangement()
      performEdit(setMetadata, { title: 'Edited' })
      useDocumentStore.getState().markSaved('/a.cmps')
      const { project, history } = useProjectStore.getState()
      const calls = await runImport({ midi })
      expect(calls.showError).toEqual(errors)
      expect(useProjectStore.getState().project).toBe(project)
      expect(useProjectStore.getState().history).toBe(history)
      expect(useUiStore.getState().importReport).toBeNull()
    },
  )
})

describe('exportMidi', () => {
  const withNote = (): void => {
    newArrangement()
    performEdit(addNotes, {
      trackId: useProjectStore.getState().project?.tracks[0]?.id ?? '',
      notes: [{ pitch: 60, startTick: 0, durationTicks: 480, velocity: 80, hand: null }],
    })
  }

  it('writes the notes, with text still being typed as the title', async () => {
    withNote()
    const { api, calls } = fakeApi({})
    await createFileActions(api, () => {
      performEdit(setMetadata, { title: 'Typed' })
    }).exportMidi()
    const [bytes] = calls.exportMidi
    const read = importMidi(bytes ?? new Uint8Array(), '', () => 'id')
    expect(read.ok && read.report.notes).toBe(1)
    expect(new TextDecoder().decode(bytes)).toContain('Typed')
  })

  it('leaves the arrangement unsaved, with its path and history', async () => {
    withNote()
    useDocumentStore.getState().markSaved('/a.cmps')
    performEdit(setMetadata, { title: 'Edited' })
    const { project, history } = useProjectStore.getState()
    const { api, calls } = fakeApi({})
    await createFileActions(api).exportMidi()
    expect(calls.exportMidi).toHaveLength(1)
    expect(isDirty()).toBe(true)
    expect(useDocumentStore.getState().path).toBe('/a.cmps')
    expect(useProjectStore.getState().project).toBe(project)
    expect(useProjectStore.getState().history).toBe(history)
    expect(calls.saveFile).toEqual([])
    expect(calls.showError).toEqual([])
  })

  it.each([
    ['canceled', { ok: false, reason: 'canceled' }, []],
    [
      'a failure',
      { ok: false, reason: 'io', message: 'ENOSPC' },
      [{ message: "This file couldn't be saved.", detail: 'ENOSPC' }],
    ],
  ] satisfies [string, ExportResult, Calls['showError']][])(
    '%s shows only what went wrong',
    async (_name, result, errors) => {
      withNote()
      const { api, calls } = fakeApi({ export: result })
      await createFileActions(api).exportMidi()
      expect(calls.showError).toEqual(errors)
    },
  )
})

describe('thumbnails', () => {
  const png = new Uint8Array([1])
  const settled = () => new Promise((r) => setTimeout(r, 0))
  const version = () => useThumbnailStore.getState().version

  it('a save sends one, of what was saved', async () => {
    newArrangement('Saved')
    const { api, calls } = fakeApi({ save: { ok: true, path: '/s.cmps' } })
    const drawn: string[] = []
    const render = (project: Project) => {
      drawn.push(project.title)
      return Promise.resolve(png)
    }
    const before = version()
    await createFileActions(api, undefined, render).save(false)
    await settled()
    expect(calls.saveThumbnail).toEqual([{ path: '/s.cmps', png }])
    expect(drawn).toEqual(['Saved'])
    expect(version()).toBe(before + 1)
  })

  it('an open sends one', async () => {
    const { api, calls } = fakeApi({
      open: { ok: true, file: { path: '/b.cmps', text: fixture('basic-v1.cmps') } },
    })
    await createFileActions(api, undefined, () => Promise.resolve(png)).openPath('/b.cmps')
    await settled()
    expect(calls.saveThumbnail).toEqual([{ path: '/b.cmps', png }])
  })

  it.each([
    ['fails', () => Promise.reject(new Error('no canvas'))],
    ['gives nothing', () => Promise.resolve(null)],
  ])('a save still succeeds, quietly, when drawing %s', async (_name, render) => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: true, path: '/s.cmps' } })
    expect(await createFileActions(api, undefined, render).save(false)).toBe(true)
    await settled()
    expect(calls.saveThumbnail).toEqual([])
    expect(calls.showError).toEqual([])
    expect(isDirty()).toBe(false)
  })

  it('a canceled save sends none', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: false, reason: 'canceled' } })
    await createFileActions(api, undefined, () => Promise.resolve(png)).save(false)
    await settled()
    expect(calls.saveThumbnail).toEqual([])
  })

  it('closing the app can wait until the picture is stored', async () => {
    newArrangement()
    const { api, calls } = fakeApi({ save: { ok: true, path: '/s.cmps' } })
    const drawing = deferred<Uint8Array | null>()
    const written = deferred<null>()
    const actions = createFileActions(
      { ...api, readThumbnail: () => written.promise },
      undefined,
      () => drawing.promise,
    )
    await actions.thumbnailStored()
    await actions.save(false)
    let stored = false
    void actions.thumbnailStored().then(() => {
      stored = true
    })
    drawing.resolve(png)
    await settled()
    expect(calls.saveThumbnail).toHaveLength(1)
    expect(stored).toBe(false)
    written.resolve(null)
    await settled()
    expect(stored).toBe(true)
  })

  it('saving doesn’t wait for the drawing', async () => {
    newArrangement()
    const { api } = fakeApi({ save: { ok: true, path: '/s.cmps' } })
    const never = () => new Promise<null>(() => undefined)
    expect(await createFileActions(api, undefined, never).save(false)).toBe(true)
  })
})

describe('text still being typed in a field', () => {
  const rename = (): void => {
    performEdit(setMetadata, { title: 'Typed' })
  }

  it('is committed before a save', async () => {
    startArrangement(createProject({ title: 'Old' }, sequentialIds('f')))
    const { api, calls } = fakeApi({ save: { ok: true, path: 'C:/x.cmps' } })
    await createFileActions(api, rename).save(false)
    expect(calls.saveFile[0]?.text).toContain('Typed')
    expect(isDirty()).toBe(false)
  })

  it('is committed before asking about unsaved changes', async () => {
    startArrangement(createProject({ title: 'Old' }, sequentialIds('f')), {
      path: 'C:/x.cmps',
      needsSave: false,
    })
    expect(isDirty()).toBe(false)
    const { api, calls } = fakeApi({ choice: 'cancel' })
    expect(await createFileActions(api, rename).confirmLeave()).toBe(false)
    expect(calls.confirmUnsaved).toEqual(['Typed'])
  })
})

/** A promise the test settles by hand. */
const deferred = <T>(): { promise: Promise<T>; resolve: (value: T) => void } => {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('a save still in progress', () => {
  it('keeps its file: another file opened meanwhile waits for it', async () => {
    startArrangement(createProject({ title: 'A' }, sequentialIds('a')), {
      path: '/a.cmps',
      needsSave: false,
    })
    const { api, calls } = fakeApi({
      open: { ok: true, file: { path: '/b.cmps', text: fixture('basic-v1.cmps') } },
    })
    const dialog = deferred<SaveResult>()
    const actions = createFileActions({ ...api, saveFile: () => dialog.promise })
    const saving = actions.save(true)
    const opening = actions.openPath('/b.cmps')
    await new Promise((r) => setTimeout(r, 0))
    expect(calls.readFile).toEqual([])
    expect(useProjectStore.getState().project?.title).toBe('A')

    dialog.resolve({ ok: true, path: '/c.cmps' })
    await Promise.all([saving, opening])
    expect(useProjectStore.getState().project?.title).toBe('Fixture')
    expect(useDocumentStore.getState().path).toBe('/b.cmps')
  })

  it('leaves an edit made meanwhile unsaved', async () => {
    newArrangement()
    const { api } = fakeApi({})
    const write = deferred<SaveResult>()
    const saving = createFileActions({ ...api, saveFile: () => write.promise }).save(false)
    await new Promise((r) => setTimeout(r, 0))
    performEdit(setMetadata, { title: 'Edited during the save' })
    write.resolve({ ok: true, path: '/s.cmps' })
    expect(await saving).toBe(true)
    expect(useDocumentStore.getState().path).toBe('/s.cmps')
    expect(isDirty()).toBe(true)
  })

  it('a failed call doesn’t block the actions after it', async () => {
    newArrangement()
    const { api } = fakeApi({ choice: 'discard' })
    const actions = createFileActions({
      ...api,
      saveFile: () => Promise.reject(new Error('Rejected IPC request')),
    })
    await expect(actions.save(false)).rejects.toThrow('Rejected')
    expect(await actions.confirmLeave()).toBe(true)
  })

  it('two files opened at once ask about unsaved work one at a time', async () => {
    newArrangement()
    const { api } = fakeApi({})
    const prompts = [deferred<UnsavedChoice>(), deferred<UnsavedChoice>()]
    let asked = 0
    const actions = createFileActions({
      ...api,
      confirmUnsaved: () => prompts[asked++]?.promise ?? Promise.resolve('cancel'),
    })
    const both = [actions.openPath('/1.cmps'), actions.openPath('/2.cmps')]
    await new Promise((r) => setTimeout(r, 0))
    expect(asked).toBe(1)
    prompts[0]?.resolve('cancel')
    await both[0]
    await new Promise((r) => setTimeout(r, 0))
    expect(asked).toBe(2)
    prompts[1]?.resolve('cancel')
    await Promise.all(both)
  })
})
