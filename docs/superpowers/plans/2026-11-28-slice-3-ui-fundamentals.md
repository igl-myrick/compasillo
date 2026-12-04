# Slice 3: UI Fundamentals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** You can launch the app, create an arrangement from the start screen, and scroll and zoom around its empty grid in both views. The native menus, the design tokens and the canvas renderer are all in place for slices 4–7.

**Architecture:**
- A TypeScript token module is the single source of truth for the theme. At startup it writes CSS custom properties for the React chrome, and the canvas reads the same module directly.
- Native menus are built in main from one shortcut table in `src/shared/`. Menu clicks reach the renderer as command IDs over typed IPC. Keys that would steal typing (plain letters, digits, Space, Delete) are handled by the renderer, not registered as accelerators.
- The canvas is drawn by a `Renderer` (Canvas 2D implementation) inside a dirty-flag `requestAnimationFrame` loop. It reads Zustand stores with `getState()`, so React never re-renders per frame.
- All geometry, formatting and parsing is pure TypeScript with node unit tests. React components stay thin, and Playwright verifies them in the built app.

**Tech Stack:** Electron, React 19, Zustand, CSS Modules plus custom properties, Canvas 2D, Zod (IPC validation), Vitest, Playwright.

**Spec:** `UI_SPEC.md` (§2–§6.3, §6.7, §7.3, §8.3, §10, §11), `ARCHITECTURE_SPEC.md` (§9 slice 3, D2, D5–D7, D12) and `CLAUDE.md`. Slices 1 and 2 must be complete; this plan uses slice 2's `createProject`, meter and tempo math, `GRID_TICKS` and the transform from `render/transform.ts` and `render/pitch-axis.ts`.

**Branch:** all work happens on `slice-3/ui-fundamentals`, cut from `main` after slice 2 merged. Never commit to `main`; ask before pushing and before opening the pull request (Task 11, Step 8).

**Maintainer approval needed:** the plan adds four IPC channels (Task 4). `CLAUDE.md` asks for approval before changing IPC contracts, so approving this plan approves them.

## Global Constraints

- **No new dependencies.** There is no jsdom or testing-library, so component logic lives in pure `.ts` modules with node tests, and components are verified by Playwright against the built app.
- Token values are exactly those in `UI_SPEC.md` §3.1–§3.4, pinned in Task 1's test.
- Font: Manrope, weights 400–800, fallback `system-ui, sans-serif`. It ships as separate font files, never inlined as `data:` URIs.
- Music symbols (♩ ♪ ♯ ♭ and dotted forms) are vector paths in both the chrome and the canvas, never font glyphs.
- Copy: short, plain, sentence case. No helper text that repeats a control. Limits appear only when broken, as the reason an action is disabled. The app name always comes from `APP_NAME`.
- React never re-renders per frame. The canvas never calls `getComputedStyle`.
- Editing logic is never written against an orientation. Only `render/viewport.ts` and the transform know which axis is which.
- Shortcut kinds (`UI_SPEC.md` §10.2):
  - Position-based keys (E, R, T, G, Shift+E/R/T/Y, digits 1–7) match `KeyboardEvent.code`.
  - Standard commands match by letter.
  - Any binding without Ctrl/Cmd/Alt, except F-keys, is handled by the renderer and never registered as a menu accelerator.
- Every control is keyboard-reachable with a visible `accent` focus ring. Every button's tooltip includes its shortcut.
- `prefers-reduced-motion` makes chrome animations instant.
- Menu items for later slices exist but are disabled. **On-screen controls for later slices are not rendered**, with one exception: the start screen shows Open… and Import MIDI… disabled, so its layout matches the mockup (plan call).
- Platform-specific code (menus, accelerators, text-field passthrough, wheel and pinch, keyboard layout map) is covered by CI e2e tests and flagged in the slice summary for manual macOS and Linux testing.

## Review Focus

1. **Plain-key accelerators eating typed text.** Typing Space, Backspace, E or 3 into a text field must type the character and trigger nothing else, on all three OSes. On macOS, `registerAccelerator: false` may not stop menu key equivalents. Pinned in Task 7's e2e test, which has a macOS fallback.
2. **Non-US keyboard layouts.** On AZERTY, digit keys produce `&`, `é`, … without Shift. Grid keys must still match by position. Labels that Electron can't use as an accelerator character (é) fall back to the US label. Pinned in Task 3.
3. **Device pixel ratio changes**, such as moving the window to a monitor with different scaling. The canvas must resize its backing store and redraw crisply. Pinned in Task 10 (unit) and Task 11 (e2e: `canvas.width === round(clientWidth × devicePixelRatio)`).
4. **Extreme zoom and scroll.** Zooming past the limits, scrolling before tick 0 or far past the content, Zoom to Fit on an empty arrangement, and wheel events in line mode (Linux) must all clamp, never produce NaN or a blank canvas. Pinned in Task 8.
5. **Meter group input edge cases.** Leading or trailing `+`, spaces, pasted "3 + 3 + 2", a 0 group, a 32 group, 9 groups, 8 groups of 31 (248). Pinned in Task 6.

---

### Task 1: Design tokens, theme and the Manrope font

**Files:**
- Create: `src/renderer/src/render/tokens.ts`, `src/renderer/src/render/tokens.test.ts`
- Create: `src/renderer/src/app/theme.ts`, `src/renderer/src/app/theme.test.ts`, `src/renderer/src/app/global.css`
- Create: `src/renderer/src/assets/fonts/` (font file and `OFL.txt`, supplied by the maintainer)
- Modify: `src/renderer/src/main.tsx`, `electron.vite.config.ts` (renderer `build.assetsInlineLimit: 0`), `THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Produces, in `render/tokens.ts`:
  - `COLOR_TOKENS`: a `const` record keyed by the token names in `UI_SPEC.md` §3.1 (`'bg.gradientTop'`, `'surface.1'`, `'hand.right'`, `'key.frame'`, …). `insertion` resolves to the `text.primary` value.
  - `type ColorToken = keyof typeof COLOR_TOKENS`
  - `TYPE_SCALE = { label: 11, body: 12.5, popoverTitle: 13, dialogTitle: 15, heading: 18, startAction: 24 }`, `SPACE = [4, 6, 8, 10, 12, 14, 16, 24]`, `RADIUS = { chip: 4, control: 6, panel: 8, popover: 10 }`, `SHADOW = { popover: '0 14px 36px rgba(0,0,0,.6)', drawer: '-18px 0 40px rgba(0,0,0,.45)' }`, `MOTION_MS = { hover: 120, drawer: 180 }`, `FONT_FAMILY = 'Manrope, system-ui, sans-serif'`
  - `BACKGROUNDS: Record<'midnight' | 'solid' | 'dusk' | 'deepSea' | 'ember', Background>`, where `Background = { kind: 'linear'; top: string; bottom: string } | { kind: 'solid'; color: string }`, with the §3.2 values
  - `resolveBackground(id: string): Background`. Unknown IDs give Midnight.
  - `noteRadius(keyPx: number): number`: `clamp(round(0.12 × keyPx), 2, 6)`
  - `deriveInk(hex: string): string`. Keeps HSL hue and saturation and sets lightness to 0.15 (plan call). This lands within a few RGB steps of the spec's sample inks `#0a3a35` and `#4a2606`, which are about 22% in HSV value.
  - `type HandColorKey = 'left' | 'right' | 'unassigned'`
  - `interface Theme { colors: Record<ColorToken | 'hand.left.ink' | 'hand.right.ink' | 'hand.unassigned.ink', string> }`
  - `buildTheme(handColors?: Partial<Record<HandColorKey, string>>): Theme`, where an override replaces `hand.*` and its ink is derived from the override
  - `cssVarName(token: string): string`: dots and camelCase become kebab-case with a `--` prefix
- Produces, in `app/theme.ts`: `applyTheme(target: { setProperty(name: string, value: string): void }, theme: Theme): void`, which writes every color plus the size, radius, shadow, motion and font tokens as custom properties. `main.tsx` calls it on `document.documentElement.style` before the first render.

- [ ] **Step 1: Check for the font files.**
  `src/renderer/src/assets/fonts/` must contain the Manrope font file(s) covering weights 400–800 (for example the variable `Manrope-VariableFont_wght.ttf`) and `OFL.txt`. If they're missing, stop and ask the maintainer to add them. Agents don't download assets.

- [ ] **Step 2: Write the failing tests.**
  - `tokens.test.ts`:
    - `COLOR_TOKENS` deep-equals the §3.1 table, with `insertion` equal to `'#dfe5ff'`
    - `resolveBackground('deepSea')` → `{ kind: 'linear', top: '#061417', bottom: '#0c2f33' }`, `resolveBackground('solid')` → `{ kind: 'solid', color: '#10162e' }`, and `resolveBackground('aurora')` deep-equals `BACKGROUNDS.midnight`
    - `noteRadius(10)` → 2, `noteRadius(20)` → 2, `noteRadius(30)` → 4, `noteRadius(60)` → 6
    - `deriveInk('#45d3c4')` is within 6 per RGB channel of `#0a3a35`, and `deriveInk('#f4a259')` within 6 of `#4a2606`. For any input, the result's HSL hue is within 1° of the input's.
    - `cssVarName('bg.gradientTop')` → `'--bg-gradient-top'`, `cssVarName('surface.1')` → `'--surface-1'`, `cssVarName('hand.right.ink')` → `'--hand-right-ink'`
    - `buildTheme({ left: '#3366ff' }).colors['hand.left']` → `'#3366ff'`, and its `'hand.left.ink'` equals `deriveInk('#3366ff')`. `'hand.right'` keeps its default.
  - `theme.test.ts`: `applyTheme` on a recording fake sets `--accent` to `#45d3c4`, `--hand-left-ink`, `--radius-popover` to `10px`, `--font-family` to `FONT_FAMILY`, and one property per color token.

