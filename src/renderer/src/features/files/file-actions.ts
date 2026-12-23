// Open, save and close. Every way of leaving an arrangement goes through confirmLeave,
// so the unsaved prompt is asked in one place. Main owns the paths and dialogs; this
// side parses and serializes.
import { APP_NAME } from '@shared/constants'
import type { OpenedFile, OpenResult, PreloadApi } from '@shared/ipc'
import { loadProject, serializeProject } from '../../model/persistence'
import { isDirty, startArrangement, useDocumentStore } from '../../state/document-store'
import { useProjectStore } from '../../state/project-store'
import { useUiStore } from '../../state/ui-store'
import { IO_OPEN_MESSAGE, SAVE_FAILED_MESSAGE, loadErrorMessage } from './load-messages'

export type FileApi = Pick<
  PreloadApi,
  'openFileDialog' | 'readFile' | 'saveFile' | 'confirmUnsaved' | 'showError' | 'setDocumentState'
>

export interface FileActions {
  /** Resolves true when it's fine to leave: saved, discarded, or nothing unsaved. */
  confirmLeave(): Promise<boolean>
  save(saveAs: boolean): Promise<boolean>
  openFromDialog(): Promise<void>
  openPath(path: string): Promise<void>
  /** Parses and opens; on failure shows the message and changes nothing. */
  openText(file: OpenedFile): Promise<boolean>
  close(): Promise<void>
}

export const REPAIR_BANNER =
  'There was a problem while loading (overlapping notes), and some notes were trimmed. Save to overwrite.'

/**
 * `commitTyping` commits text still being typed in a field, so a save includes it and
 * the unsaved prompt knows about it.
 */
export const createFileActions = (
  api: FileApi,
  commitTyping: () => void = () => {},
): FileActions => {
  const save = async (saveAs: boolean): Promise<boolean> => {
    commitTyping()
    const { project } = useProjectStore.getState()
    if (!project) return false
    const result = await api.saveFile({ text: serializeProject(project), saveAs })
    if (result.ok) {
      useDocumentStore.getState().markSaved(result.path)
      return true
    }
    if (result.reason === 'io') await api.showError(SAVE_FAILED_MESSAGE, result.message)
    return false
  }

  const confirmLeave = async (): Promise<boolean> => {
    commitTyping()
    if (!isDirty()) return true
    const title = useProjectStore.getState().project?.title ?? ''
    const choice = await api.confirmUnsaved(title)
    if (choice === 'save') return save(false)
    return choice === 'discard'
  }

  const openText = async (file: OpenedFile): Promise<boolean> => {
    const result = loadProject(file.text)
    if (!result.ok) {
      await api.showError(loadErrorMessage(result.error.code, APP_NAME))
      return false
    }
    startArrangement(result.project, { path: file.path, needsSave: result.needsSave })
    if (result.repairs.length > 0) useUiStore.getState().showBanner(REPAIR_BANNER)
    return true
  }

  const openResult = async (result: OpenResult): Promise<void> => {
    if (result.ok) {
      await openText(result.file)
      return
    }
    if (result.reason === 'io') await api.showError(IO_OPEN_MESSAGE, result.message)
    else if (result.reason === 'not-allowed') await api.showError(IO_OPEN_MESSAGE)
  }

  return {
    confirmLeave,
    save,
    openText,
    openFromDialog: async () => {
      if (!(await confirmLeave())) return
      await openResult(await api.openFileDialog())
    },
    openPath: async (path) => {
      if (!(await confirmLeave())) return
      await openResult(await api.readFile(path))
    },
    close: async () => {
      if (!(await confirmLeave())) return
      useProjectStore.getState().closeProject()
      useDocumentStore.getState().reset()
      useUiStore.getState().setScreen('start')
    },
  }
}
