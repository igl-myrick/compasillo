import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Drawer } from '../../components/Drawer'
import { TextField } from '../../components/TextField'
import { setLayout, setMetadata } from '../../model/commands/project'
import type { Layout } from '../../model/types'
import { useReportTyping } from '../../state/document-store'
import { performEdit } from '../../state/editing'
import { useProjectStore } from '../../state/project-store'
import { useSelectionStore } from '../../state/selection-store'
import { useUiStore } from '../../state/ui-store'
import { blockerText, layoutBlockers } from './layout-check'
import { LayoutControl } from './LayoutControl'
import styles from './ProjectDrawer.module.css'

const LAYOUTS: readonly Layout[] = [61, 88, 128]

/** UI_SPEC §8.1. */
export function ProjectDrawer(): React.JSX.Element | null {
  const project = useProjectStore((s) => s.project)
  if (!project) return null
  const blocked = LAYOUTS.flatMap((layout) => {
    const blockers = layoutBlockers(project, layout)
    return blockers ? [{ layout, blockers }] : []
  })

  return (
    <Drawer
      title="Project"
      onClose={() => {
        useUiStore.getState().closePanel('drawer')
      }}
    >
      <div className={styles.fields}>
        <MetadataField
          label="Title"
          value={project.title}
          required
          onCommit={(title) => {
            performEdit(setMetadata, { title })
          }}
        />
        <MetadataField
          label="Composer"
          value={project.composer ?? ''}
          onCommit={(composer) => {
            performEdit(setMetadata, { composer })
          }}
        />
        <MetadataField
          label="Arranger"
          value={project.arranger ?? ''}
          onCommit={(arranger) => {
            performEdit(setMetadata, { arranger })
          }}
        />
        <div className={styles.field}>
          <span className={styles.label}>Keyboard</span>
          <LayoutControl
            value={project.layout}
            onChange={(layout) => {
              performEdit(setLayout, { layout })
            }}
            isDisabled={(layout) => blocked.some((b) => b.layout === layout)}
          />
          {blocked.map(({ layout, blockers }) => (
            <div key={layout} className={styles.blocked}>
              <span>{blockerText(blockers, layout)}</span>
              <Button
                onClick={() => {
                  useSelectionStore.getState().pickNotes(blockers.noteIds)
                }}
              >
                Select them
              </Button>
            </div>
          ))}
        </div>
      </div>
    </Drawer>
  )
}

/** Commits on Enter or on leaving the field, as one undo step. Esc drops the typed text. */
function MetadataField({
  label,
  value,
  required = false,
  onCommit,
}: {
  label: string
  value: string
  required?: boolean
  onCommit: (value: string) => void
}): React.JSX.Element {
  // Null when nothing is being typed: the field then follows the project, undo included.
  const [draft, setDraft] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const missing = required && draft?.trim() === ''

  const commit = (): void => {
    if (draft === null) return
    // A blank title is dropped, so the field goes back to the title it had.
    if (!missing) onCommit(draft)
    setDraft(null)
  }
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })

  // A press on the canvas can close the drawer before the field loses focus, so the
  // text is committed on the press itself.
  const typing = draft !== null
  useReportTyping(typing)
  useEffect(() => {
    if (!typing) return
    const onPointerDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) return
      commitRef.current()
    }
    document.addEventListener('pointerdown', onPointerDown, { capture: true })
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true })
    }
  }, [typing])

  return (
    <div ref={ref} className={styles.field}>
      <TextField
        label={label}
        value={draft ?? value}
        aria-invalid={missing}
        onChange={(e) => {
          setDraft(e.target.value)
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          // Leaving the field commits, and hands Undo back to the arrangement.
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && !missing) e.currentTarget.blur()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
      {missing && (
        <span className={styles.missing} role="status">
          Title required
        </span>
      )}
    </div>
  )
}