- [ ] **Step 3: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/tokens.test.ts src/renderer/src/app/theme.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 4: Implement the tokens and `applyTheme`.**

- [ ] **Step 5: Wire the font and global styles.**
  - `global.css`: an `@font-face` for Manrope (weights 400–800) from the assets folder, and `body` using `var(--font-family)` with the gradient background.
  - Focus rings: `:focus-visible` gets a 2px `var(--accent)` outline.
  - A `prefers-reduced-motion: reduce` block that sets transitions and animations to 0s.
  - Set the renderer's `build.assetsInlineLimit: 0`, so the font is always emitted as its own file.
  - Add a Manrope entry to `THIRD_PARTY_NOTICES.md` (name, license SIL OFL 1.1, copyright line copied from `OFL.txt`, location of the files). Mark the font as unmodified.

- [ ] **Step 6: Run the tests and checks.**
  Run: `pnpm test && pnpm typecheck && pnpm lint`
  Expected: PASS.

- [ ] **Step 7: Commit.**
  ```bash
  git add -A
  git commit -m "feat(ui): design tokens, theme custom properties and bundled Manrope"
  ```

---

### Task 2: Music glyphs and musical text

**Files:**
- Create: `src/renderer/src/render/glyphs.ts`, `src/renderer/src/render/glyphs.test.ts`
- Create: `src/renderer/src/render/music-text.ts`, `src/renderer/src/render/music-text.test.ts`
- Create: `src/renderer/src/components/Glyph.tsx`

**Interfaces:**
- Consumes: `tempoInBeatUnits`, `beatLengthsTicks` (slice 2 `model/time/meter.ts`), `roundBpm` (`model/time/tempo.ts`), `keySignature`, `displayTonic` (`model/keys.ts`), `Meter`, `Key` (`model/types.ts`).
- Produces, in `render/glyphs.ts`:
  - `type GlyphName = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth' | 'sharp' | 'flat'`
  - `GLYPH_PATHS: Record<GlyphName, string>`: SVG path data in a 0–24 unit box, usable as `<path d>` and `new Path2D(d)`
  - `DOT_PATH: string`: the augmentation dot, drawn to the right of a note glyph
  - `GLYPH_ADVANCE: Record<GlyphName, number>`: the width in units, for layout
- Produces, in `render/music-text.ts`:
  - `type NoteValue = { glyph: 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth'; dotted: boolean }`
  - `noteValueForTicks(ticks: number): NoteValue`: 1920 → whole, 1440 → dotted half, 960 → half, 720 → dotted quarter, 480 → quarter, 360 → dotted eighth, 240 → eighth, 120 → sixteenth. Throws `RangeError` otherwise. Slice 2's `tempoInBeatUnits` only ever returns these values (see its D6 note).
  - `displayTempo(bpm: number, meter: Meter): { unit: NoteValue; value: number }`, following D6 through `tempoInBeatUnits`
  - `toStoredBpm(value: number, meter: Meter): number`: back to quarter notes per minute, via `roundBpm`
  - `tempoLimitsInUnit(meter: Meter): { low: number; high: number }`: 10 and 400 expressed in the display unit. `low` is rounded **up** and `high` **down** to 2 decimals, so both limits are themselves accepted: rounding to the nearest would show 266.67 for 6/8, which stores 400.01 and is refused. Round with a small tolerance (`Math.ceil(x × 100 − 1e-9) / 100`, and likewise for floor) so an exact value isn't pushed a step by floating-point error.
  - `formatMeter(meter: Meter): string`, for example `'3+3+2/8'` or `'4/4'`
  - `formatKeyShort(key: Key): string`, for example `'C♯m'` or `'E♭'` (minor gets `m`)
  - `signatureLabel(signature: number): string`: `0` → `'–'`, `2` → `'2♯'`, `-3` → `'3♭'`
  - `KEY_CHOICES: Record<'major' | 'minor', ReadonlyArray<{ tonic: string; signature: number }>>`: the 13 keys of `UI_SPEC.md` §7.4 in circle-of-fifths order, with ASCII tonics
- `components/Glyph.tsx`: `Glyph({ name, dotted?, size }: { name: GlyphName; dotted?: boolean; size: number })` renders an inline `<svg>` with `aria-hidden`. Text that pairs a glyph with words always carries an accessible label, such as `aria-label="Quarter note equals"`.

`♯` and `♭` appear in strings such as `formatKeyShort`, for the canvas and tests. Chrome components that show those strings render the accidentals as `Glyph`. Task 7's key dropdown does this through a helper `splitAccidentals(text): Array<string | GlyphName>`, exported from `music-text.ts`.

