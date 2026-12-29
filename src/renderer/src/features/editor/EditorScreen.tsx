import { useEffect } from 'react'
import { markerPopoverOf, openDrawerOf, useUiStore } from '../../state/ui-store'
import { LookDrawer } from '../look/LookDrawer'
import { KeyEditor } from '../markers/KeyEditor'
import { MeterChangeDialog } from '../markers/MeterChangeDialog'
import { TabPopup } from '../markers/TabPopup'
import { TempoEditor } from '../markers/TempoEditor'
import { ProjectDrawer } from '../project/ProjectDrawer'
import { SoundfontNotice } from '../settings/SoundfontNotice'
import { ShortcutsDrawer } from '../shortcuts/ShortcutsDrawer'
import { Banner } from './Banner'
import { BottomBar } from './BottomBar'
import { EditorCanvas } from './EditorCanvas'
import { registerEditCommands } from './edit-commands'
import { EmptyHint } from './EmptyHint'
import { ImportBanner } from './ImportBanner'
import { Rail } from './Rail'
import { SelectionStrip } from './SelectionStrip'
import { TopBar } from './TopBar'
import styles from './EditorScreen.module.css'

export function EditorScreen(): React.JSX.Element {
  const drawer = useUiStore(openDrawerOf)
  const markerPopover = useUiStore(markerPopoverOf)
  // They share one place, and what was just opened or imported comes first.
  const hasBanner = useUiStore((s) => s.banner !== null || s.importReport !== null)
  useEffect(() => registerEditCommands(), [])
  return (
    <main className={styles.screen}>
      <TopBar />
      <div className={styles.body}>
        <div className={styles.stage}>
          <EditorCanvas />
          <EmptyHint />
          {!hasBanner && <SoundfontNotice />}
          <Banner />
          <ImportBanner />
          <SelectionStrip />
          {drawer === 'project' && <ProjectDrawer />}
          {drawer === 'look' && <LookDrawer />}
          {drawer === 'shortcuts' && <ShortcutsDrawer />}
          {markerPopover?.kind === 'tab' && (
            <TabPopup key={markerPopover.measure} popover={markerPopover} />
          )}
          {markerPopover?.kind === 'tempo' && (
            <TempoEditor key={markerPopover.tick} popover={markerPopover} />
          )}
          {markerPopover?.kind === 'meter' && (
            <MeterChangeDialog key={markerPopover.tick} popover={markerPopover} />
          )}
          {markerPopover?.kind === 'key' && (
            <KeyEditor key={markerPopover.tick} popover={markerPopover} />
          )}
        </div>
        <Rail />
      </div>
      <BottomBar />
    </main>
  )
}
