// Open, save and close. Every way of leaving an arrangement goes through confirmLeave,
// so the unsaved prompt is asked in one place. Main owns the paths and dialogs; this
// side parses and serializes.
import { APP_NAME } from '@shared/constants'
import type { OpenedFile, OpenResult, PreloadApi } from '@shared/ipc'
import { exportMidi } from '../../midi/export-midi'
import { importMidi } from '../../midi/import-midi'
import { loadProject, serializeProject } from '../../model/persistence'
import type { Project } from '../../model/types'
import {
  currentEntry,
  isDirty,
  startArrangement,
  useDocumentStore,
} from '../../state/document-store'
import { startAudio } from '../../state/audio'
import { randomId } from '../../state/ids'
import { playback } from '../../state/playback'
import { useProjectStore } from '../../state/project-store'
import { useThumbnailStore } from '../../state/thumbnail-store'
import { useUiStore } from '../../state/ui-store'
import {
  IO_OPEN_MESSAGE,
  SAVE_FAILED_MESSAGE,
  importErrorMessage,
  loadErrorMessage,
} from './load-messages'

export type FileApi = Pick<
  PreloadApi,
  | 'openFileDialog'
  | 'importMidiDialog'
  | 'exportMidi'
  | 'readFile'
  | 'saveFile'
  | 'confirmUnsaved'
  | 'showError'
  | 'setDocumentState'
  | 'saveThumbnail'
  | 'readThumbnail'
>

export interface FileActions {
  /** Resolves true when it's fine to leave: saved, discarded, or nothing unsaved. */
  confirmLeave(): Promise<boolean>
  save(saveAs: boolean): Promise<boolean>
  openFromDialog(): Promise<void>
  openPath(path: string): Promise<void>
  /** Straight into Showcase, except a repaired file, whose notice is only in the Editor. */
  openInShowcase(path: string): Promise<void>
  /** Opens a MIDI file as a new, unsaved arrangement; on failure changes nothing. */
  importMidi(target: 'editor' | 'showcase'): Promise<void>
  /** Writes a MIDI copy; the arrangement stays as unsaved as it was. */
  exportMidi(): Promise<void>
  /** Parses and opens; on failure shows the message and changes nothing. */
  openText(file: OpenedFile): Promise<boolean>
  close(): Promise<void>
  /** Resolves once the newest picture is on disk, or right away if none is on its way. */
  thumbnailStored(): Promise<void>
}

export const REPAIR_BANNER =
  'There was a problem while loading (overlapping notes), and some notes were trimmed. Save to overwrite.'

/**
 * `commitTyping` commits text still being typed in a field, so a save includes it and
 * the unsaved prompt knows about it. `renderThumbnail` draws the recent list's picture.
 * `showShowcase` switches from the arrangement just opened to Showcase.
 */
