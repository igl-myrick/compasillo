import { create } from 'zustand'
import { buildTheme, type HandColorKey, type Theme } from '../render/tokens'

// The canvas reads the theme from here; the chrome reads the CSS properties applyTheme
// writes from the same object. theme-sync.ts rebuilds it when hand colors change.
interface ThemeState {
  theme: Theme
  /** A hand color being dragged in the picker: shown everywhere, not yet in the project. */
  preview: { hand: HandColorKey; color: string } | null
  setPreview(preview: ThemeState['preview']): void
  setTheme(theme: Theme): void
}

export const useThemeStore = create<ThemeState>()((set) => ({
  theme: buildTheme(),
  preview: null,
  setPreview: (preview) => {
    set({ preview })
  },
  setTheme: (theme) => {
    set({ theme })
  },
}))
