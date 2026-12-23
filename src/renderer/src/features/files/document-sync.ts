// Tells main the open arrangement's path, title and unsaved state, for the window title,
// the macOS edited dot and the close prompt. Sends only when something changed.
import type { DocumentInfo } from '@shared/ipc'
import { isDirty, useDocumentStore } from '../../state/document-store'
import { useProjectStore } from '../../state/project-store'

const current = (): DocumentInfo => {
  const { project } = useProjectStore.getState()
  if (!project) return null
  const { path, typing } = useDocumentStore.getState()
  // Main lets a clean window close unasked, so text still being typed counts as unsaved.
  return { path, title: project.title, dirty: isDirty() || typing }
}

export const startDocumentSync = (): (() => void) => {
  let last: string | null = null
  const push = (): void => {
    const info = current()
    const key = JSON.stringify(info)
    if (key === last) return
    last = key
    window.api.setDocumentState(info)
  }
  const offProject = useProjectStore.subscribe(push)
  const offDocument = useDocumentStore.subscribe(push)
  push()
  return () => {
    offProject()
    offDocument()
  }
}
