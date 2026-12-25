import { Drawer } from '../../components/Drawer'
import { useUiStore } from '../../state/ui-store'
import { groupShortcuts } from './shortcut-groups'
import styles from './ShortcutsDrawer.module.css'

export function ShortcutsDrawer(): React.JSX.Element {
  const platform = useUiStore((s) => s.platform)
  const labels = useUiStore((s) => s.keyLabels)
  const groups = groupShortcuts(platform, labels)
  return (
    <Drawer
      title="Keyboard shortcuts"
      onClose={() => {
        useUiStore.getState().closePanel('drawer')
      }}
    >
      {groups.map(({ group, rows }) => (
        <section key={group} className={styles.group}>
          <h3 className={styles.heading}>{group}</h3>
          <dl className={styles.rows}>
            {rows.map((row) => (
              <div key={row.label} className={styles.row}>
                <dt>{row.label}</dt>
                <dd className={styles.keys}>
                  {row.keys.map((k) => (
                    <kbd key={k} className={styles.key}>
                      {k}
                    </kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Drawer>
  )
}