- [ ] **Step 1: Write the failing tests.**
  - `glyphs.test.ts`: every `GlyphName` has a non-empty path that starts with `M`, and every advance is in 1–24.
  - `music-text.test.ts`:
    - `displayTempo(120, 4/4)` → `{ unit: quarter, value: 120 }`
    - `displayTempo(90, 6/8)` → `{ unit: dotted quarter, value: 60 }`
    - `displayTempo(120, 2/2)` → `{ unit: half, value: 60 }`
    - `displayTempo(120, 3+3+2/8)` → `{ unit: eighth, value: 240 }`
    - `displayTempo(120, 6/16)` → `{ unit: dotted eighth, value: 160 }`
    - `displayTempo(120, 3+3/4)` → `{ unit: dotted half, value: 40 }`
    - `displayTempo(120, 5+5/8)` → `{ unit: eighth, value: 240 }` (equal beats of 5 eighths have no single note value, so the denominator is used)
    - `toStoredBpm(60, 6/8)` → 90, and `toStoredBpm(60, 2/2)` → 120
    - `tempoLimitsInUnit(6/8)` → `{ low: 6.67, high: 266.66 }`, and for 4/4 → `{ low: 10, high: 400 }`
    - for every meter in Task 6's `COMMON_METERS`, plus 3+3/4 and 3+3+2/8: `toStoredBpm(low)` is at least 10 and `toStoredBpm(high)` at most 400
    - `formatMeter({ numerator: 8, denominator: 8, groups: [3, 3, 2] })` → `'3+3+2/8'`
    - `formatKeyShort({ tonic: 'C#', mode: 'minor' })` → `'C♯m'`
    - `signatureLabel(-6)` → `'6♭'`
    - `KEY_CHOICES.major.map(k => k.tonic)` → `['C','G','D','A','E','B','F#','Gb','Db','Ab','Eb','Bb','F']`, with signatures `[0,1,2,3,4,5,6,-6,-5,-4,-3,-2,-1]`
    - `KEY_CHOICES.minor.map(k => k.tonic)` → `['A','E','B','F#','C#','G#','D#','Eb','Bb','F','C','G','D']`, with the same signatures
    - every `KEY_CHOICES` entry's `signature` equals `keySignature` of that key
    - `splitAccidentals('F♯m')` → `['F', 'sharp', 'm']`

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/glyphs.test.ts src/renderer/src/render/music-text.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `glyphs.ts`, `music-text.ts` and `Glyph.tsx`.**
  Draw the paths by hand as simple filled shapes: oval heads tilted about 20°, stems, flags. They must read clearly at 12px.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/render src/renderer/src/components
  git commit -m "feat(ui): vector music glyphs and tempo, meter and key text"
  ```

---

### Task 3: Central shortcut table and key matching

**Files:**
- Create: `src/shared/shortcuts.ts`, `src/shared/shortcuts.test.ts`
- Create: `src/renderer/src/app/keymap.ts`, `src/renderer/src/app/keymap.test.ts`

**Interfaces:**
- Produces, in `@shared/shortcuts`:
  ```ts
  type Platform = 'darwin' | 'win32' | 'linux'
  type CommandId =
    | 'file.new' | 'file.open' | 'file.import' | 'file.export' | 'file.save' | 'file.saveAs' | 'file.close' | 'app.settings'
    | 'edit.undo' | 'edit.redo' | 'edit.cut' | 'edit.copy' | 'edit.paste' | 'edit.duplicate' | 'edit.delete'
    | 'edit.selectAll' | 'edit.deselect' | 'edit.addChange' | 'edit.nudge' | 'edit.nudgeFar'
    | 'hand.active.left' | 'hand.active.right' | 'hand.active.flip'
    | 'hand.set.left' | 'hand.set.right' | 'hand.set.flip' | 'hand.set.unassigned' | 'notes.split'
    | 'grid.64th' | 'grid.32nd' | 'grid.16th' | 'grid.eighth' | 'grid.quarter' | 'grid.half' | 'grid.whole'
    | 'grid.triplet' | 'grid.snap'
    | 'view.falling' | 'view.roll' | 'view.switch' | 'view.zoomIn' | 'view.zoomOut' | 'view.zoomFit'
    | 'view.followPlayhead' | 'view.project' | 'view.look' | 'view.showcase' | 'view.fullScreen'
    | 'playback.toggle' | 'playback.toStart' | 'playback.goTo' | 'playback.audition'
    | 'help.shortcuts' | 'help.credits' | 'help.about'
  type Binding =
    | { kind: 'position'; code: string; shift?: true }                 // renderer-handled, matched on event.code
    | { kind: 'key'; key: string }                                     // renderer-handled named key, no modifiers
    | { kind: 'letter'; key: string; mod?: true; shift?: true; macCtrl?: true }  // registered accelerator
  type ShortcutGroup = 'Hands' | 'Grid' | 'Editing' | 'Playback' | 'View' | 'File'
  interface ShortcutEntry { id: CommandId; group: ShortcutGroup; label: string; bindings: Binding[]; platforms?: Platform[] }
  SHORTCUTS: readonly ShortcutEntry[]
  bindingsFor(id: CommandId, platform: Platform): Binding[]
  isRendererHandled(b: Binding): boolean   // 'position' and 'key' kinds
  US_LABELS: Readonly<Record<string, string>> // 'KeyE' → 'E', 'Digit1' → '1', …
  ```
  `mod` means Ctrl, or Cmd on macOS. `macCtrl` is the literal Control key on macOS (for Ctrl+Cmd+F). `key` bindings match `event.key`, with `' '` read as `'Space'`, so a numpad Delete with Num Lock off still counts. `label` is the Shortcuts-drawer wording:
  - Hands: "Active hand: left", "Active hand: right", "Active hand: flip", "Set hand: left", "Set hand: right", "Set hand: flip", "Set hand: unassigned"
  - Grid: "Grid: 64th" … "Grid: whole", "Triplet", "Snap to grid"
  - Everything else: its menu item's label without the ellipsis ("Go to measure", "Zoom to fit")

  Menu item labels are defined in `main/menu.ts` (Task 4).
- The table holds exactly the bindings in `UI_SPEC.md` §10.1, plus arrows:
  - **File:**
    - New `mod+N`, Open `mod+O`, Import `mod+I`, Export `mod+E`
    - Save `mod+S`, Save As `mod+shift+S`, Close `mod+W`
    - Settings `mod+,`
  - **Editing:**
    - Undo `mod+Z`
    - Redo `mod+shift+Z`, plus `mod+Y` on win32 and linux only
    - Cut, Copy, Paste: `mod+X`, `mod+C`, `mod+V`
    - Duplicate `mod+D`
    - Delete: keys `Delete` and `Backspace`
    - Select All `mod+A`, Deselect: key `Escape`
    - Add change (no binding)
    - `edit.nudge`: keys `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`, label "Move selection"
    - `edit.nudgeFar`: `mod+` each arrow, label "Move by an octave or measure"
  - **Hands:**
    - Active hand: position `KeyE`, `KeyR`, `KeyT`
    - Set hand: position `KeyE`, `KeyR`, `KeyT`, `KeyY`, each with `shift`
    - Split by pitch (no binding)
  - **Grid:**
    - position `Digit1`…`Digit7` for 64th…whole
    - Triplet: letter `mod+3`, per §10.2's list (see note below)
    - Snap: position `KeyG`
  - **View:**
    - Switch view `mod+shift+F`
    - Zoom in `mod+=`, Zoom out `mod+-`, Zoom to fit `mod+0`
    - Showcase: letter `F5`
    - Full screen: `F11` on win32 and linux, `macCtrl+mod+F` on darwin
    - Falling, Roll, Follow playhead, Project, Look: no binding
  - **Playback:**
    - Play/pause: key `Space`, Back to start: key `Home`
    - Go to measure `mod+G`
    - Audition (no binding)
  - **Help:** Shortcuts `mod+/`. Credits and About have no binding.
- `Grid › Triplet` is letter-based per the spec's §10.2 list, while the grid digits are position-based. On AZERTY that means Ctrl+3 is a different physical key from the digit 3. This is recorded as-is; raise it with the maintainer before slice 4 wires the grid keys.
- Produces, in `app/keymap.ts`:
  - `interface KeyLike { code: string; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }`
  - `matchRendererKey(e: KeyLike, platform: Platform): CommandId | null`. Considers only renderer-handled bindings. Any Ctrl, Cmd or Alt (except `edit.nudgeFar`'s `mod`) means no match.
  - `shouldHandleKey(e: KeyLike, targetIsEditable: boolean): boolean`. False in editable targets, except `Escape`.
  - `type KeyLabels = Readonly<Record<string, string>>`: from `navigator.keyboard.getLayoutMap()`, possibly empty
  - `labelForCode(code: string, labels: KeyLabels): string`: the layout's character, uppercased, else `US_LABELS[code]`
  - `formatBinding(b: Binding, platform: Platform, labels: KeyLabels): string`. Windows and Linux: `'Ctrl+Shift+Z'`, `'Shift+E'`, `'Space'`. macOS: symbols in the order ⌃⌥⇧⌘, `'⇧⌘Z'`, `'⌃⌘F'`.
  - `readKeyLabels(): Promise<KeyLabels>`: wraps `navigator.keyboard.getLayoutMap()` behind a narrow local type, and returns `{}` when unavailable or on error

- [ ] **Step 1: Write the failing tests.**
  - `shortcuts.test.ts`:
    - On each platform, no two entries share an identical binding. `hand.active.left`'s `KeyE` and `hand.set.left`'s `shift+KeyE` count as different.
    - Every `letter` binding has `mod` or is an F-key (`/^F\d+$/`), so no plain letter is ever registered.
    - The set of position codes is exactly `KeyE KeyR KeyT KeyY KeyG Digit1 … Digit7`.
    - `bindingsFor('edit.redo', 'darwin')` has 1 binding, and on `'win32'` it has 2.
    - `bindingsFor('view.fullScreen', 'darwin')` → `[{ kind: 'letter', key: 'F', mod: true, macCtrl: true }]`
  - `keymap.test.ts`:
    - `{ code: 'KeyE', key: 'e' }` → `'hand.active.left'`, and with `shiftKey` → `'hand.set.left'`
    - AZERTY: `{ code: 'Digit1', key: '&' }` → `'grid.64th'`, and `{ code: 'Digit7', key: 'è' }` → `'grid.whole'`
    - `{ code: 'KeyE', ctrlKey: true }` → `null`, and `{ code: 'KeyE', altKey: true }` → `null`
    - `{ code: 'Space', key: ' ' }` → `'playback.toggle'`, `Backspace` → `'edit.delete'`, `Escape` → `'edit.deselect'`
    - `{ code: 'ArrowUp', key: 'ArrowUp', ctrlKey: true }` on win32 → `'edit.nudgeFar'`. On darwin it needs `metaKey`.
    - `shouldHandleKey(space, true)` → false, and `shouldHandleKey(escape, true)` → true
    - `labelForCode('Digit1', { Digit1: '&' })` → `'&'`, `labelForCode('KeyE', {})` → `'E'`
    - `formatBinding(mod+shift+Z)` → `'Ctrl+Shift+Z'` on win32 and `'⇧⌘Z'` on darwin
    - `formatBinding(position shift+KeyY, 'linux', { KeyY: 'z' })` → `'Shift+Z'` (QWERTZ)

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/shared/shortcuts.test.ts src/renderer/src/app/keymap.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement both modules.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/shared src/renderer/src/app
  git commit -m "feat(ui): central shortcut table with position- and letter-based matching"
  ```

---

### Task 4: Native menus and menu IPC

**Files:**
- Create: `src/main/menu.ts`, `src/main/menu.test.ts`
- Modify: `src/shared/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`
- Create: `src/renderer/src/app/menu-bridge.ts`

**Interfaces:**
- Consumes: Task 3 (`SHORTCUTS`, `CommandId`, `Binding`, `Platform`, `US_LABELS`).
- Produces, in `@shared/ipc` (new channels; this is the IPC change that needs approval):
  | Channel | Direction | Payload |
  |---|---|---|
  | `menu:command` | main → renderer | `CommandId` |
  | `menu:set-state` | renderer → main | `MenuState = { enabled: CommandId[]; checked: CommandId[] }` |
  | `menu:set-text-focus` | renderer → main | `boolean` |
  | `menu:set-key-labels` | renderer → main | `Record<string, string>` (only codes used by position bindings are kept) |

  Each renderer → main payload has a Zod schema in `@shared/ipc`. Main drops invalid payloads, including unknown `CommandId`s.
- Produces, on `window.api`: `onMenuCommand(cb: (id: CommandId) => void): () => void`, `setMenuState(s: MenuState): void`, `setTextFocus(focused: boolean): void`, `setKeyLabels(labels: Record<string, string>): void`.
- Produces, in `main/menu.ts`:
  - `buildMenuTemplate(input: { platform: Platform; appName: string; state: MenuState; labels: Record<string, string>; dispatch: (id: CommandId) => void }): MenuItemConstructorOptions[]` (type-only import from `electron`)
  - `acceleratorFor(b: Binding, platform: Platform, labels: Record<string, string>): string`. Position keys use the layout label if Electron accepts it as an accelerator key (`A–Z`, `0–9` and the punctuation Electron lists), otherwise the US label.
  - `TEXT_COMMANDS: ReadonlySet<CommandId>` = undo, redo, cut, copy, paste, selectAll
