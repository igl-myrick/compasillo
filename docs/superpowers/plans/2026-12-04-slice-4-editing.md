# Slice 4: Editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **This slice is built in five chunks. Stop at every "Chunk report" step and wait for the maintainer's approval before starting the next chunk.**

**Goal:** You can write a short piece in either view, undo mistakes, and hear notes as you place them (`ARCHITECTURE_SPEC.md` §9, slice 4).

**Architecture:**
- The slice 2 commands already do the editing: `addNotes`, `deleteNotes`, `moveNotes`, `resizeNotes`, `setVelocity`, `copyNotes`/`pasteNotes`, and `model/history.ts`. This slice wires the gestures, keys and controls to them, adds no new rules about the music, and touches `model/` only for one new command (`changeVelocityBy`).
- One module, `state/editing.ts`, runs every edit: it runs the command, and on success stores the project, records history and sets the selection. Refusals come back to the caller for the conflict highlight. Nothing else writes to the project store.
- Pointer input goes through a pure gesture controller in screen space, which turns events into intents using hit-testing and `musicAt` from the shared transform. It never asks which orientation it's in. React only mounts the canvas and the chrome.
- Everything the canvas needs beyond the project (selection, hover, box, insertion point, drag preview, conflict) goes to the renderer as one `EditorOverlay` value in `FrameInput`.
- Audio sits behind `AudioEngine`, which has a spessasynth implementation and a silent fake for tests. Main reads the bundled soundfont and passes its bytes over one new IPC channel.

**Tech Stack:** Electron, React 19, Zustand + Immer, Canvas 2D, spessasynth_lib 4.4.12 (AudioWorklet), Zod (IPC validation), Vitest, Playwright.

**Spec:** `UI_SPEC.md` (§6.1, §6.2, §6.3, §6.5, §6.6, §10.1, §10.2, §11, §12), `ARCHITECTURE_SPEC.md` (§9 slice 4, D3, D7, D10, D13, D16, D17, D23, §5, §7) and `CLAUDE.md`. Slices 1–3 are merged.

**Branch:** all work happens on `slice-4/editing`, cut from `main`, in one pull request at the end (Task 14). Ask the maintainer before every push.

**Maintainer approval needed:** approving this plan approves:
- one new IPC channel, `audio:read-soundfont` (Task 12)
- the new `CLAUDE.md` rule (Task 1)
- the shortcut-table change that makes Triplet position-based (Task 8)
- the new model command `changeVelocityBy` (Task 10)

## Design (approved 2026-12-04)

- **Why chunks:** the maintainer wants to try each part of a slice and approve it before the next starts, so mistakes surface one chunk in, not at the end of a slice.
- **Approaches considered:**
  - **By feature (chosen):** each chunk is something you can try.
  - **By layer:** drawing first, then input, then audio. Rejected: early chunks give nothing to try.
  - **Audio first:** gets the riskiest part done early. Rejected: it's blocked on the soundfont and has nothing to play yet.
- **Review mode:** one branch and one pull request. After each chunk: run the checks, push (with approval) so CI runs on all three OSes, then report.
- **Chunks:**
  1. Placing and selecting, with the smoke test (Tasks 1–5)
  2. Moving and resizing, the conflict highlight, the Grid selector and snap (Tasks 6–8)
  3. Clipboard, Duplicate and the selection strip (Tasks 9–10)
  4. Audio (Tasks 11–14)
  5. Even note lanes, darker notes on black keys and sticky note length (Tasks 15–19), added 2026-12-05 from the maintainer's feedback after chunk 3
