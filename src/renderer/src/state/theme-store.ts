import { create } from 'zustand'
import { buildTheme, type Theme } from '../render/tokens'

// The canvas reads the theme from here; the chrome reads the CSS properties applyTheme
// writes from the same object. Slice 5 rebuilds it when per-project hand colors change.
interface ThemeState {
  theme: Theme
  setTheme(theme: Theme): void
}

export const useThemeStore = create<ThemeState>()((set) => ({
  theme: buildTheme(),
  setTheme: (theme) => {
    set({ theme })
  },
}))
