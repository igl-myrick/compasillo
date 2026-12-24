// Keeps the theme on the open project's hand colors (and the picker's live preview),
// for the canvas (the theme store) and the chrome (CSS properties).
import { applyTheme, type StyleTarget } from '../app/theme'
import { buildTheme } from '../render/tokens'
import { useProjectStore } from './project-store'
import { useThemeStore } from './theme-store'

export const startThemeSync = (
  target: StyleTarget = document.documentElement.style,
): (() => void) => {
  const handColors = () => useProjectStore.getState().project?.tracks[0]?.handColors
  const sync = (): void => {
    const { preview } = useThemeStore.getState()
    const theme = buildTheme({
      ...handColors(),
      ...(preview && { [preview.hand]: preview.color }),
    })
    applyTheme(target, theme)
    useThemeStore.getState().setTheme(theme)
  }
  sync()
  let last = handColors()
  const offProject = useProjectStore.subscribe(() => {
    const next = handColors()
    if (next === last) return
    last = next
    sync()
  })
  const offPreview = useThemeStore.subscribe((s, prev) => {
    if (s.preview !== prev.preview) sync()
  })
  return () => {
    offProject()
    offPreview()
  }
}