export const createFileActions = (
  api: FileApi,
  commitTyping: () => void = () => {},
  renderThumbnail: (project: Project) => Promise<Uint8Array | null> = () => Promise.resolve(null),
  showShowcase: () => void = () => {},
): FileActions => {
  // One action at a time: a file double-clicked while a Save dialog is up must wait, or
  // the save would finish on the wrong arrangement. The functions named …Now run inside
  // the queue and never enter it again.
  let last: Promise<unknown> = Promise.resolve()
  const queued = <T>(action: () => Promise<T>): Promise<T> => {
    const run = last.then(action)
    last = run.catch(() => undefined)
    return run
  }

  let thumbnail: Promise<void> = Promise.resolve()
  /** Not waited for, and never reported: without a picture the list shows a placeholder. */
  const updateThumbnail = (project: Project, path: string): void => {
    const store = async (): Promise<void> => {
      const png = await renderThumbnail(project)
      if (!png) return
      api.saveThumbnail(path, png)
      useThumbnailStore.getState().saved()
      // Main answers only after writing it.
      await api.readThumbnail(path)
    }
    thumbnail = store().catch(() => undefined)
  }

  const saveNow = async (saveAs: boolean): Promise<boolean> => {
    commitTyping()
    const { project } = useProjectStore.getState()
    if (!project) return false
    // An edit made while the file is being written is not in it, so it stays unsaved.
    const entry = currentEntry()
    const result = await api.saveFile({ text: serializeProject(project), saveAs })
    if (result.ok) {
      useDocumentStore.getState().markSaved(result.path, entry)
      updateThumbnail(project, result.path)
      return true
    }
    if (result.reason === 'io') await api.showError(SAVE_FAILED_MESSAGE, result.message)
    return false
  }

  const confirmLeaveNow = async (): Promise<boolean> => {
    commitTyping()
    if (!isDirty()) return true
    const title = useProjectStore.getState().project?.title ?? ''
    const choice = await api.confirmUnsaved(title)
    // Asks again if something was edited while it saved.
    if (choice === 'save') return (await saveNow(false)) && confirmLeaveNow()
    return choice === 'discard'
  }

  const openText = async (file: OpenedFile, inShowcase = false): Promise<boolean> => {
    const result = loadProject(file.text)
    if (!result.ok) {
      await api.showError(loadErrorMessage(result.error.code, APP_NAME))
      return false
    }
    startArrangement(result.project, { path: file.path, needsSave: result.needsSave })
    updateThumbnail(result.project, file.path)
    if (result.repairs.length > 0) useUiStore.getState().showBanner(REPAIR_BANNER)
    else if (inShowcase) showShowcase()
    return true
  }

  const openResult = async (result: OpenResult, inShowcase = false): Promise<void> => {
    if (result.ok) {
      await openText(result.file, inShowcase)
      return
    }
    if (result.reason === 'io') await api.showError(IO_OPEN_MESSAGE, result.message)
    else if (result.reason === 'not-allowed') await api.showError(IO_OPEN_MESSAGE)
  }

  const importMidiNow = async (target: 'editor' | 'showcase'): Promise<void> => {
    const file = await api.importMidiDialog()
    if (!file.ok) {
      if (file.reason === 'io') await api.showError(IO_OPEN_MESSAGE, file.message)
      return
    }
    const result = importMidi(file.bytes, file.name, randomId)
    if (!result.ok) {
      await api.showError(importErrorMessage(result.error))
      return
    }
    startArrangement(result.project)
    // The summary warns about notes outside the soundfont's range, once that is known.
    void startAudio()
    useUiStore.getState().showImportReport(result.report)
    if (target === 'showcase') showShowcase()
  }

  const exportMidiNow = async (): Promise<void> => {
    commitTyping()
    const { project } = useProjectStore.getState()
    if (!project) return
    const result = await api.exportMidi(exportMidi(project))
    if (!result.ok && result.reason === 'io') {
      await api.showError(SAVE_FAILED_MESSAGE, result.message)
    }
  }

  return {
    confirmLeave: () => queued(confirmLeaveNow),
    save: (saveAs) => queued(() => saveNow(saveAs)),
    openText: (file) => queued(() => openText(file)),
    openFromDialog: () =>
      queued(async () => {
        if (!(await confirmLeaveNow())) return
        await openResult(await api.openFileDialog())
      }),
    openPath: (path) =>
      queued(async () => {
        if (!(await confirmLeaveNow())) return
        await openResult(await api.readFile(path))
      }),
    openInShowcase: (path) =>
      queued(async () => {
        if (!(await confirmLeaveNow())) return
        await openResult(await api.readFile(path), true)
      }),
    importMidi: (target) =>
      queued(async () => {
        if (await confirmLeaveNow()) await importMidiNow(target)
      }),
    exportMidi: () => queued(exportMidiNow),
    thumbnailStored: () => thumbnail,
    close: () =>
      queued(async () => {
        if (!(await confirmLeaveNow())) return
        playback.reset()
        useProjectStore.getState().closeProject()
        useDocumentStore.getState().reset()
        useUiStore.getState().setScreen('start')
      }),
  }
}