- Menu structure, labels and order follow `UI_SPEC.md` §10.1, with item `id` = `CommandId`.
  - **macOS:** the app menu holds About (`help.about`), Settings… (`app.settings`), Hide (role `hide`) and Quit (role `quit`). File has no Settings or Exit, and Help has no About. A standard Window menu (role `windowMenu`) is added (plan call: platform convention).
  - **Windows/Linux:** File ends with Settings… and Exit (role `quit`). Help ends with About.
  - **Edit:** "Add Tempo / Meter / Key Change…" is one item (`edit.addChange`). Arrow entries have no menu item.
  - **Notes:** Active Hand ▸, Set Hand ▸ and Grid ▸ submenus, Split by Pitch…, and Snap to Grid (checkbox).
  - **View:** Falling Notes and Piano Roll are radio items. "Switch View" (Ctrl+Shift+F) is a separate item (plan call: radio items can't share one accelerator). Follow Playhead is a checkbox. Full Screen uses role `togglefullscreen`, with the table's accelerator.
  - **Playback:** Audition Notes is a checkbox.
- Item rules:
  - Each item is enabled iff its ID is in `state.enabled`. The exception is `TEXT_COMMANDS`, which are always enabled so text fields keep working.
  - Checked iff the ID is in `state.checked`.
  - The accelerator is the entry's first binding for the platform.
  - Renderer-handled bindings get `registerAccelerator: false`.
- `main/index.ts`:
  - It keeps `textFocus` per window and rebuilds the menu on `menu:set-state` and `menu:set-key-labels`.
  - `dispatch(id)` calls the matching `webContents` method when `id` is in `TEXT_COMMANDS` and `textFocus` is true (`undo`, `redo`, `cut`, `copy`, `paste`, `selectAll`). Otherwise it sends `menu:command`.
  - On window creation it calls `webContents.setVisualZoomLevelLimits(1, 1)`, so pinch and Ctrl+wheel never zoom the page.
- `app/menu-bridge.ts`:
  - `startMenuBridge(run: (id: CommandId) => void): () => void` subscribes to `onMenuCommand`.
  - It tracks focus with `focusin`/`focusout` on `document`. An element counts as editable if it's an `input` (except buttons, checkboxes and radios), a `textarea`, or `contentEditable`. Changes go to `setTextFocus`.
  - It sends `readKeyLabels()` at start and on every `window` `focus`.

- [ ] **Step 1: Write the failing tests** (`menu.test.ts`, node).
  - For darwin, the first menu's label is `appName` and contains items `help.about`, `app.settings`, and roles `hide` and `quit`. File has no `app.settings`.
  - For win32, File's last item has role `quit`, `app.settings` is in File, and Help contains `help.about`.
  - With `state.enabled = ['file.new']`: `file.new` is enabled, `file.close` and `view.zoomIn` are disabled, and `edit.copy` is enabled (a text command).
  - The item `hand.active.left` has accelerator `'E'` and `registerAccelerator: false`. `playback.toggle` has accelerator `'Space'` and `registerAccelerator: false`. `edit.undo` has `'CmdOrCtrl+Z'` with the accelerator registered.
  - `acceleratorFor(position Digit2, 'win32', { Digit2: 'é' })` → `'2'`, and `acceleratorFor(position Digit1, 'win32', { Digit1: '&' })` → `'&'`.
  - `view.fullScreen` on darwin → `'Ctrl+Cmd+F'`, on linux → `'F11'`.
  - Clicking `view.zoomIn` calls `dispatch('view.zoomIn')`.
  - The IPC schema rejects `{ enabled: ['nope'], checked: [] }`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/main/menu.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement the IPC additions, the preload API, `menu.ts`, the main wiring and `menu-bridge.ts`.**
  The preload still imports only `electron` and `@shared/*`.

- [ ] **Step 4: Run the tests and checks.**
  Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm build && pnpm test:e2e`
  Expected: PASS. Slice 1's launch test still passes.

- [ ] **Step 5: Commit.**
  ```bash
  git add -A
  git commit -m "feat(menus): native menus from the shortcut table, menu ipc and text-field passthrough"
  ```

---

### Task 5: App shell, stores, command dispatch and the start screen

**Files:**
- Create: `src/renderer/src/state/ui-store.ts`, `src/renderer/src/state/project-store.ts`
- Create: `src/renderer/src/app/commands.ts`, `src/renderer/src/app/commands.test.ts`, `src/renderer/src/app/keyboard.ts`
- Create: `src/renderer/src/features/start/StartScreen.tsx`, `StartScreen.module.css`
- Create: `src/renderer/src/components/Button.tsx`, `Button.module.css`
- Modify: `src/renderer/src/App.tsx` (move to `src/renderer/src/app/App.tsx` if slice 1 left it at `src/renderer/src/`), `src/renderer/src/main.tsx`
- Create: `tests/e2e/start.spec.ts`

**Interfaces:**
- Consumes: Tasks 3, 4, slice 2 `Project`.
- Produces:
  - `ui-store.ts`: `useUiStore` with `{ screen: 'start' | 'editor'; dialog: null | 'newArrangement'; drawer: null | 'shortcuts'; setScreen; openDialog; closeDialog; toggleDrawer(d) }`
  - `project-store.ts`: `useProjectStore` with `{ project: Project | null; openProject(p: Project): void; closeProject(): void }`. Edits arrive in slice 4 through commands and history. This store only replaces the whole project.
  - `commands.ts`:
    - `type CommandContext = { hasArrangement: boolean; dialogOpen: boolean }`
    - `registerCommand(id: CommandId, handler: () => void, isEnabled?: (ctx: CommandContext) => boolean): void`
    - `runCommand(id: CommandId): void` runs the handler only when registered and enabled
    - `menuStateFor(ctx: CommandContext, checked: CommandId[]): MenuState`
    - `startCommandSync(): () => void` pushes `menuStateFor` through `setMenuState` whenever the stores change
  - `keyboard.ts`: `startKeyboard(platform: Platform): () => void`. One `keydown` listener on `window`: `shouldHandleKey` → `matchRendererKey` → `runCommand`, calling `preventDefault` on a match.
  - `Button.tsx`: `Button({ variant: 'primary' | 'secondary' | 'ghost', shortcut?: CommandId, … })`. Its tooltip (`title`) is the label plus the formatted shortcut, for example "Zoom in (Ctrl+=)", read through `formatBinding` with the current platform and labels.
- Slice 3 registers these commands:
  - `file.new`: always enabled; opens the new-arrangement dialog
  - `file.close`: enabled with an arrangement; returns to the start screen and clears the project
  - `help.shortcuts`
  - `edit.deselect`: closes an open drawer, otherwise nothing yet
  - Task 11 adds the view commands.
  - While a dialog is open, every command except text commands is disabled.
- The platform comes from `window.api.getAppInfo()` once at startup and is kept in `ui-store`. It's never read from the user agent.
- **Start screen** (`UI_SPEC.md` §5):
  - Centered wordmark from `APP_NAME`. No tagline.
  - Three large actions: **+ New arrangement**, plus **Open…** and **Import MIDI…** shown disabled.
  - A footer with the version from `getAppInfo`.
  - No recent list, Settings or Credits links yet (slices 5 and 7).
  - Type size `TYPE_SCALE.startAction` for the actions.

- [ ] **Step 1: Write the failing tests.**
  - `commands.test.ts`:
    - A handler registered with `isEnabled: ctx => ctx.hasArrangement` doesn't run from `runCommand` when `hasArrangement` is false, and runs when it's true.
    - `menuStateFor({ hasArrangement: false, dialogOpen: false }, [])` includes `file.new` and not `file.close`.
    - With `dialogOpen: true`, `enabled` is empty.
    - Unregistered IDs are never enabled.
  - `tests/e2e/start.spec.ts`:
    - Launch shows a heading with text `APP_NAME`.
    - "Open…" and "Import MIDI…" are disabled, and "New arrangement" is enabled.
    - In main, `Menu.getApplicationMenu().getMenuItemById('file.close').enabled` is `false`, and `file.new` is `true`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/app/commands.test.ts`, then `pnpm build && pnpm test:e2e`
  Expected: FAIL.

- [ ] **Step 3: Implement the stores, dispatch, keyboard listener, `Button` and the start screen.**
  Wire `App.tsx` to switch on `screen`, and start the menu bridge, command sync and keyboard in `main.tsx`. The New button calls `runCommand('file.new')`, so buttons and menus share one path.

- [ ] **Step 4: Run the tests to verify they pass.**
  Run: `pnpm test && pnpm build && pnpm test:e2e`
  Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add -A
  git commit -m "feat(ui): app shell, command dispatch and start screen"
  ```

---

### Task 6: Meter editor

**Files:**
- Create: `src/renderer/src/features/meter-editor/meter-input.ts`, `meter-input.test.ts`
- Create: `src/renderer/src/features/meter-editor/MeterEditor.tsx`, `MeterEditor.module.css`
- Create: `src/renderer/src/components/Dialog.tsx`, `Dialog.module.css`, `src/renderer/src/components/Segmented.tsx`, `Segmented.module.css`

**Interfaces:**
- Consumes: `Meter`, `LIMITS`, `METER_DENOMINATORS` (slice 2), `formatMeter` (Task 2).
- Produces, in `meter-input.ts`:
  ```ts
  type MeterDraft = { mode: 'number' | 'group'; numeratorText: string; groupRaw: string; denominator: 2 | 4 | 8 | 16 }
  draftFromMeter(meter: Meter): MeterDraft          // groups → mode 'group', with groupRaw '3+3+2'
  parseMeterDraft(d: MeterDraft): { ok: true; meter: Meter } | { ok: false; reason: string }
  groupDisplay(raw: string): string                 // what the field shows
  groupInput(raw: string, typed: string): string    // a keystroke appended at the end
  groupBackspace(raw: string): string
  groupTotal(d: MeterDraft): number | null          // for the "= 7" hint; null when invalid
  COMMON_METERS: readonly Meter[]                    // row by row, 2 per row: 4/4 12/8, 3/4 9/8, 2/4 6/8, 2/2 5/8 (UI_SPEC §7.3)
  ```
- **Group input rules** (`UI_SPEC.md` §7.3; plan call: editing happens only at the end of the field):
  - `raw` is *digit mode* until it contains `+` or a space, and *explicit* after that.
  - **Digit mode:** each digit is a group, and the display joins them with `+` (`'223'` → `'2+2+3'`). Backspace removes the last digit (and so its plus).
  - **Explicit mode:** typed `+` or space become `+`. Runs of separators collapse, and empty segments are ignored. Backspace removes the last character.
  - `groupInput` ignores anything other than digits, `+` and space.
  - Pasted text goes through `groupInput` one character at a time.
- **Refusal reasons** (exact copy):
  - number mode, empty: "Enter a number"
  - number outside 1–31: "Use 1–31"
  - fewer than 2 groups: "At least 2 groups"
  - more than 8: "At most 8 groups"
  - any group 0 or above 31: "Groups are 1–31"

  The 248 total can't be exceeded within these rules (8 × 31), so it has no message.
- `Dialog.tsx`: wraps a native `<dialog>` opened with `showModal()`, so focus is trapped and it sits in the top layer. Props: `title`, `onClose`, `children`, `footer`. The `cancel` event (Esc) calls `onClose` and stops propagation. Focus returns to the opener on close. Radius `RADIUS.popover`, shadow `SHADOW.popover`. Dialogs stack, so the meter editor opens over the new-arrangement dialog.
- `Segmented.tsx`: `Segmented<T extends string>({ options: { value: T; label: ReactNode; disabled?: boolean }[]; value: T; onChange; ariaLabel })`. A radio group with arrow-key navigation.
- `MeterEditor.tsx`: `MeterEditor({ initial: Meter; title: string; onApply(m: Meter): void; onCancel(): void; onRemove?: () => void })`. Layout per §7.3 and `docs/ui-mockups/meter-editor.html`:
  - a Number | Group switch, the stacked signature (numerator field over the 2, 4, 8, 16 choices) and the hint "= N" in group mode
  - **Common** on the right, 2 per row in `COMMON_METERS` order: the left column is 4/4, 3/4, 2/4, 2/2 and the right is 12/8, 9/8, 6/8, 5/8. Clicking one sets it and clears grouping.
  - Apply is disabled with the reason shown in its place
  - Remove shows only when `onRemove` is passed
  - Enter applies; Esc cancels
  - The new-arrangement dialog passes the title "Meter" (plan call); slice 5 passes "Meter · measure N".

- [ ] **Step 1: Write the failing tests** (`meter-input.test.ts`).
  - `groupDisplay('223')` → `'2+2+3'`, `groupDisplay('12+11+10')` → `'12+11+10'`, `groupDisplay('3 + 3 + 2')` → `'3+3+2'`, `groupDisplay('+3++3+')` → `'3+3'`
  - Typing `'2'`, `'2'`, `'3'` from `''` gives raw `'223'`. `groupBackspace('223')` → `'22'`, and `groupBackspace('12+11+10')` → `'12+11+1'`.
  - `groupInput('3', 'x')` → `'3'`
  - Parsing in group mode with denominator 8:
    - `'223'` → `{ numerator: 7, denominator: 8, groups: [2, 2, 3] }`
    - `'12+11+10'` → numerator 33
    - `'7'` → "At least 2 groups"
    - `'111111111'` → "At most 8 groups"
    - `'32+1'` → "Groups are 1–31"
    - `'0+3'` → "Groups are 1–31"
    - eight `31`s → numerator 248, ok
  - Parsing in number mode: `''` → "Enter a number", `'0'` → "Use 1–31", `'32'` → "Use 1–31", `'7'` with 8 → `{ numerator: 7, denominator: 8 }` (no `groups` key)
  - `draftFromMeter({ numerator: 8, denominator: 8, groups: [3, 3, 2] })` → mode `'group'`, `groupDisplay` `'3+3+2'`. Parsing that draft gives the same meter back.
  - `COMMON_METERS.map(formatMeter)` → `['4/4','12/8','3/4','9/8','2/4','6/8','2/2','5/8']`

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/features/meter-editor`
  Expected: FAIL.

- [ ] **Step 3: Implement `meter-input.ts`, then `Dialog`, `Segmented` and `MeterEditor`.**
  The numerator field in group mode is a controlled `<input>`. Its `beforeinput` handler routes insertions through `groupInput` and deletions through `groupBackspace`, and keeps the caret at the end.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/features/meter-editor src/renderer/src/components
  git commit -m "feat(ui): meter editor with beat-group typing, dialog and segmented controls"
  ```

---

### Task 7: New-arrangement dialog

**Files:**
- Create: `src/renderer/src/features/new-arrangement/draft.ts`, `draft.test.ts`
- Create: `src/renderer/src/features/new-arrangement/NewArrangementDialog.tsx`, `NewArrangementDialog.module.css`
- Create: `src/renderer/src/components/Select.tsx`, `Select.module.css`, `src/renderer/src/components/TextField.tsx`, `TextField.module.css`
- Create: `tests/e2e/new-arrangement.spec.ts`

**Interfaces:**
- Consumes: Tasks 2, 5, 6. Slice 2's `createProject`, `NewProjectOptions`, `randomId`, `LAYOUT_RANGES` (and `sequentialIds` in tests). `createProject` throws `RangeError` on options the schema rejects, so `validateDraft` must never pass a draft that would throw.
- Produces, in `draft.ts`:
  ```ts
  type NewArrangementDraft = { title: string; composer: string; arranger: string; layout: Layout; meter: Meter; key: Key; tempoText: string; shownBpm: number | null }
  initialDraft(): NewArrangementDraft   // 'Untitled', '', '', 88, 4/4, C major, '120', shownBpm 120
  withTempoText(d: NewArrangementDraft, text: string): NewArrangementDraft   // clears shownBpm
  withMeter(d: NewArrangementDraft, meter: Meter): NewArrangementDraft
  validateDraft(d: NewArrangementDraft): { ok: true; options: NewProjectOptions } | { ok: false; reason: string }
  QUICK_METERS: readonly Meter[]        // 4/4, 3/4, 12/8
  ```
- **`withMeter`** (plan call): the tempo field shows the stored quarter-note tempo in the new meter's unit, so the speed doesn't silently change (4/4 `'120'` → 12/8 `'80'`).
  - `shownBpm` is the stored tempo the text was generated from. `withMeter` converts from `shownBpm` when it's set, otherwise from the typed text if it's valid, and sets `shownBpm` to that source. Converting from the stored value, not from the converted text, means switching meters back and forth never creeps: 4/4 `'100'` → 6/8 `'66.67'` → 4/4 gives `'100'`, not `'100.01'`.
  - If the text is invalid, it's kept as typed and `shownBpm` stays null.
  - Typing in the field goes through `withTempoText`, which clears `shownBpm`.
- **Refusal reasons** (exact copy):
  - blank title: "Title required"
  - tempo not a number: "Enter a tempo"
  - more than 2 decimals: "Use at most 2 decimals"
  - stored value outside 10–400: "Tempo must be {low}–{high}", using `tempoLimitsInUnit`. The check uses the value `createProject` will store: `shownBpm` when set, otherwise `toStoredBpm(value, meter)` (already rounded by `roundBpm`).
- In `options`, empty composer and arranger are omitted. The title is trimmed.
- `TextField.tsx`: label, input and an optional `autoSelect` (select all on mount).
- `Select.tsx`: `Select<T>({ value: T; options: { value: T; label: ReactNode }[]; onChange; ariaLabel })`. A button showing the current label, which opens a listbox popover below it. Arrow keys, Enter and Esc work, typing a letter jumps to it, and clicking outside closes it.
- **Dialog content** (`UI_SPEC.md` §5.1, `docs/ui-mockups/start-and-new-project.html`):
  - Title (autoSelect), Composer and Arranger.
  - **Keyboard:** `Segmented` with "61 C2–C7", "88 A0–C8" and "128 Extended".
  - **Meter:** `Segmented` with 4/4, 3/4, 12/8 and More…. When the meter isn't a quick pick, the More… segment shows that meter (for example "7/8") and is selected (plan call). Clicking More… opens `MeterEditor`.
  - **Key:** a `Select` of `KEY_CHOICES[mode]`, each labeled with tonic and `signatureLabel` (accidentals as `Glyph`), plus a Major | Minor `Segmented`. Switching mode keeps the same position in the list, which is the relative key.
  - **Tempo:** the unit glyph (dotted where needed), "=", and a numeric text field.
  - **Footer:** Cancel and Create. Create is disabled with the reason in its place. Enter creates.
- On Create, `useProjectStore.openProject(createProject(options, randomId))`, the screen becomes `'editor'`, and the dialog closes. From the Editor, File › New replaces the current arrangement without a prompt; slice 5 adds the unsaved-changes prompt.

- [ ] **Step 1: Write the failing tests.**
  - `draft.test.ts`:
    - `validateDraft(initialDraft())` → ok with `{ title: 'Untitled', layout: 88, meter: 4/4, key: C major, bpm: 120 }` and no `composer` key
    - title `'  '` → "Title required"
    - `withMeter(initialDraft(), 12/8).tempoText` → `'80'`
    - 6/8 with `'60'` → `bpm: 90`
    - 6/8 with `'300'` → "Tempo must be 6.67–266.66", and with `'266.67'` the same reason
    - 6/8 with `'266.66'` → `bpm: 399.99`, and with `'6.67'` → `bpm: 10.01`
    - `withTempoText(initialDraft(), '100')`, then `withMeter` 6/8 → `'66.67'`, then `withMeter` 4/4 → `'100'`. Validating the 6/8 draft gives `bpm: 100`.
    - for any draft `validateDraft` accepts, `createProject(options, sequentialIds())` doesn't throw. Checked over every quick and common meter, each key in `KEY_CHOICES`, each layout, and tempos at both limits.
    - 3+3+2/8 with `'240'` → `bpm: 120`
    - 2/2 with `'60'` → `bpm: 120`
    - `'120.555'` → "Use at most 2 decimals"
    - `'abc'` → "Enter a tempo"
    - `withMeter` on text `'abc'` keeps `'abc'`
  - `tests/e2e/new-arrangement.spec.ts` (**Review Focus 1**):
    - Open the dialog from the start screen. The title field is focused with "Untitled" selected.
    - Type `Space test e3` with the keyboard, then Backspace once. The field reads `Space test e`, nothing else happened (still on the start screen, dialog open), and no menu command fired. Check that by registering a spy in the page.
    - Select all through the menu item (`getMenuItemById('edit.selectAll').click()` in main) and type `X`. The field reads `X`.
    - Press `ControlOrMeta+A` and type `Y`. The field reads `Y`.
    - Clear the title: Create is disabled and "Title required" shows.
    - Pick 3/4, then More… → Group, type `223` with denominator 8, and Apply. The More… segment reads "2+2+3/8".
    - Choose key D (2♯), enter title "Smoke", and press Enter. The Editor screen shows "Smoke".
  - If the macOS CI job shows Space, Backspace or E typed into the field triggering a menu command, change `buildMenuTemplate` on darwin to leave the accelerator off renderer-handled items. The Shortcuts drawer and tooltips still show those keys. Record that fallback in `UI_SPEC.md` §10.2 as a platform note, and flag it in the slice summary.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/features/new-arrangement`, then `pnpm build && pnpm test:e2e`
  Expected: FAIL.

- [ ] **Step 3: Implement `draft.ts`, `TextField`, `Select` and the dialog.**

- [ ] **Step 4: Run the tests to verify they pass.**
  Run: `pnpm test && pnpm build && pnpm test:e2e`
  Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add -A
  git commit -m "feat(ui): new-arrangement dialog with meter, key and tempo"
  ```

---

### Task 8: Viewport math and the view store

**Files:**
- Create: `src/renderer/src/render/viewport.ts`, `src/renderer/src/render/viewport.test.ts`
- Create: `src/renderer/src/render/wheel.ts`, `src/renderer/src/render/wheel.test.ts`
- Create: `src/renderer/src/state/view-store.ts`

**Interfaces:**
- Consumes: slice 2 `Orientation`, `ViewParams`, `Rect`, `uniformPitchAxis`, `keyboardPitchAxis`, `PitchAxis`, `LAYOUT_RANGES`, `MAX_TICK`, `measureLengthTicks`, `nextMeasureStartAtOrAfter`, `GRID_TICKS`, `DEFAULT_GRID`.
- Produces, in `viewport.ts` (all values are plan calls unless the spec gives them):
  ```ts
  ZOOM_LIMITS = { min: 0.01, max: 1 }          // px per tick: a quarter note spans 4.8–480px
  DEFAULT_PX_PER_TICK = 0.1                     // a quarter note is 48px
  ZOOM_STEP = 1.25
  ROLL_KEY_PX = 14                              // UI_SPEC §6.7
  ROLL_KEYBOARD_PX = 72
  EMPTY_CONTENT_MEASURES = 8
  SCROLL_PAST_END_MEASURES = 16
  type ViewState = { orientation: Orientation; pxPerTick: number; scrollTick: number; pitchScrollPx: number }
  type CanvasLayout = { noteArea: Rect; keyboard: Rect; pitch: PitchAxis }
  whiteKeyCount(range: { low: number; high: number }): number
  layoutCanvas(orientation: Orientation, size: { width: number; height: number }, range: { low: number; high: number }): CanvasLayout
  viewParams(state: ViewState, layout: CanvasLayout): ViewParams
  timeExtentPx(orientation: Orientation, layout: CanvasLayout): number
  contentEndTick(project: Project): number
  maxScrollTick(project: Project): number
  zoomAt(state: ViewState, factor: number, anchorPx: number, project: Project): ViewState
  zoomToFit(state: ViewState, project: Project, layout: CanvasLayout): ViewState
  scrollTimeBy(state: ViewState, px: number, project: Project): ViewState
  scrollPitchBy(state: ViewState, px: number, layout: CanvasLayout): ViewState
  centerPitchScroll(project: Project, layout: CanvasLayout): number
  ```
- **Rules:**
  - **Falling view:** keyboard at the bottom. `whiteKeyPx = width / whiteKeyCount`, the pitch axis is `keyboardPitchAxis`, and the keyboard height is `clamp(round(whiteKeyPx × 5), 48, 140)`. `pitchScrollPx` is always 0, since every key fits (§6.7).
  - **Piano roll:** keyboard on the left, `ROLL_KEYBOARD_PX` wide. The pitch axis is `uniformPitchAxis(range, ROLL_KEY_PX)`.
  - **Coordinates:** slice 2's transform puts its origin at the top-left of `viewport`. `viewParams` sets `viewport` to the **note area's** size, so every `ViewParams` position is relative to the note area's top-left corner, not the canvas's. The renderer translates by `(noteArea.x, noteArea.y)` before drawing the note area. Pointer handlers subtract the same offset before calling `musicAt` or computing `anchorPx` (slice 4 relies on this for hit-testing). `CanvasLayout` rects (`noteArea`, `keyboard`) and `planKeyboard`'s key rects are canvas coordinates.
  - `anchorPx` is the distance along the time axis from the `scrollTick` edge: `noteArea.height − y` in falling, `x − noteArea.x` in roll. `zoomAt` keeps the tick under the anchor fixed, clamps `pxPerTick` to `ZOOM_LIMITS`, then clamps the scroll.
  - `contentEndTick`: `nextMeasureStartAtOrAfter(meters, lastNoteEnd)`, so a note ending exactly on a downbeat ends the content there. With no notes, the end of measure `EMPTY_CONTENT_MEASURES`. Never more than `MAX_TICK`.
  - `maxScrollTick` is `contentEndTick` plus `SCROLL_PAST_END_MEASURES` measures of the meter in effect there, capped at `MAX_TICK` (the length cap, D7). Scroll is always clamped to `[0, maxScrollTick]`.
  - Grid lines and measure numbers are never drawn past `MAX_TICK`, so the grid ends where notes can't go. Past it the note area shows only its background.
  - `zoomToFit` sets `pxPerTick = clamp(timeExtentPx / contentEndTick)` and `scrollTick = 0`.
  - `centerPitchScroll` centers the midpoint of the notes' pitch range (or 60 when empty) in the note area. It's clamped to `[0, max(0, pitch.extent − noteArea.height)]`, so it's 0 when everything fits.
- Produces, in `wheel.ts`:
  - `type WheelLike = { deltaX: number; deltaY: number; deltaMode: 0 | 1 | 2; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }`
  - `wheelAction(e: WheelLike, orientation: Orientation, pageHeightPx: number): { kind: 'zoom'; factor: number } | { kind: 'scroll'; timePx: number; pitchPx: number }`
  - **Rules** (direction calls follow the document-scrolling metaphor):
    - Line mode multiplies by 16, and page mode by `pageHeightPx`.
    - Ctrl or Cmd → zoom with `factor = exp(−deltaY × 0.0015)` (trackpad pinch arrives as Ctrl+wheel).
    - **Falling:** `timePx = −deltaY`, so wheel up shows later music, which sits above. `pitchPx = 0`.
    - **Roll:** `timePx = deltaX`, or `deltaY` when Shift is held and `deltaX` is 0. `pitchPx = −deltaY` when Shift isn't held, so wheel down shows lower pitches.
- `view-store.ts`: `useViewStore` with `{ ...ViewState; grid: GridId; canvasLayout: CanvasLayout | null; setCanvasLayout; resetForProject(p: Project); zoomBy(factor: number, anchorPx?: number); zoomFit(); scrollTime(px: number); scrollPitch(px: number); setOrientation(o: Orientation) }`. These are thin wrappers over `viewport.ts`.
  - The zoom and scroll actions read the current project from `useProjectStore.getState()`.
  - The default `anchorPx` is half the time extent.
  - `setOrientation` keeps `pxPerTick` and `scrollTick`, and recenters the pitch scroll when entering the roll (plan call: one shared time zoom for both views).
  - `resetForProject` sets falling, `DEFAULT_PX_PER_TICK`, scroll 0 and `DEFAULT_GRID`.

- [ ] **Step 1: Write the failing tests.**
  - `whiteKeyCount` for 88 (21–108) → 52, for 61 (36–96) → 36, for 128 (0–127) → 75.
  - `layoutCanvas('falling', 1040×800, 21–108)`: noteArea `{0, 0, 1040, 700}`, keyboard `{0, 700, 1040, 100}`.
  - `layoutCanvas('roll', 1000×600, 21–108)`: keyboard `{0, 0, 72, 600}`, noteArea `{72, 0, 928, 600}`, `pitch.extent` 1232.
  - `viewParams` for that roll layout has `viewport` `{ width: 928, height: 600 }`, and `noteRect` of a note at tick 0 with scroll 0 has `x` 0 (relative to the note area).
  - `zoomAt({ ppt: 0.1, scroll: 0 }, 2, 240, emptyProject)` → `ppt 0.2`, `scroll 1200`. Zooming ×100 from 0.1 → `ppt 1`, and ×0.0001 → `0.01`.
  - `zoomAt` near tick 0 never yields a negative scroll.
  - `contentEndTick(empty 4/4)` → 15360. With a note ending at 2000 → 3840, and with one ending at 1920 → 1920.
  - A 4/4 project with a note ending at `MAX_TICK`: `contentEndTick` and `maxScrollTick` are both `MAX_TICK`.
  - `maxScrollTick(empty 4/4)` → 46080.
  - `scrollTimeBy(state, −1e9, …)` → scroll 0, and `+1e9` → `maxScrollTick`.
  - `zoomToFit` on an empty 4/4 project with a 700px time extent → `ppt = 700 / 15360`, scroll 0.
  - `centerPitchScroll` for an empty project with roll layout 1000×600 (88 keys) → 253. With a 1300px-tall canvas → 0.
  - `wheelAction({ deltaY: −100 }, 'falling')` → scroll `{ timePx: 100, pitchPx: 0 }`.
  - `wheelAction({ deltaY: 3, deltaMode: 1 }, 'roll')` → `{ timePx: 0, pitchPx: −48 }`.
  - `wheelAction({ deltaY: 100, shiftKey: true }, 'roll')` → `{ timePx: 100, pitchPx: 0 }`.
  - `wheelAction({ deltaY: −100, ctrlKey: true }, …)` → zoom with factor `exp(0.15)`.
  - No output is ever NaN, even for zero-size layouts. `layoutCanvas` of `0×0` gives non-negative sizes, and `zoomToFit` with `timeExtentPx` 0 keeps `ppt` at `ZOOM_LIMITS.min`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/viewport.test.ts src/renderer/src/render/wheel.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `viewport.ts`, `wheel.ts` and `view-store.ts`.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/render src/renderer/src/state
  git commit -m "feat(render): viewport layout, zoom, scroll and wheel mapping"
  ```

---

### Task 9: Grid lines and keyboard keys

**Files:**
- Create: `src/renderer/src/render/grid-lines.ts`, `grid-lines.test.ts`
- Create: `src/renderer/src/render/keyboard-keys.ts`, `keyboard-keys.test.ts`

**Interfaces:**
- Consumes: `beatLengthsTicks`, `measureStartsInRange`, `positionAt`, `GRID_TICKS`, `GridId`, `ViewParams`, `CanvasLayout`.
- Produces, in `grid-lines.ts`:
  - `type GridLine = { tick: number; kind: 'downbeat' | 'beat' | 'subdivision'; alpha: number; measure?: number }`
  - `planGridLines(meters: readonly MeterChange[], range: { from: number; to: number }, grid: GridId, pxPerTick: number): GridLine[]`
    - Sorted by tick, `from` inclusive and `to` exclusive. `to` is first capped at `MAX_TICK + 1`, so no line lies past the length cap.
    - Downbeats carry their 1-based `measure`.
    - Beats come from `beatLengthsTicks`, so they follow beat groups.
    - Subdivisions sit at `measureStart + k × GRID_TICKS[grid]` (restarting each measure, like snapping) and exclude ticks that are already beats or downbeats.
    - Downbeats and beats have `alpha` 1. Subdivisions have `alpha = clamp((spacingPx − 6) / 6, 0, 1)` with `spacingPx = GRID_TICKS[grid] × pxPerTick`, and are omitted at alpha 0 (`UI_SPEC.md` §6.3, fade curve is a plan call).
- Produces, in `keyboard-keys.ts`:
  - `type KeyRect = { pitch: number; black: boolean; rect: Rect }`
  - `planKeyboard(view: ViewParams, layout: CanvasLayout): KeyRect[]`
    - Whites first, then blacks (draw order). Only keys intersecting the keyboard rect are included.
    - **Falling:** keys sit along x from the pitch spans. White keys fill the keyboard height. Black keys are 62% of it, from the top edge (where notes arrive).
    - **Roll:** keys stack along y in `ROLL_KEY_PX` rows, shifted by `pitchScrollPx`. Black keys are 60% of the keyboard width, from the right edge (where the note area starts). White keys are full width.

- [ ] **Step 1: Write the failing tests.**
  - 4/4, `[0, 1920)`, eighth, ppt 0.1:
    - `0` downbeat with measure 1
    - `480`, `960`, `1440` beats
    - `240`, `720`, `1200`, `1680` subdivisions with alpha 1
    - 8 lines in total
  - Same with ppt 0.03: subdivision alpha 0.2. With ppt 0.025: no subdivisions, beats still present.
  - 3+3+2/8, `[0, 1920)`, eighth, ppt 0.1: beats at 720 and 1440; subdivisions at 240, 480, 960, 1200, 1680.
  - 4/4, `[1000, 3000)`, quarter: the first line is 1440. It includes 1920 as a downbeat with measure 2, and nothing outside the range.
  - Meters `[0: 4/4, 1920: 3/4]`, `[1920, 3360)`, quarter: downbeat 1920 (measure 2) and beats 2400 and 2880 only.
  - 4/4, `[MAX_TICK − 1000, MAX_TICK + 5000)`, quarter: every line's tick is at most `MAX_TICK`.
  - Keyboard, falling, 1040×800 with 88 keys:
    - 52 whites and 36 blacks
    - the first white `{ pitch: 21, rect: {0, 700, 20, 100} }`
    - pitch 22 `{ x: 14, y: 700, width: 12, height: 62 }`
  - Keyboard, roll, 1000×600 with 88 keys and `pitchScrollPx` 253: only pitches whose rows intersect `[0, 600)` are present, and pitch 60's rect is `{ x: 0, y: 293, width: 72, height: 14 }`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/grid-lines.test.ts src/renderer/src/render/keyboard-keys.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement both planners.**
  Walk measure starts in the range, not every tick. Zoomed fully out over a long piece, planning must stay well under 1 ms per frame.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/render
  git commit -m "feat(render): grid-line and keyboard planning with fading subdivisions"
  ```

---

### Task 10: Renderer, Canvas 2D implementation and the draw loop

**Files:**
- Create: `src/renderer/src/render/renderer.ts`, `src/renderer/src/render/canvas2d/canvas2d-renderer.ts`, `canvas2d-renderer.test.ts`
- Create: `src/renderer/src/render/draw-loop.ts`, `draw-loop.test.ts`
- Create: `src/renderer/src/render/testing/recording-context.ts` (test helper)

**Interfaces:**
- Consumes: Tasks 1, 8, 9, plus `visibleTickRange` from the slice 2 transform.
- Produces, in `renderer.ts`:
  ```ts
  type FrameInput = { project: Project; view: ViewParams; layout: CanvasLayout; grid: GridId; theme: Theme }
  interface Renderer { resize(cssSize: { width: number; height: number }, dpr: number): void; draw(frame: FrameInput): void; dispose(): void }
  type DrawContext = Pick<CanvasRenderingContext2D,
    'setTransform' | 'clearRect' | 'fillRect' | 'fillText' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke'
    | 'createLinearGradient' | 'save' | 'restore' | 'rect' | 'clip' | 'translate'
    | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'font' | 'globalAlpha' | 'textBaseline' | 'textAlign'>
  type CanvasLike = { width: number; height: number; getContext(id: '2d'): DrawContext | null }
  ```
- Produces, in `canvas2d-renderer.ts`: `createCanvas2DRenderer(canvas: CanvasLike): Renderer`.
  - **Draw order:**
    1. the note-area background (`bg.gradientTop` → `bg.gradientBottom` along the time axis)
    2. black-key lanes (`grid.blackKeyLane`)
    3. grid lines from `planGridLines` over `visibleTickRange`, using `grid.downbeat`, `grid.beat` (beats and subdivisions, times alpha) and 1 CSS px lines snapped to device pixels
    4. measure numbers at each downbeat in `text.faint`, at `TYPE_SCALE.label` px Manrope: 4px right of and 4px above the line's start in falling, 4px right of the line and 12px from the top in roll
    5. the keyboard: the `key.frame` fill, then whites and blacks from `planKeyboard`

    Notes are drawn from slice 4.
  - `resize` sets the backing store to `round(css × dpr)` and remembers `dpr`. Each `draw` starts with `setTransform(dpr, 0, 0, dpr, 0, 0)` and clips the note area. It never reads CSS or the DOM.
- Produces, in `draw-loop.ts`: `createDrawLoop(opts: { draw: () => void; requestFrame?: (cb: () => void) => number; cancelFrame?: (h: number) => void }): { invalidate(): void; stop(): void }`. It draws at most once per frame, and only after `invalidate()`. Slice 6 adds continuous drawing during playback.
- `recording-context.ts`: `createRecordingContext(): DrawContext & { calls: Array<{ op: string; args: unknown[] }> }`, which records method calls and property sets.

- [ ] **Step 1: Write the failing tests.**
  - `canvas2d-renderer.test.ts`, with a recording context, an empty 4/4 project of 88 keys, and falling layout 1040×800, ppt 0.1, scroll 0:
    - `resize({ width: 1040, height: 800 }, 2)` makes the canvas 2080×1600, and the first `draw` call is `setTransform(2, 0, 0, 2, 0, 0)` (**Review Focus 3**). Resizing again with dpr 1.5 → 1560×1200.
    - `fillText` is called with `'1'` through `'4'` and no others, because 700px at 0.1 shows 7000 ticks, or measures 1–4.
    - With scroll 19200: the first measure number drawn is `'11'`.
    - Every `moveTo` and `lineTo` y lies within `[0, 700]` (culling).
    - In roll layout 1000×600, `translate(72, 0)` is called before the first grid line, and the downbeat at tick 0 is drawn at note-area x 0.
    - The keyboard draws 52 white and 36 black key rects: `fillRect` calls with each `planKeyboard` rect.
    - No call reads anything from a DOM API (the recording context exposes none).
  - `draw-loop.test.ts`, with a fake `requestFrame` queue:
    - `invalidate()` twice before one frame → 1 draw
    - no draw without `invalidate`
    - `stop()` cancels a pending frame

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/canvas2d src/renderer/src/render/draw-loop.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement the renderer, the loop and the test helper.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/render
  git commit -m "feat(render): Renderer interface, Canvas 2D grid and keyboard, dirty-flag draw loop"
  ```

---

### Task 11: Editor screen, Shortcuts drawer and the slice smoke test

**Files:**
- Create: `src/renderer/src/features/editor/EditorScreen.tsx`, `EditorScreen.module.css`
- Create: `src/renderer/src/features/editor/EditorCanvas.tsx`, `TopBar.tsx`, `BottomBar.tsx`, `Rail.tsx` (each with a `.module.css`)
- Create: `src/renderer/src/features/shortcuts/ShortcutsDrawer.tsx`, `ShortcutsDrawer.module.css`, `src/renderer/src/features/shortcuts/shortcut-groups.ts`, `shortcut-groups.test.ts`
- Create: `src/renderer/src/components/Drawer.tsx`, `Drawer.module.css`
- Create: `tests/e2e/editor.spec.ts`

**Interfaces:**
- Consumes: everything above.
- Produces, in `shortcut-groups.ts`: `groupShortcuts(platform: Platform, labels: KeyLabels): Array<{ group: ShortcutGroup; rows: Array<{ label: string; keys: string[] }> }>`. It lists groups in the order Hands, Grid, Editing, Playback, View, File, includes only entries with a binding on that platform, and formats keys with `formatBinding`.
- **Layout** (`UI_SPEC.md` §6.1, `docs/ui-mockups/editor.html`):
  - **Top bar:** ‹ Start (runs `file.close`), the project title, and a Falling | Roll `Segmented` whose tooltip shows Switch View's shortcut. The Showcase button comes in slice 6, the unsaved dot in slice 5.
  - **Canvas region:** fills the rest. Its host element carries `data-orientation`, `data-zoom` (`pxPerTick`) and `data-scroll` (`scrollTick`) for e2e.
  - **Bottom bar:** only − / + zoom buttons, at the right, for now. Transport, readout, tempo, grid, hands and undo arrive in later slices.
  - **Right rail:** 40px wide, with one Shortcuts icon button (inline SVG). It toggles the drawer.
- `Drawer.tsx`: about 330px wide, slides over the canvas from the right in `MOTION_MS.drawer` with `SHADOW.drawer`. Esc and the rail icon close it. Only one drawer is open at a time (`ui-store.drawer`).
- `EditorCanvas.tsx`:
  - Owns the `<canvas>`, a `ResizeObserver` and a `matchMedia('(resolution: Ndppx)')` listener, which re-subscribes on change (**Review Focus 3**).
  - Calls `layoutCanvas` → `useViewStore.setCanvasLayout`.
  - Uses `createCanvas2DRenderer` and `createDrawLoop`. It subscribes to the project, view and theme stores with `subscribe`, which calls `invalidate()`, and invalidates on `document.fonts.ready`.
  - A non-passive `wheel` listener calls `wheelAction` → `zoomBy` (anchored at the pointer) or `scrollTime` / `scrollPitch`, and calls `preventDefault`.
  - The component renders once per layout change, never per frame.
- View commands registered here, each enabled when an arrangement is open:
  - `view.falling`, `view.roll` and `view.switch` (radio state goes in `checked`)
  - `view.zoomIn` and `view.zoomOut` (`ZOOM_STEP`, anchored at the center)
  - `view.zoomFit`
- On `openProject`, the view store resets. When the roll is entered, `pitchScrollPx = centerPitchScroll(…)`.
- `main.tsx` builds the theme once with `buildTheme()`. Slice 5 rebuilds it when per-project hand colors change.

- [ ] **Step 1: Write the failing tests.**
  - `shortcut-groups.test.ts`:
    - On win32 with US labels: the first group is Hands, and its first row is `{ label: 'Active hand: left', keys: ['E'] }` (row labels come from the table).
    - The Editing group contains Redo with keys `['Ctrl+Shift+Z', 'Ctrl+Y']`.
    - On darwin, Redo has one key, `'⇧⌘Z'`.
  - `tests/e2e/editor.spec.ts` (the slice smoke test):
    1. Launch, then New arrangement → title "Smoke" → Create. The Editor shows "Smoke", and the host has `data-orientation="falling"`.
    2. Canvas size: `canvas.width === Math.round(canvas.clientWidth * devicePixelRatio)` and `canvas.height` likewise, both > 0.
    3. Fonts: after `document.fonts.ready`, `document.fonts.check('12px Manrope')` is true. Some `performance.getEntriesByType('resource')` entry matches `/Manrope.*\.(ttf|woff2)$/`. Every CSS file in `out/renderer/assets/` contains no `data:font` (read from disk in the test).
    4. Press `ControlOrMeta+=`: `data-zoom` becomes `0.125`. Press `ControlOrMeta+0`: `data-scroll` is `0`.
    5. Scroll the wheel up 300px over the canvas: `data-scroll` increases.
    6. Click the `view.roll` menu item from main: `data-orientation="roll"`, and `getMenuItemById('view.roll').checked` is true. Press `ControlOrMeta+Shift+F`: back to `"falling"`.
    7. Press `ControlOrMeta+/`: the Shortcuts drawer is visible and contains "Active hand: left". Press Escape: it's gone.
    8. In main, `getMenuItemById('file.close').enabled` is true. Click ‹ Start: the start screen shows, and `file.close` is now disabled.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/features/shortcuts`, then `pnpm build && pnpm test:e2e`
  Expected: FAIL.

- [ ] **Step 3: Implement the drawer, the editor screen and its parts, and register the view commands.**

- [ ] **Step 4: Run the full slice check.**
  Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`
  Expected: all pass locally on Windows.

- [ ] **Step 5: Check it by hand.**
  Run `pnpm dev`. Create an arrangement and compare against `docs/ui-mockups/editor.html` and `start-and-new-project.html`. Check that:
  - the colors, font, rounded controls and focus rings match
  - lines stay crisp after dragging the window to a display with different scaling
  - Ctrl + wheel zooms at the pointer
  - the piano roll opens centered on middle C

- [ ] **Step 6: Check the README.**
  If `README.md` describes anything this slice changes (status, features, platforms, build commands), update it in this slice. README changes need approval and go in the Step 7 list. If nothing needs to change, say so in the summary.

- [ ] **Step 7: Collect the in-app text for approval.**
  List every user-visible string this slice adds or changes (`CLAUDE.md`, "Working agreements"; `ARCHITECTURE_SPEC.md` §9), marking each as from `UI_SPEC.md` or new. Wording from `UI_SPEC.md` still needs approval, but the new strings need the most attention. Known new strings:
  - tempo refusals: "Enter a tempo", "Use at most 2 decimals", "Tempo must be {low}–{high}"
  - meter refusals: "Enter a number", "Use 1–31", "At least 2 groups", "At most 8 groups", "Groups are 1–31"
  - the meter editor title "Meter" in the new-arrangement dialog
  - every menu label in `main/menu.ts`, including "Switch View"
  - every Shortcuts drawer label in `@shared/shortcuts`, including "Move selection" and "Move by an octave or measure"
  - tooltips ("Zoom in (Ctrl+=)" and the rest) and accessibility labels ("Quarter note equals", the rail's Shortcuts button, the zoom buttons)

  The list goes in the slice summary and the pull request description.

- [ ] **Step 8: Commit, then ask before pushing and opening the pull request.**
  ```bash
  git add -A
  git commit -m "feat(editor): editor screen with both views, zoom, scroll and shortcuts drawer"
  ```
  All slice 3 work is on the branch `slice-3/ui-fundamentals` (`CLAUDE.md`, "Branches and pull requests"). The pull request description says what changed and how it was tested, and includes the Step 7 list, any README changes and everything flagged below for manual macOS and Linux testing. Expected: CI green on all three OSes on the pull request; the maintainer reviews and merges.

**Slice 3 done:** you can create an arrangement from the start screen and scroll and zoom around it in both views. The menus, tokens, font, glyphs, shortcut table, meter editor and renderer are in place for slice 4.

The summary must flag these for manual testing on macOS and Linux:
- the app menu and Window menu, Cmd shortcuts, and the `registerAccelerator: false` behavior (including whether Task 7's macOS fallback was needed)
- text-field passthrough of Undo, Cut, Copy, Paste and Select All
- trackpad pinch and Ctrl + wheel zoom
- the keyboard-layout labels on non-US layouts
- Linux window-manager Alt behavior, which isn't used yet; recheck it in slice 4

It must also raise the Ctrl+3 (letter-based) vs digit (position-based) question from Task 3 with the maintainer.