- **Calls for later-slice dependencies:**
  - The active hand is fixed at right (D16's starting value). The active-hand control, Alt + double-click for the other hand and the strip's hand buttons arrive in slice 5. `hand.*` and `notes.split` commands stay disabled.
  - Grid value, snap and Preview Note Audio last for the session only. The settings file is slice 5. The grid no longer resets when another arrangement opens.
  - There's no playhead yet, so paste without an insertion point goes to tick 0, where the playhead will start (slice 6).
  - Chunk 4 starts only after the maintainer has added the YDP Grand Piano SF2 and its license to `resources/soundfonts/`.

## Global Constraints

- **No new dependencies.** spessasynth_lib 4.4.12 is already in `package.json`. There's still no jsdom, so logic lives in pure `.ts` modules with node tests, and components are checked by Playwright.
- The project changes only through `performEdit` (Task 2). Commands take ticks and pitches, never pixels.
- **Refused edits change nothing and create no undo step** (D10). Selection-only changes never create undo steps (D13).
- Edit logic never branches on orientation. Only `render/transform.ts`, `render/viewport.ts` and the arrow-key mapping (Task 8, `UI_SPEC.md` §10.1) know which axis is which.
- React never re-renders per frame. The canvas reads stores with `getState()` and redraws through `createDrawLoop`'s `invalidate`.
- New notes: velocity `DEFAULT_VELOCITY` (80), hand `'right'`, length one grid value (`GRID_TICKS[grid]`), even with snap off.
- Copy is short, plain and in sentence case. Every new string goes in the chunk report and in Task 14's list for approval.
- Keys: E, R, T, G, Shift+E/R/T/Y, the digits 1–7 and Ctrl/Cmd+3 are position-based (`KeyboardEvent.code`). Standard commands are letter-based.
- Only `renderer/src/audio/` imports `spessasynth_lib`. No spessasynth type appears in the `AudioEngine` interface. The worklet processor is bundled and loaded from the app, never from a CDN.
- The soundfont is read from disk by main and is never imported into the bundle.
- Flag platform-specific behavior for manual macOS and Linux testing: Alt gestures (Linux window managers), Option on macOS, the Ctrl+3 key position, audio output and autoplay.

## Review Focus

1. **Double-click semantics at the edges.** A double-click on the keyboard strip, on a measure label, or past the layout's top or bottom pitch must place nothing and throw nothing (`musicAt` returns `pitch: null`). Pinned in Task 4.
2. **Undo after a refused edit.** A refused move or paste must leave Undo pointing at the previous real edit, and Redo must stay available. Pinned in Task 2.
3. **Very short notes.** A 64th-triplet note (20 ticks) at the lowest zoom is under 1px long. It must still be selectable and movable, and the resize zone must never take its whole length (inside part ≤ ¼ of the length). Pinned in Task 6.
4. **Moving to the edge of the layout or before tick 0.** A drag past the lowest key or before the start shows the refusal and returns the notes. It never clamps silently or creates a negative tick. Pinned in Task 6.
5. **Audio before the soundfont arrives, or without one.** Placing notes while the soundfont is still loading, or if the file is missing, places them silently. Audition never blocks editing and never throws. Pinned in Task 13.

---

## Chunk 1: Placing and selecting

### Task 1: The chunk rule in `CLAUDE.md` and the spec

**Files:**
- Modify: `CLAUDE.md` (new subsection under "Branches and pull requests"), `ARCHITECTURE_SPEC.md` §9 (one paragraph after "Branches and pull requests.")

- [ ] **Step 1: Add the rule to `CLAUDE.md`.** A subsection named "Slices are built in chunks", with this text:

  > The slice plan splits each slice into a handful of chunks (usually 3–5), each ending in something the maintainer can try. After each chunk the agent runs `pnpm typecheck`, `pnpm lint` and `pnpm test`, asks before pushing the slice branch so CI runs on all three OSes, and stops with a report: what changed, how to try it, CI status, new or changed in-app text, and anything flagged for manual macOS testing. The next chunk starts only after the maintainer approves. A slice still merges as one pull request at the end.

- [ ] **Step 2: Add one paragraph to `ARCHITECTURE_SPEC.md` §9.** It should say "**Chunks.** Each slice plan splits the slice into chunks with an approval stop after each; the rule is in `CLAUDE.md`."

- [ ] **Step 3: Commit.**
  ```bash
  git add CLAUDE.md ARCHITECTURE_SPEC.md docs/superpowers/plans/2026-12-04-slice-4-editing.md
  git commit -m "docs: build slices in chunks with an approval stop after each"
  ```

### Task 2: The edit session: selection, insertion point and `performEdit`

**Files:**
- Create: `src/renderer/src/state/selection-store.ts`, `src/renderer/src/state/editing.ts`, `src/renderer/src/state/editing.test.ts`
- Modify: `src/renderer/src/state/project-store.ts` (adds `history`, `commit`), `src/renderer/src/state/view-store.ts` (adds `snap`, `setGrid`, `toggleSnap`; `resetForProject` keeps `grid` and `snap`)

**Interfaces:**
- Consumes: `Command`, `CommandResult` (`model/commands/types.ts`), `History`, `record`, `undo`, `redo`, `canUndo`, `canRedo`, `emptyHistory` (`model/history.ts`), `randomId` (`state/ids.ts`).
- Produces:
  - `selection-store.ts`: `useSelectionStore` with `selection: readonly string[]`, `insertion: { tick: number; pitch: number } | null`, `setSelection(ids)`, `setInsertion(point | null)`, `clear()`. It is UI state and is never saved.
  - `project-store.ts`: `history: History`, plus `commit(project: Project, history: History): void`. `openProject` and `closeProject` reset `history` to `emptyHistory()` and clear the selection store.
  - `editing.ts`:
    - `performEdit<A>(command: Command<A>, args: A, select?: 'created' | readonly string[] | 'keep'): CommandResult`. On success it records `{ patches, inversePatches, selectionBefore, selectionAfter }`, commits, and sets the selection. `'created'` selects `createdIds`, an array selects those IDs, and `'keep'` (the default) keeps the current selection. On refusal nothing changes.
    - `tryEdit<A>(command: Command<A>, args: A): CommandResult`: runs the command against the current project and keeps nothing. This is for drag previews.
    - `undoEdit(): void`, `redoEdit(): void`, `canUndoEdit(): boolean`, `canRedoEdit(): boolean`.
    - `ACTIVE_HAND: 'right'`: replaced by a store in slice 5.
  - `view-store.ts`: `snap: boolean` (default `true`), `setGrid(grid: GridId): void`, `toggleSnap(): void`, `gridSetting(): GridSetting` (`'none'` when snap is off).

- [ ] **Step 1: Write the failing tests** in `editing.test.ts`. Use `createProject` and `sequentialIds`, and call `useProjectStore.getState().openProject(...)` in `beforeEach`.
  - `performEdit(addNotes, { trackId, notes: [n] }, 'created')` → the project has 1 note, the selection equals `[createdId]`, and `canUndoEdit()` is true.
  - `undoEdit()` → 0 notes, and the selection is restored to what it was before (`[]`). `redoEdit()` → 1 note, selected again.
  - **Review Focus 2:** after a successful add, a refused `moveNotes` (moved onto a same-pitch note) returns `ok: false, reason: 'overlap'` with both IDs. The project is the same object, the history length is unchanged, and `canRedoEdit()` is unchanged after an undo/refusal sequence.
  - `tryEdit(moveNotes, …)` returns `ok: true` without changing the store.
  - Selection-only: `useSelectionStore.getState().setSelection([...])` leaves the history length unchanged.
  - `openProject(other)` clears the history and the selection.
  - View store: `setGrid('quarter')`, then `resetForProject(p)` → the grid is still `'quarter'`. `toggleSnap()` → `gridSetting()` returns `'none'`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/state`
  Expected: FAIL, because `editing.ts` doesn't exist.

- [ ] **Step 3: Implement the selection store, the project-store additions, `editing.ts` and the view-store changes.** The command context is `{ newId: randomId }`.

- [ ] **Step 4: Run them to verify they pass.**
  Run: `pnpm vitest run src/renderer/src/state`
  Expected: PASS.

- [ ] **Step 5: Commit** with `feat(state): edit session with performEdit, undo/redo and selection`.

### Task 3: Drawing notes and the editor overlay

**Files:**
- Create: `src/renderer/src/render/overlay.ts`, `src/renderer/src/render/canvas2d/draw-notes.ts`, `src/renderer/src/render/canvas2d/draw-notes.test.ts`
- Modify: `src/renderer/src/render/renderer.ts` (`FrameInput` gains `overlay`), `src/renderer/src/render/canvas2d/canvas2d-renderer.ts`, `src/renderer/src/render/testing/recording-context.ts` (records `arcTo`/`roundRect` and `setLineDash` if used)

**Interfaces:**
- Produces, in `render/overlay.ts`:
  ```ts
  export type EditorOverlay = {
    selection: ReadonlySet<string>
    hoverId: string | null
    /** Screen rect in note-area coordinates; may have negative size. */
    box: Rect | null
    insertion: { tick: number; pitch: number } | null
  }
  export const EMPTY_OVERLAY: EditorOverlay
  ```
  Task 7 adds `preview` and `flash` fields.
- `drawNotes(ctx: DrawContext, frame: FrameInput): void` draws, in order:
  1. Visible notes only: culled by `visibleTickRange` and `visiblePitchRange`. White-key notes first, black-key notes on top (matching `noteAt`).
  2. Each note filled with `theme.colors['hand.left' | 'hand.right' | 'hand.unassigned']`, corner radius `noteRadius(keyPx)`.
  3. Hover: a 14% white overlay. Selected: a 2px white outline inside the note (`UI_SPEC.md` §6.5).
  4. The box: a dashed white rectangle with a 6% white fill.
  5. The insertion point: a dashed `insertion` outline of one grid cell at (tick, pitch), plus a faint dashed line across the note area at that tick.
- Grid lines and labels stay behind notes (already drawn first).

- [ ] **Step 1: Write the failing tests** in `draw-notes.test.ts`, using `createRecordingContext`:
  - A project with one right-hand note at C4 and one left-hand note far outside the visible tick range → exactly one note fill, with `fillStyle` equal to the right-hand token.
  - A black-key note and an overlapping-in-screen white-key note → the black-key fill is recorded after the white.
  - The selected note gets a stroke with `lineWidth 2` and `strokeStyle '#ffffff'`. An unselected note gets none.
  - `box` set → `setLineDash` called with a non-empty array, then a stroke.
  - The same project drawn in `'falling'` and `'roll'` → the note's recorded rect equals `noteRect(view, note)` in each.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/canvas2d`
  Expected: FAIL.

- [ ] **Step 3: Implement `overlay.ts` and `drawNotes`, and call `drawNotes` inside the note-area clip after the grid.** `EditorCanvas` passes `EMPTY_OVERLAY` until Task 5.

- [ ] **Step 4: Run them to verify they pass**, along with the existing renderer tests.
  Run: `pnpm vitest run src/renderer/src/render`
  Expected: PASS.

- [ ] **Step 5: Commit** with `feat(render): draw notes by hand color with selection, hover, box and insertion point`.

### Task 4: The gesture controller (placing and selecting)

**Files:**
- Create: `src/renderer/src/features/editor/gestures.ts`, `src/renderer/src/features/editor/gestures.test.ts`
- Modify: `src/renderer/src/render/snapping.ts` (adds `gridCellStart`), `src/renderer/src/render/snapping.test.ts`

**Interfaces:**
- Consumes: `noteAt`, `notesInRect` (`render/hit-test.ts`), `musicAt` (`render/transform.ts`), `ViewParams`, `GridSetting`.
- Produces:
  - `snapping.ts`: `gridCellStart(meters: readonly MeterChange[], tick: number, grid: GridSetting): number`. This is the start of the grid cell containing `tick` (floor within the measure, restarting at each measure). With `'none'` it returns `Math.max(0, Math.floor(tick))`. **Call:** placing a note and setting the insertion point use the cell under the pointer, so a double-click inside a cell fills that cell. Moves use `snapStartTick` (nearest line).
  - `gestures.ts`:
    ```ts
    export type PointerInput = { x: number; y: number; shift: boolean; alt: boolean; button: number; time: number }
    export type GestureEnv = {
      view: ViewParams
      project: Project
      selection: readonly string[]
      grid: GridId
      gridSetting: GridSetting
    }
    export type Intent =
      | { kind: 'none' }
      | { kind: 'place'; tick: number; pitch: number; durationTicks: number }
      | { kind: 'select'; ids: readonly string[]; audition: readonly string[] }
      | { kind: 'insertion'; tick: number; pitch: number }
      | { kind: 'box'; rect: Rect; ids: readonly string[]; additive: boolean; done: boolean }
    export interface GestureController {
      down(p: PointerInput, env: GestureEnv): Intent
      move(p: PointerInput, env: GestureEnv): Intent
      up(p: PointerInput, env: GestureEnv): Intent
      doubleClick(p: PointerInput, env: GestureEnv): Intent
      hover(p: PointerInput, env: GestureEnv): string | null
    }
    export const createGestureController = (): GestureController
    export const DRAG_THRESHOLD_PX = 4
    ```
  - Behavior (`UI_SPEC.md` §6.2), all in note-area coordinates:
    - Down then up on empty space, within `DRAG_THRESHOLD_PX` → `insertion` at (`gridCellStart`, pitch). The caller also clears the selection.
    - Down on empty space and moving past the threshold → `box` intents with `done: false` on each move, then `done: true` on up. `ids = notesInRect`. With Shift held at down, `additive: true`.
    - Down on a note → `select`: `[id]`, or with Shift, the selection with `id` toggled. `audition` lists newly selected IDs. **Chunk 2** turns down-and-drag on a note into a move.
    - Double-click on empty space → `place` with `durationTicks = GRID_TICKS[grid]`. Double-click on a note → `select [id]`.
    - Any point where `musicAt(...).pitch` is `null`, or the point is outside the note area (left of 0, above or below it) → `none`.

- [ ] **Step 1: Write the failing tests.**
  - `snapping.test.ts`: in 4/4 with `'eighth'`, `gridCellStart(m, 239, 'eighth') === 0`, `gridCellStart(m, 240, …) === 240`, and `gridCellStart(m, 1919, 'quarter') === 1440`. In 7/8 (measure 1680) with `'quarter'`, `gridCellStart(m, 1600, 'quarter') === 1440` and `gridCellStart(m, 1700, 'quarter') === 1680` (cells restart at each measure). With `'none'`, `gridCellStart(m, 123.7, 'none') === 123`.
  - `gestures.test.ts`: build a `ViewParams` with `viewParams(...)` and `layoutCanvas('falling', { width: 880, height: 600 }, LAYOUT_RANGES['88'])`. Run each case twice, once per orientation, with the screen point computed from `noteRect` or the inverse of `musicAt`. The expected intents are equal in both orientations.
    - `doubleClick` on an empty point over C4 at tick ~250 with grid `eighth` → `{ kind: 'place', tick: 240, pitch: 60, durationTicks: 240 }`.
    - `doubleClick` on an existing note → `{ kind: 'select', ids: [thatId] }`.
    - **Review Focus 1:** `doubleClick` at `x = -5`, at `y` beyond the time origin edge, and at a pitch-axis point past the highest key (roll: above the top lane) → `{ kind: 'none' }`.
    - `down`+`up` on empty space, 2px apart → `insertion`. 10px apart → the last `up` returns `box` with `done: true` and the IDs it touched.
    - `down` with `shift` on a selected note → `select` with that ID removed and `audition: []`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/features/editor src/renderer/src/render/snapping.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `gridCellStart` and the controller.** The controller keeps only its own drag state (down point, mode). Everything else comes in through `env`.

- [ ] **Step 4: Run them to verify they pass.**

- [ ] **Step 5: Commit** with `feat(editor): orientation-free gesture controller for placing and selecting`.

### Task 5: Wiring it up: canvas input, edit commands, undo/redo buttons and the smoke test

**Files:**
- Modify: `src/renderer/src/features/editor/EditorCanvas.tsx`, `src/renderer/src/features/editor/BottomBar.tsx`, `src/renderer/src/features/editor/EditorScreen.tsx`, `src/renderer/src/app/app-commands.ts`
- Create: `src/renderer/src/features/editor/edit-commands.ts`, `src/renderer/src/features/editor/EmptyHint.tsx` (+ `.module.css`), `tests/e2e/editing.spec.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `edit-commands.ts`: `registerEditCommands(): () => void`. It registers these, each enabled only with an arrangement open:
    - `edit.undo` / `edit.redo`, enabled per `canUndoEdit` / `canRedoEdit`. The menu sync subscribes to the selection store too.
    - `edit.selectAll`: selects every note of track 0.
    - `edit.delete`: `performEdit(deleteNotes, { noteIds: selection }, [])`. Enabled when the selection isn't empty.
    - `edit.deselect`: if a drawer is open, close it. Otherwise clear the selection and the insertion point (D23). This replaces the slice 3 handler.
  - `EditorCanvas.tsx`:
    - Pointer events feed the gesture controller with coordinates relative to `layout.noteArea`.
    - Intents are applied: `place` → `performEdit(addNotes, …, 'created')`, then the insertion point is cleared. `select` → `setSelection`. `insertion` → `setInsertion` + clear the selection. `box` → a live overlay rect and live selection (additive unions with the selection at drag start).
    - Hover redraws only when `hoverId` changes. The overlay is built each frame from the stores and the controller.
    - It subscribes the draw loop to the selection store.
    - It adds `data-note-count` and `data-selection-count` to the host for e2e.
  - `EmptyHint.tsx`: "Double-click to place your first note." centered over the canvas while track 0 has no notes, with `pointer-events: none`.
  - `BottomBar.tsx`: Undo and Redo buttons (↶ ↷) before the zoom buttons, disabled per the command state, with tooltips "Undo (Ctrl+Z)" and "Redo (Ctrl+Shift+Z)" from the shortcut table.

- [ ] **Step 1: Write the failing e2e test** `tests/e2e/editing.spec.ts` (the slice smoke test, "create notes"):
  1. Launch → New arrangement "Notes" → Create. The hint "Double-click to place your first note." is visible.
  2. Double-click the canvas at 40% width, 50% height of the note area → `data-note-count="1"`, `data-selection-count="1"`, and the hint is gone.
  3. Double-click at 60% width → 2 notes. Press `ControlOrMeta+a` → selection 2.
  4. Press `Delete` → 0 notes and the hint is back. Press `ControlOrMeta+z` → 2 notes. Press `ControlOrMeta+Shift+z` → 0. Press `ControlOrMeta+z` again.
  5. Click empty space → selection 0. Drag a box across both notes → selection 2.
  6. Switch to the piano roll (`ControlOrMeta+Shift+F`), double-click an empty spot → 3 notes. Undo → 2.
  7. In main, `getMenuItemById('edit.undo').enabled` is true. After closing to the start screen it is false.

- [ ] **Step 2: Run it to verify it fails.**
  Run: `pnpm build && pnpm test:e2e tests/e2e/editing.spec.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement the wiring, commands, buttons and hint.** Register the edit commands in `EditorScreen`'s effect and unregister on unmount.

- [ ] **Step 4: Run the full check.**
  Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`
  Expected: all pass.

- [ ] **Step 5: Commit** with `feat(editor): place, select, box select, delete and undo/redo in both views`.

- [ ] **Step 6: Chunk report. STOP.** Ask before pushing `slice-4/editing`. After the push, report:
  - what you can try: `pnpm dev` → New → double-click, click, shift-click, box, Ctrl+A, Delete, undo/redo, in both views
  - CI status on all three OSes
  - new strings: the hint, the Undo and Redo tooltips and labels
  - calls made in this chunk: cell-under-pointer placement, Esc closes a drawer before deselecting

  Wait for approval before Chunk 2.

---

## Chunk 2: Moving and resizing

### Task 6: Move and resize drags, with previews

**Files:**
- Modify: `src/renderer/src/render/hit-test.ts` (+ test), `src/renderer/src/features/editor/gestures.ts` (+ test)

**Interfaces:**
- Produces:
  - `hit-test.ts`: `endEdgeAt(view: ViewParams, notes: readonly Note[], x: number, y: number): string | null`, the note whose resize zone contains the point (`UI_SPEC.md` §6.2). Rules:
    - The zone spans 6px past the end and 2px inside, with the inside part capped at ¼ of the note's on-screen length.
    - When another note on the same pitch starts exactly at this note's end, the seam gets 3px on each side for resizing the earlier note.
    - The time axis's direction comes from the transform (compare `noteRect` with the end tick's position). It never branches on orientation by name.
  - `gestures.ts` adds intents:
    ```ts
    | { kind: 'drag'; op: 'move'; ids: readonly string[]; deltaTick: number; deltaPitch: number; done: boolean }
    | { kind: 'drag'; op: 'resize'; ids: readonly string[]; deltaTick: number; done: boolean }
    ```
    - Down on a resize zone (checked before the note body) → a resize drag of the selection if that note is selected, or of that note alone if not (it becomes the selection).
    - Down on a note body and moving past the threshold → a move of the selection (the note becomes the selection if it wasn't selected).
    - Move delta:
      - With snap, the grabbed note's new start is `snapStartTick(meters, grabbedStart + rawDelta, gridSetting)`, and the delta is that minus the grabbed start.
      - `deltaPitch` comes from the pitch under the pointer minus the pitch at down.
      - Alt at `down` flips snap for this drag (`'none'` ↔ the grid).
    - Resize delta: the new end snaps with `snapStartTick` to the nearest line (exact with snap off). The new length is at least one tick with snap off, or one grid value with snap on.
    - A double-click inside a resize zone returns `{ kind: 'none' }` (it grabs the edge, never places).
  - The caller previews with `tryEdit(moveNotes | resizeNotes, …)` on every move and commits with `performEdit` on `done`. A refused `done` changes nothing.

- [ ] **Step 1: Write the failing tests.**
  - `hit-test.test.ts`, in both orientations:
    - A 480-tick note at `pxPerTick 0.1`: 5px past the end → hit, 1px inside → hit, 3px inside → miss.
    - **Review Focus 3:** a 20-tick note at `pxPerTick 0.01` (0.2px): the inside part is ≤ 0.05px, so a point at the note's middle is not an edge hit, and `noteAt` still returns it.
    - Two touching same-pitch notes: 2px before the seam → the earlier note's edge, 2px after → the earlier note's edge, 5px after → `null` from `endEdgeAt`, and `noteAt` returns the later note.
  - `gestures.test.ts`, run in both orientations:
    - A move of a selected eighth at tick 240 dragged ~1.4 eighths later, with snap on → `deltaTick: 480`. With Alt → the exact raw delta (rounded to an integer tick).
    - Dragging one key up → `deltaPitch: 1`.
    - A resize from 240 long, dragged ~1.6 eighths → `deltaTick: 480`.
    - **Review Focus 4:** a move that would put the start at −120 → the intent still reports that delta, so the command refuses it (`invalid`). The gesture never clamps. A test with `tryEdit` shows `ok: false`.
    - A double-click inside the resize zone → `none`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/render/hit-test.test.ts src/renderer/src/features/editor`

- [ ] **Step 3: Implement `endEdgeAt` and the drag intents.**

- [ ] **Step 4: Run them to verify they pass.**

- [ ] **Step 5: Commit** with `feat(editor): move and resize drags with snap, Alt to flip snap`.

### Task 7: The conflict highlight, refusal flash and cursors

**Files:**
- Create: `src/renderer/src/features/editor/refusal.ts`, `refusal.test.ts`, `src/renderer/src/features/editor/PointerMessage.tsx` (+ `.module.css`)
- Modify: `src/renderer/src/render/overlay.ts`, `src/renderer/src/render/canvas2d/draw-notes.ts` (+ test), `EditorCanvas.tsx`

**Interfaces:**
- Produces:
  - `overlay.ts` adds:
    ```ts
    preview: {
      /** Ghost notes at their would-be positions. */
      notes: readonly Pick<Note, 'id' | 'pitch' | 'startTick' | 'durationTicks' | 'hand'>[]
      refused: boolean
      /** Existing notes the preview would hit. */
      hitIds: ReadonlySet<string>
    } | null
    flash: { ids: ReadonlySet<string>; until: number } | null
    ```
  - Drawing (`UI_SPEC.md` §6.5):
    - While a preview is shown, the dragged notes are drawn at their preview positions, not their originals.
    - If it is refused: the preview notes are `danger` at 60% opacity, each hit note gets a 2px `danger` outline, and a dashed outline marks the originals (where they return).
    - `flash`: a 2px `danger` outline on `ids` until `until`. The draw loop invalidates again until the flash ends (about 1000 ms).
  - `refusal.ts`: `refusalMessage(project: Project, result: CommandResult): string | null`.
    - `'overlap'` → "Would overlap another {name}", where `{name}` is `spellPitch(pitch, keyAt(project, startTick))` of the first hit existing note, and `keyAt` is the last key change at or before that tick.
    - `'out-of-range'` → "Outside the keyboard" (a **new string**).
    - Other reasons (`invalid`, such as a negative start) → `null`. The red preview alone shows the refusal.
  - `PointerMessage.tsx`: a small label 12px from the pointer while a refused preview is shown, or near the selection during a flash.
  - Cursors on the canvas host: `ns-resize` / `ew-resize` over a resize zone (the transform decides which), `move` over a note, `not-allowed` while the preview is refused.

- [ ] **Step 1: Write the failing tests.**
  - `refusal.test.ts`: overlap with a D4 note in C major → "Would overlap another D4". With a key change to E♭ major before that tick, pitch 63 → "Would overlap another E♭4". Out of range → "Outside the keyboard". `invalid` → `null`.
  - `draw-notes.test.ts`:
    - With a refused preview, the preview fill has `globalAlpha 0.6` and the `danger` color, and the hit note has a `danger` stroke of width 2.
    - With an accepted preview, the moved note is drawn only at the preview rect.

- [ ] **Step 2: Run them to verify they fail.**

- [ ] **Step 3: Implement it.** Then, in `EditorCanvas`:
  - On each drag move, run `tryEdit` and build `preview` from the result.
  - Set `hitIds` from the refusal's `noteIds` minus the dragged IDs.
  - On `done`, commit with `performEdit` if the preview was accepted, otherwise drop it.
  - Write a `move` with `deltaTick === 0 && deltaPitch === 0` as no edit.

- [ ] **Step 4: Run the unit tests and the e2e suite.**

- [ ] **Step 5: Commit** with `feat(editor): conflict highlight, refusal message and cursors`.

### Task 8: Arrow nudges, the Grid selector and snap

**Files:**
- Modify: `src/shared/shortcuts.ts` (+ test), `src/renderer/src/app/keymap.ts` (+ test), `src/renderer/src/app/commands.ts` (+ test), `src/renderer/src/app/keyboard.ts`, `src/main/menu.ts` (+ test), `edit-commands.ts`, `BottomBar.tsx`
- Create: `src/renderer/src/features/editor/nudge.ts`, `nudge.test.ts`, `src/renderer/src/features/editor/GridSelector.tsx` (+ `.module.css`), `src/renderer/src/features/editor/grid-choice.ts`, `grid-choice.test.ts`

**Interfaces:**
- Produces:
  - **Shortcut table:** position bindings may carry `mod?: true`. `grid.triplet` becomes `pos('Digit3', { mod: true })`, which ends the slice 3 stopgap. `matchRendererKey` matches it on `code` with Ctrl (Cmd on macOS). Main shows the label without registering it (`registerAccelerator: false`), like the other position keys.
  - **Command payloads:** `CommandRegistry.run(id, payload?: CommandPayload)` with `type CommandPayload = { key?: string }`. Handlers receive it. `keyboard.ts` passes `{ key: e.key }`. Menus pass nothing.
  - `nudge.ts`:
    - `arrowDelta(key: string, orientation: Orientation, far: boolean, project: Project, selection: readonly string[], grid: GridId): { deltaTick: number; deltaPitch: number }`. This is the one place an arrow is mapped to an axis (`UI_SPEC.md` §10.1).
    - Falling: ↑ is later in time, ↓ is earlier, → is up in pitch, ← is down. Roll: → is later, ← is earlier, ↑ is up in pitch, ↓ is down.
    - One step is `GRID_TICKS[grid]` or one semitone, whether snap is on or off. Far is one octave (12), or **(call)** the length of the measure containing the earliest selected note's start.
  - `edit.nudge` / `edit.nudgeFar` run `performEdit(moveNotes, …)`. When refused, they set the overlay `flash` to the hit IDs and show the refusal message near the selection (`UI_SPEC.md` §6.5, "Refused edits without a drag").
  - `grid-choice.ts`:
    - `gridForCommand(id, current: GridId): GridId`. A digit picks the base value, keeping triplet on when the new value has a triplet. `grid.triplet` toggles between `x` and `x-triplet`, and is unavailable on whole.
    - `gridLabel(grid: GridId): { glyph: GlyphName; triplet: boolean; name: string }` with names "64th", "32nd", "Sixteenth", "Eighth", "Quarter", "Half", "Whole", plus " triplet" (`UI_SPEC.md` §6.3).
  - `GridSelector.tsx`: the bottom-bar select showing the vector glyph plus the name ("♪ Eighth", "♪³ Eighth triplet"), listing the 13 values. Beside it is a snap toggle button (magnet icon, inline SVG) with `aria-pressed` and the tooltip "Snap to grid (G)".
  - Commands `grid.*` and `grid.snap` are registered with `isChecked`, so the menu radio and checkbox state follows. The grid lines redraw on change (the view store is already subscribed).

- [ ] **Step 1: Write the failing tests.**
  - `nudge.test.ts`: `ArrowUp` in falling → `{ deltaTick: 240, deltaPitch: 0 }` at eighth. `ArrowUp` in roll → `{ 0, 1 }`. Far `ArrowRight` in roll with the earliest note in a 3/4 measure → `deltaTick: 1440`. Far `ArrowLeft` in falling → `deltaPitch: -12`.
  - `grid-choice.test.ts`: `gridForCommand('grid.triplet', 'eighth') === 'eighth-triplet'`, `gridForCommand('grid.quarter', 'eighth-triplet') === 'quarter-triplet'`, `gridForCommand('grid.whole', 'eighth-triplet') === 'whole'`, and Triplet on `'whole'` returns `'whole'` (the command is disabled there). `gridLabel('16th-triplet').name === 'Sixteenth triplet'`.
  - `keymap.test.ts`: on AZERTY-like input (`code: 'Digit3', key: '"'`, Ctrl) → `grid.triplet`. On darwin with `metaKey` → `grid.triplet`. Plain `Digit3` → `grid.16th`.
  - `commands.test.ts`: `run(id, { key: 'ArrowUp' })` passes the payload to the handler.
  - `menu.test.ts`: the Triplet item shows its accelerator with `registerAccelerator: false`.
  - Extend `tests/e2e/editing.spec.ts`:
    - Select a note, press `ArrowUp` in falling → `data-selection-start` grows by 240. (Add `data-selection-start` and `data-selection-pitch`, the earliest selected note's, to the host.)
    - Press `5` → the Grid selector reads "Quarter". Press `ControlOrMeta+3` → "Quarter triplet". Press `g` → the snap button is unpressed.
    - Move a note onto another with the arrows → the count is unchanged, and the message "Would overlap another" is visible.

- [ ] **Step 2: Run them to verify they fail.**

- [ ] **Step 3: Implement it.**

- [ ] **Step 4: Run the full check.**
  Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`

- [ ] **Step 5: Commit** with `feat(editor): arrow nudges, Grid selector, snap toggle, position-based Triplet`.

- [ ] **Step 6: Chunk report. STOP.** Ask before pushing. Then report:
  - what to try: drag to move, end-edge resize, Alt-drag, overlap refusals, arrows and Ctrl+arrows, digits, Ctrl+3, G
  - CI status
  - new strings: "Would overlap another {note}", "Outside the keyboard", the grid names, "Snap to grid (G)"
  - flagged for manual testing: Alt-drag on Linux desktops, Option-drag on macOS, Cmd+3 on macOS and AZERTY
  - calls: far nudge uses the earliest note's measure, and with snap on a resize keeps at least one grid value

  Wait for approval before Chunk 3.

---

## Chunk 3: Clipboard and selection strip

### Task 9: Cut, copy, paste and Duplicate

**Files:**
- Modify: `edit-commands.ts`, `src/renderer/src/state/selection-store.ts` (adds `clipboard`), `editing.ts` (+ test)

**Interfaces:**
- Produces:
  - `selection-store.ts`: `clipboard: readonly ClipboardNote[]`, `setClipboard(notes)`. It's the in-app clipboard (UI state, session only, not the system clipboard).
  - `editing.ts`:
    - `cutSelection(): CommandResult`: copies, then deletes in **one** undo step (`performEdit(deleteNotes, …, [])` after `setClipboard`).
    - `pasteClipboard(): CommandResult`: targets `insertion?.tick ?? 0` (D23; the playhead arrives in slice 6). The pasted notes become the selection.
    - `duplicateSelection(): CommandResult`: `pasteNotes` at the selection's last end tick. The copies become the selection (`UI_SPEC.md` §6.5).
  - Commands `edit.cut`, `edit.copy` and `edit.duplicate` are enabled with a non-empty selection. `edit.paste` is enabled with a non-empty clipboard. Refused paste or duplicate → `flash` + message, as in Task 8.
  - Text fields keep their own Cut/Copy/Paste. The slice 3 text-focus passthrough already routes those menu items to the field.

- [ ] **Step 1: Write the failing tests** in `editing.test.ts`:
  - Copy two notes at ticks 480 and 720. Set the insertion point to tick 1920, then paste → 4 notes. The new ones are at 1920 and 2160 with the same pitches, and they're selected.
  - Paste with no insertion point → the copies of eighth notes at 480 and 720 land at 0 and 240.
  - Paste onto the originals (insertion at 480) → `ok: false, reason: 'overlap'`, with nothing changed and no history step.
  - Cut → 0 notes. One undo → both back. The history grew by exactly 1.
  - Duplicate of notes spanning 480–960 → copies start at 960.
  - e2e: select a note, `ControlOrMeta+c`, click an empty spot later in time, `ControlOrMeta+v` → +1 note. `ControlOrMeta+d` → +1 note.

- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(editor): cut, copy, paste at the insertion point and duplicate`.

### Task 10: Selection strip: velocity and lengths in musical terms

**Files:**
- Create: `src/renderer/src/render/durations.ts`, `durations.test.ts`, `src/renderer/src/features/editor/SelectionStrip.tsx` (+ `.module.css`), `src/renderer/src/features/editor/strip-position.ts`, `strip-position.test.ts`
- Modify: `src/renderer/src/model/commands/notes.ts` (+ test), `EditorScreen.tsx`

**Interfaces:**
- Produces:
  - `notes.ts`: `changeVelocityBy: Command<{ noteIds: readonly string[]; delta: number }>`. It adds `delta` to each note, clamped to 1–127, in one step. It's a pure command with tests, like the rest.
  - `durations.ts`: `describeLength(ticks: number, measureTicks: number): string` (`UI_SPEC.md` §6.3).
    - Exact single values: "whole", "half", "quarter", "eighth", "sixteenth", "32nd", "64th", "quarter triplet", ….
    - Dotted forms: "dotted quarter" (720), "dotted eighth" (360).
    - Lengths at or above `measureTicks`: "N bar(s)" plus the remainder, e.g. "1 bar + eighth" (2160 in 4/4).
    - Otherwise a sum of at most two values, joined with " + ".
    - No exact match → the nearest single value with "~", e.g. "~ eighth".
    - `describeSelectionLength(lengths: readonly number[], measureTicks: number): string` returns "mixed" when they differ.
    - `measureTicks` is the measure containing the earliest selected note.
  - `strip-position.ts`: `stripAnchor(view: ViewParams, selectionRects: readonly Rect[], stripSize: Size, area: Size): { x: number; y: number }`. It places the strip just past the selection's later-in-time side and never over a selected rect: above the selection in falling, to the right in roll, flipped to the other side when that runs off the area. Orientation comes only from the rects and the transform's time direction.
  - `SelectionStrip.tsx`:
    - Shown when the selection isn't empty and no drag is in progress.
    - Velocity: a number field 1–127 showing the shared value or "mixed". Enter or blur sets the value with `setVelocity`. ▲▼ buttons and ↑/↓ in the field use `changeVelocityBy(±1)`.
    - Length: `describeSelectionLength`.
    - Hand buttons and Split… come in slice 5.
    - The strip repositions on selection and view changes through store subscriptions, not per frame.

- [ ] **Step 1: Write the failing tests.**
  - `notes.test.ts`: `changeVelocityBy` of +10 on velocities 120 and 50 → 127 and 60. A refused unknown ID → `invalid`.
  - `durations.test.ts` (4/4, `measureTicks` 1920): 720 → "dotted quarter", 2160 → "1 bar + eighth", 3840 → "2 bars", 160 → "eighth triplet", 250 → "~ eighth", 600 → "quarter + sixteenth", `describeSelectionLength([240, 480], 1920)` → "mixed".
  - `strip-position.test.ts`: in falling, the strip's bottom edge is above the topmost selected rect. In roll, its left edge is right of the rightmost selected rect. Near the area edge it flips side.
  - e2e: select a note → the strip shows "80" and "eighth". Type 100 + Enter → the field shows 100, and undo returns 80. Select two notes with velocities 80 and 100 → "mixed".

- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run the full check.**
- [ ] **Step 5: Commit** with `feat(editor): selection strip with velocity and musical lengths`.

- [ ] **Step 6: Chunk report. STOP.** Ask before pushing. Then report:
  - what to try: Ctrl+C/X/V/D, the strip in both views
  - CI status
  - new strings: the duration words and "mixed", "bar"/"bars", the velocity field's label and tooltips
  - calls: paste to tick 0 without an insertion point, the two-value limit on length sums

  **Before Chunk 4, ask the maintainer whether the YDP Grand Piano SF2 and its license are now in `resources/soundfonts/`.** Do not start Chunk 4 until they are.

---

## Chunk 4: Audio

### Task 11: The `AudioEngine` interface and audition logic

**Files:**
- Create: `src/renderer/src/audio/engine.ts`, `src/renderer/src/audio/fake-engine.ts`, `src/renderer/src/audio/audition.ts`, `audition.test.ts`

**Interfaces:**
- Produces:
  - `engine.ts`:
    ```ts
    export interface AudioEngine {
      /** Resolves once the soundfont is ready; rejects with a plain Error. */
      loadSoundfont(bytes: ArrayBuffer): Promise<SoundfontInfo>
      noteOn(pitch: number, velocity: number): void
      noteOff(pitch: number): void
      allNotesOff(): void
      readonly ready: boolean
      dispose(): void
    }
    export type SoundfontInfo = { name: string; keyRange: { low: number; high: number } }
    ```
    Slice 6 extends it with set-project, play, pause, seek, the position clock, and mute/hold (§7). They aren't declared now, since nothing would call them.
  - `fake-engine.ts`: `createFakeEngine(): AudioEngine & { events: Array<['on', number, number] | ['off', number]> }`.
  - `audition.ts`: `createAuditioner(engine: AudioEngine, now: () => number, setTimer: (cb: () => void, ms: number) => unknown): { play(notes: readonly Pick<Note, 'pitch' | 'velocity' | 'durationTicks' | 'startTick'>[], project: Project): void }`.
    - It plays each note for its real length at the tempo at its start (`tickToSeconds`), **capped at 1 s (call)**, and at most **8 notes (call)** at once (the lowest 8 pitches).
    - A new `play` stops the previous audition first.
    - It does nothing when `engine.ready` is false (**Review Focus 5**).

- [ ] **Step 1: Write the failing tests** in `audition.test.ts`, using the fake engine and a fake timer:
  - A quarter note at 120 BPM → `on` immediately, `off` after 500 ms. A whole note → `off` after 1000 ms (the cap).
  - 10 notes → 8 `on` events, the lowest pitches.
  - A second `play` before the first ends → `off` for the first notes comes before the new `on`.
  - Engine not ready → no events.

- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(audio): AudioEngine interface, fake engine and audition timing`.

### Task 12: Reading the bundled soundfont in main

**Files:**
- Modify: `src/shared/constants.ts` (`DEFAULT_SOUNDFONT_FILE`), `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`
- Create: `src/main/soundfont.ts`, `src/main/soundfont.test.ts`

**Interfaces:**
- Produces:
  - `DEFAULT_SOUNDFONT_FILE`: the exact file name the maintainer added. Check `resources/soundfonts/` before writing it.
  - The IPC channel `'audio:read-soundfont': { request: undefined; response: { ok: true; bytes: ArrayBuffer; name: string } | { ok: false; reason: 'missing' | 'unreadable' } }`. **New IPC contract, approved with this plan.** Slice 7's user soundfonts reuse it with a path chosen in main, never one sent from the renderer.
  - `soundfont.ts`: `soundfontPath(isPackaged: boolean, resourcesPath: string, appPath: string, devOverrideDir?: string): string`. The override (Task 13's test switch) applies only when not packaged. Packaged, it's `<resourcesPath>/soundfonts/<file>`. In development, it's `<appPath>/resources/soundfonts/<file>`. Also `readSoundfont(path): Promise<response>`.
  - Preload: `readSoundfont(): Promise<…>` on `window.api`.

- [ ] **Step 1: Write the failing tests** in `soundfont.test.ts`: the packaged and development paths (use `path.join`, so the test is OS-neutral). A missing file → `{ ok: false, reason: 'missing' }`. A temporary 4-byte file → `ok: true` with `byteLength 4`.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement the module, the handler and the preload method.**
- [ ] **Step 4: Run them to verify they pass**, and run `pnpm typecheck`.
- [ ] **Step 5: Commit** with `feat(main): read the bundled soundfont for the renderer`.

### Task 13: spessasynth implementation, auditioning in the editor, and the key range

**Files:**
- Create: `src/renderer/src/audio/spessasynth-engine.ts`, `src/renderer/src/state/audio.ts`
- Modify: `EditorCanvas.tsx`, `edit-commands.ts`, `electron.vite.config.ts` (only if needed to emit the worklet file as an asset), `ARCHITECTURE_SPEC.md` §7 (resolve the open item), `tests/e2e/editing.spec.ts`

**Interfaces:**
- Consumes: Tasks 11–12.
- Produces:
  - `spessasynth-engine.ts`: `createSpessasynthEngine(): AudioEngine`.
    - **First step: read the installed spessasynth_lib 4.4.12 README and type declarations** in `node_modules/spessasynth_lib`, and use the names they give for the worklet synthesizer class, the processor file and soundfont loading. Don't rely on older-version examples.
    - The processor file is imported with Vite's `?url` so it's emitted into `out/renderer/assets` and loaded with `audioWorklet.addModule(url)` from `'self'`. The existing CSP (`script-src 'self'`, `worker-src 'self' blob:`) must not change. If it must, stop and ask.
    - The `AudioContext` is created on the first pointer or key event in the Editor, which is when Chromium allows audio to start.
    - `keyRange` is read from the loaded soundfont's preset zones (the lowest and highest key any zone of preset 0 covers).
  - `state/audio.ts`:
    - `useAudioStore`: `{ status: 'idle' | 'loading' | 'ready' | 'missing' | 'failed'; previewNotes: boolean; keyRange: … | null; togglePreview() }`, with `previewNotes` defaulting to `true` (`UI_SPEC.md` §12) and lasting for the session.
    - `startAudio(): Promise<void>` loads once per app run.
    - `audition(ids: readonly string[]): void` does nothing unless `status === 'ready' && previewNotes`.
  - Editor: `place` auditions the created note. `select` auditions the intent's `audition` IDs (click and shift-click only, never box select or Select All, **call**).
  - `playback.audition` is registered as a checkbox command bound to `previewNotes`.
  - The canvas host gets `data-audio-status` for e2e.
  - **Missing file:** auditions are silent and editing continues. The message is slice 7's missing-soundfont banner, which is about user soundfonts. For the built-in file there's no banner in slice 4; log a console error and flag it in the chunk report (**call**).

- [ ] **Step 1: Write the failing e2e checks** in `editing.spec.ts`: after the first double-click, `data-audio-status` becomes `ready` within 10 s. Toggling the `playback.audition` menu item from main flips its `checked` state. Launched with `--soundfont-dir=<empty temp dir>` (a switch main honors only when `app.isPackaged` is false, passed to `soundfontPath` as an override), placing a note still works and the status is `missing` (**Review Focus 5**).
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement the engine, the store and the wiring.**
- [ ] **Step 4: Resolve the key-range open item.** Log `keyRange` once in development and record the real range of the YDP Grand Piano file in `ARCHITECTURE_SPEC.md` §7, replacing the "Open item". Then **stop and ask the maintainer** whether warnings for notes outside the range are needed (§7 lists the two moments), before writing any. If they are, they belong to the import (slice 7) and layout (slice 5) work, so note the decision in the spec only.
- [ ] **Step 5: Listen to it.** `pnpm dev`, place notes across the keyboard at velocity 80, and confirm they sound and stop. Note anything off about the default velocity for D3's "tune by ear" item in the chunk report.
- [ ] **Step 6: Run the full check.**
  Run: `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`
- [ ] **Step 7: Commit** with `feat(audio): spessasynth engine, bundled soundfont and note preview`.

### Task 14: Slice wrap-up

> **Moved (2026-12-05):** Step 1 was done in chunk 4 (commit 59126e3). Steps 2–3 now run at the end of Chunk 5 as Task 19, because the slice ends there.

- [ ] **Step 1: Check the README.** Update the status and features if `README.md` describes them (note editing, undo, preview audio). README changes need approval and go in the Step 2 list.
- [ ] **Step 2: Collect every new or changed in-app string in this slice** (`ARCHITECTURE_SPEC.md` §9), marking each as from `UI_SPEC.md` or new:
  - the hint
  - the Undo and Redo labels and tooltips
  - "Would overlap another {note}" and "Outside the keyboard"
  - the grid names and "Snap to grid"
  - the duration words, "mixed" and "bar(s)"
  - the velocity field's label and tooltips
  - any audio status text
- [ ] **Step 3: Chunk report and slice summary. STOP.** Ask before pushing and before opening the pull request. The pull request description includes:
  - what changed and how it was tested
  - the Step 2 list and any README changes
  - flagged for manual testing on macOS and Linux:
    - Alt and Option drag
    - Cmd+3 and AZERTY Ctrl+3
    - audio output and first-gesture audio start on each OS
    - the worklet loading in the packaged app
  - the key-range finding
  - the default-velocity listening note (D3)

  CI must pass on Windows, macOS and Linux. The maintainer reviews and merges.

---

## Chunk 5: Note lanes, black-key shade and sticky note length

Added 2026-12-05. After trying chunks 1–3, the maintainer approved three changes (session ledger, 2026-12-04):

1. **Even note lanes.** In the falling view, a white-key note is as wide as its white key, so it spills into the black-key lanes beside it. Instead, the falling view uses 12 even lanes per octave, like the back of a real piano's keys. The on-screen keyboard keeps full-width white key fronts, and its black keys sit on the lanes. The piano roll already uses even rows.
2. **Darker notes on black keys.** A note on a black key is filled with a slightly darker shade of its hand color. The shade is derived (same hue and saturation, lower lightness), like `hand.*.ink`, so custom colors get one too. It applies in both Editor views, and Showcase uses it later.
3. **Sticky note length.** New notes take the length of the last note you resized. Picking a grid value resets it to that value. The bottom bar shows the current length. It lasts for the session only.

Not in this chunk: pasting at the clicked pitch. It was only an idea, and the maintainer is undecided.

**Chunk 5 globals** (in addition to the Global Constraints above):
- **The rule "New notes: … length one grid value (`GRID_TICKS[grid]`), even with snap off" is replaced:** new notes are `newNoteTicks` long (Task 18), which is one grid value until a resize changes it.
- **Lane geometry, falling view:**
  - Every pitch gets a lane `laneW = 7 × whiteKeyPx / 12` wide, starting at `(pitch × 7/12 − whitesBelow(low)) × whiteKeyPx`. `whitesBelow(p)` counts the white keys among MIDI 0 … p−1.
  - White key fronts stay at `whiteIndex × whiteKeyPx`, `whiteKeyPx` wide.
  - The axis extent stays `whiteKeyCount × whiteKeyPx`, so the keyboard still fills the canvas width.
- **Shade:** the black-key shade is the hand color at HSL lightness − 0.08, clamped to ≥ 0, with the same hue and saturation. The value is provisional and gets tuned by eye in the chunk report.
- **Copy:** every new string goes in the chunk report for approval.

**Chunk 5 Review Focus:**
1. **The edges of the layout.** Each layout leaves thin strips with no lane at its ends (for 88 keys: 0.25 white key left of A0, 0.42 right of C8). `pitchAt` returns null there, and a double-click there places nothing and throws nothing. Pinned in Task 16.
2. **Neighbouring lanes never overlap.** Every offset maps to exactly one pitch, or to null. A click on the edge between E and F, or B and C, picks the lane it's in. Pinned in Task 16.
3. **Extreme custom colors.** For black (`#000000`), white (`#ffffff`) and grey (zero saturation), the shade is a valid `#rrggbb` and black stays black. Pinned in Task 17.
4. **The sticky length after refused, undone or snap-off resizes.** A refused resize leaves `newNoteTicks` unchanged. An undone resize doesn't change it either, because it's session UI state and not part of history. A snap-off resize to 250 ticks makes new notes 250 ticks long, shown as "~ eighth". Pinned in Task 18.
5. **Opening another arrangement.** It resets `newNoteTicks` to one grid value. Pinned in Task 18.

### Task 15: Spec updates for chunk 5

**Files:**
- Modify: `UI_SPEC.md`, `ARCHITECTURE_SPEC.md`

- [ ] **Step 1: `UI_SPEC.md`.**
  - **§3.1 color tokens table:** add a `hand.*.black` row: "Fill of notes on black keys: the hand color at HSL lightness − 0.08, same hue and saturation **(call: derived, so custom colors get a matching shade; tuned by eye)**".
  - **§6.1 bottom bar line:** add "new-note length" after the Grid selector.
  - **§6.2 "Double-click empty":** "Place a note at the new-note length, in the active hand".
  - **§6.3:**
    - In the snap bullet, "Double-click still places a note one grid value long" becomes "Double-click still places a note at the new-note length".
    - Add a bullet: "**New-note length:** one grid value to start. Resizing a note makes the new length the length of new notes. Picking a grid value (selector, digit keys, Triplet) resets it to that value. The bottom bar shows it as 'New notes: {length in musical terms}'. It lasts for the session."
  - **§6.5 small states table:** add a row "Note on a black key | Filled with `hand.*.black` instead of the hand color".
  - **§6.7 key axis, falling view:** add "Notes fall in 12 even lanes per octave, like the back of a real piano's keys. White key fronts on the keyboard keep their full width, and black keys sit on their lanes (7⁄12 of a white key wide). The same holds in Showcase."
- [ ] **Step 2: `ARCHITECTURE_SPEC.md`.**
  - **D7's snap-off bullet:** "Double-click still places a note one grid value long" becomes "Double-click still places a note at the new-note length (`UI_SPEC.md` §6.3)".
  - **§9 slice 4:** add one line: "Chunk 5 (maintainer feedback): even note lanes in the falling view, darker notes on black keys, and sticky new-note length."
  - Change nothing else.
- [ ] **Step 3: Commit** with `docs: spec for even note lanes, black-key shade and sticky note length`.

### Task 16: Even note lanes in the falling view

**Files:**
- Modify: `src/renderer/src/render/pitch-axis.ts` (+ test), `src/renderer/src/render/keyboard-keys.ts` (+ test), `src/renderer/src/render/canvas2d/draw-notes.ts` (the radius line)

**Interfaces:**
- Produces:
  - `PitchAxis.face(pitch: number): { start: number; end: number }`: the on-screen key's extent along the axis.
    - `keyboardPitchAxis`: white keys → the full white key front; black keys → their lane (the same as `span`).
    - `uniformPitchAxis`: the same as `span`.
  - `keyboardPitchAxis(range, whiteKeyPx)` keeps its name and signature. `span` and `pitchAt` follow the lane geometry in the chunk globals, and `pitchAt` returns null in the edge strips.
- Consumers that change: `planKeyboard` (falling view) uses `face` for key rects. The note radius in `drawNotes` uses `face(REFERENCE_WHITE_KEY)` (UI_SPEC §6.7: radius from the white-key width). Every other `span` user keeps `span` (notes, black-key lane shading, hit-testing, centering).

- [ ] **Step 1: Write the failing tests** in `pitch-axis.test.ts`, for the 88-key range (21–108) with `whiteKeyPx` 12, so `laneW` is 7:
  - Every pitch's span is 7 wide. `span(21).start` is 3, `span(108).end` is 619, and `extent` is 624.
  - The spans of consecutive pitches touch (`span(p).end === span(p + 1).start`) and never overlap.
  - `pitchAt(0)` and `pitchAt(2.9)` are null, `pitchAt(3)` is 21, `pitchAt(619)` is null, and `pitchAt(623.9)` is null.
  - `pitchAt(span(p).start)` is p for every p in range, and so is `pitchAt(span(p).end − 0.01)`.
  - `face(60)` (C4, a white key) is 12 wide and starts at the white key's index × 12. `face(61)` equals `span(61)`.
  - For 61 keys (36–96), `span(36).start` is 0. For 128 keys (0–127), `span(0).start` is 0 and `span(127).end` < `extent`.
  - `uniformPitchAxis`: `face(p)` equals `span(p)`.
- [ ] **Step 2:** In `keyboard-keys.test.ts`, the falling view's white key rects are `whiteKeyPx` wide and tile the keyboard without gaps, and black key rects equal their lanes. In the piano roll, the rects are unchanged.
- [ ] **Step 3: Run them to verify they fail.** Run `pnpm vitest run src/renderer/src/render/pitch-axis.test.ts src/renderer/src/render/keyboard-keys.test.ts`. Expected: FAIL (`face` doesn't exist, and the spans are wrong).
- [ ] **Step 4: Implement it.** The lanes are uniform with an offset (`p × 7/12 − whitesBelow(low)` white keys), so `span` and `pitchAt` are closed-form. `pitchAt` is `floor(offset / laneW + whitesBelow(low) × 12/7)`, then null if it's outside low–high or the offset is outside the lane.
- [ ] **Step 5: Run the render tests and the e2e editing spec.** Some e2e coordinates may assume the old white-key widths. Fix them by reading positions through the existing helpers, not by hard-coding new pixels.
- [ ] **Step 6: Look at it.** Run `pnpm dev`, open both views, and take a screenshot of the falling view for the chunk report.
- [ ] **Step 7: Commit** with `feat(render): even note lanes in the falling view`.

### Task 17: Darker notes on black keys

**Files:**
- Modify: `src/renderer/src/render/tokens.ts` (+ test), `src/renderer/src/render/canvas2d/draw-notes.ts` (+ test)

**Interfaces:**
- Produces:
  - `deriveBlackKeyShade(hex: string): string` in `tokens.ts`: the hand color at HSL lightness − 0.08, clamped to ≥ 0, same hue and saturation, as `#rrggbb`. Factor the HSL conversion that `deriveInk` already does into two private helpers (`hexToHsl`, `hslToHex`) and use them in both. `deriveInk`'s output must not change.
  - `Theme.colors` gains `hand.${HandColorKey}.black`, set in `buildTheme` for each hand, including custom colors. `app/theme.ts` already writes every theme color as a CSS variable, so nothing changes there.
  - `drawNotes`: a note's fill is `hand.{hand}.black` when `isBlackKey(note.pitch)`, else `hand.{hand}`. The same applies to drag previews and ghosts that show a note in its hand color.

- [ ] **Step 1: Write the failing tests.**
  - `tokens.test.ts`:
    - `deriveBlackKeyShade('#45d3c4')` has the same hue (±1°) and saturation (±0.01) as `#45d3c4`, and lightness 0.08 lower (±0.005).
    - `deriveBlackKeyShade('#000000')` is `#000000`.
    - `deriveBlackKeyShade('#ffffff')` is `#ebebeb`.
    - A grey (`#7a849f`) gives a valid `#rrggbb`.
    - `deriveInk` gives the same output as before for the three default hand colors.
    - `buildTheme({ right: '#ff0000' }).colors['hand.right.black']` equals `deriveBlackKeyShade('#ff0000')`.
  - `draw-notes.test.ts`: with the recording context, a right-hand note at pitch 61 is filled with `hand.right.black`, and at pitch 60 with `hand.right`.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass,** plus `pnpm typecheck`.
- [ ] **Step 5: Commit** with `feat(render): darker shade for notes on black keys`.

### Task 18: Sticky new-note length

**Files:**
- Modify: `src/renderer/src/state/view-store.ts` (+ test), `src/renderer/src/features/editor/gestures.ts` (+ test), `src/renderer/src/features/editor/EditorCanvas.tsx`, `src/renderer/src/render/renderer.ts`, `src/renderer/src/render/canvas2d/draw-notes.ts`, `src/renderer/src/features/editor/BottomBar.tsx`, `tests/e2e/editing.spec.ts`
- Create: `src/renderer/src/features/editor/NewNoteLength.tsx` (+ `.module.css`)

**Interfaces:**
- Produces:
  - `useViewStore`:
    - new fields `newNoteTicks: number | null` (null = one grid value) and `setNewNoteTicks(ticks: number): void`
    - a selector helper `newNoteLength(): number` that returns `newNoteTicks ?? GRID_TICKS[grid]`
    - `setGrid` (any call, even with the current value) and `resetForProject` set `newNoteTicks` to null
  - `GestureEnv` gains `newNoteTicks: number`. The `place` intent's `durationTicks` is `env.newNoteTicks`, replacing `GRID_TICKS[env.grid]`.
  - The resize drag intent gains `grabbedId: string`, the note whose edge was grabbed.
  - `EditorCanvas`: after a **committed, successful** resize, `setNewNoteTicks(<the grabbed note's new durationTicks>)`. Previews, refusals and moves never change it.
  - `FrameInput` gains `newNoteTicks: number`. `drawInsertion` uses it instead of `GRID_TICKS[frame.grid]`.
  - `NewNoteLength`: bottom-bar text "New notes: {describeLength(newNoteLength(), measureTicks)}". `measureTicks` is the length of the first measure **(call)**, using the same measure helper as the strip. The tooltip is "Resize a note to change this. Picking a grid value resets it." It sits right after `GridSelector`, subscribes with narrow selectors, and never re-renders per frame.

- [ ] **Step 1: Write the failing tests.**
  - `view-store.test.ts`:
    - With the grid on eighth, `newNoteLength()` is 240.
    - After `setNewNoteTicks(480)`, it's 480.
    - After `setGrid('quarter')`, it's 480 because the value is reset to null and quarter is 480.
    - After `setNewNoteTicks(720)` then `setGrid('eighth')`, it's 240.
    - After `setNewNoteTicks(720)` then `resetForProject(p)`, it's one grid value.
  - `gestures.test.ts`: a double-click on empty space with `env.newNoteTicks` 720 gives a `place` intent with `durationTicks` 720. A resize drag's intents carry `grabbedId`.
  - e2e:
    1. Place an eighth note, then drag its end to a quarter's length. The bottom bar reads "New notes: quarter".
    2. Double-click an empty spot. The new note is 480 ticks long, read through the same test hook the other specs use.
    3. Press the digit key for eighth. The bar reads "New notes: eighth".
    4. Resize a note into an overlap so it's refused. The bar is unchanged.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run the full check:** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
- [ ] **Step 5: Commit** with `feat(editor): new notes take the last resized length`.

### Task 19: Slice wrap-up (Task 14 Steps 2–3)

- [ ] **Step 1: Collect every new or changed in-app string in the slice** (`ARCHITECTURE_SPEC.md` §9), marking each as from `UI_SPEC.md` or new. That's the Task 14 Step 2 list, plus "New notes: {length}" and its tooltip, and the README status line.
- [ ] **Step 2: Update `docs/manual-testing.md`** if chunk 5 adds anything platform-specific. It probably doesn't: lanes and colors are drawing, which CI's e2e covers on all three OSes.
- [ ] **Step 3: Chunk report and slice summary. STOP.**
  - **Ask before pushing.** After the push, add a "Chunk 5" section to PR #5.
  - **The report covers:**
    - what to try: the falling view's lanes and keyboard, black-key notes in the default and a custom color, and resize-then-place
    - the screenshot from Task 16
    - the shade amount, to tune by eye
    - the full string list
  - **Ask to mark PR #5 ready for review.** The slice is then complete. CI must pass on Windows, macOS and Linux. The maintainer reviews and merges.

**Slice 4 done:** you can write a short piece in either view, undo mistakes, and hear notes as you place them.
