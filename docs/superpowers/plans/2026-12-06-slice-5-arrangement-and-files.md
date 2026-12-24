# Slice 5: Arrangement and Files Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **This slice is built in five chunks. Stop at every "Chunk report" step and wait for the maintainer's approval before starting the next chunk.**

**Goal:** An arrangement with hands, a tempo change, a meter change and a key change survives quitting, including reopening by double-click (`ARCHITECTURE_SPEC.md` §9, slice 5).

**Architecture:**
- **Files.** Main owns every path. It reads and writes bytes, shows the native dialogs and keeps the open document's path. The renderer parses and serializes (`loadProject` / `serializeProject`, D25) and tells main the document's title, path and unsaved state. The renderer only ever sends back a path that main handed it earlier (from a dialog, the recent list or a launch argument). Main checks this against a registry.
- **Unsaved state** is derived, not tracked by hand. The renderer remembers the history entry that was last saved. The project is unsaved when that entry differs from the newest history entry, when it was never saved, or when loading repaired or migrated it. Undoing back to the save point makes it clean again.
- **Leaving** (‹ Start, Close, New, Open, a recent file, quit, window close) always goes through one renderer function, `confirmLeave()`. Window close and quit reach it through `app:close-requested`, but only while main's copy of the unsaved flag is set.
- **Settings** are one JSON file in `userData`, validated with Zod field by field in main. One bad field falls back to its default without wiping the rest. The renderer loads them once before the first render and writes changes back.
- **Hands, markers, drawers** use the existing commands (`assignHand`, `splitByPitch`, the marker commands, `setLayout`, `setMetadata`, `setHandColor`) through `performEdit`. The model gets two new commands, `flipHands` and `resetHandColors`. Marker hit-testing and drawing work in `(tick, pitch)` through the shared transform and never branch on orientation.

**Tech Stack:** Electron 44 (`dialog`, `app` single-instance lock, `open-file`), React 19, Zustand, Zod 4, Canvas 2D, Vitest, Playwright.

**Spec:** `ARCHITECTURE_SPEC.md` (§9 slice 5, D2, D5, D6, D11, D16, D18, D21, D27, §4, §7), `UI_SPEC.md` (§4, §5, §6.1, §6.4, §6.5, §6.6, §7.1–7.4, §8.1, §8.2, §10.1, §11, §12) and `CLAUDE.md`. Slices 1–4 are merged.

**Branch:** `slice-5/arrangement-and-files`, cut from `main`. After chunk 1, ask to open the slice's pull request as a draft. Each later chunk's push then runs CI on all three OSes. Ask before every push.

**Maintainer approval needed:** approving this plan approves:
- the new IPC channels listed in Tasks 3, 5, 6, 8 and 9 (`CLAUDE.md`: IPC contracts)
- the new model commands `flipHands` (Task 10) and `resetHandColors` (Task 18)
- the dev-only command-line switch `--test-user-data` (Task 6), which main ignores when packaged, like `--soundfont-dir`
- moving `GRID_IDS` into `shared/constants.ts` so main can validate the grid preference (Task 6)

## Design (approved 2026-12-06)

- **Chunks (maintainer chose "files first"):**
  1. Save and open, the unsaved prompt and the smoke test (Tasks 1–5)
  2. Settings file, Settings dialog, recent files and the file association (Tasks 6–9)
  3. Hands (Tasks 10–12)
  4. Tempo, meter and key markers (Tasks 13–16)
  5. Project and Look drawers, layout change, and the slice's done test (Tasks 17–19)
- **Hand colors (maintainer):** the Look drawer arrives in this slice with its Hand colors section and color picker. Slice 6 adds the Showcase section and "Preview in Showcase ▶". It's built in chunk 5, beside the Project drawer, so chunk 3 stays about hands in the editor.
- **Start-screen thumbnails (maintainer):** recent rows show a plain placeholder icon in this slice. Thumbnails come in slice 6, when Showcase-style rendering exists.
- **Calls for this slice** (the maintainer can overturn them at any chunk report):
  - **A never-saved arrangement counts as unsaved.** It shows the dot and asks on leaving. UI_SPEC §4 says an unsaved import asks "like any new arrangement".
  - New, with an arrangement open, asks to save **before** the New dialog opens.
  - The recent list holds **10** files, newest first. The native Open Recent menu shows each file's title.
  - The Settings dialog arrives now, with Editing (Preview note audio) and Accessibility (Hand side bars). Slice 7 adds the Sound section.
  - The recent row's **Showcase ▶** is shown disabled until slice 6, as Open and Import were in slice 3.
  - Saves are atomic: main writes a temporary file next to the target, then renames it over the target. A failed save never damages the old file.
  - The window title becomes "{title} — {app name}". On macOS the window also shows the edited dot (`setDocumentEdited`) and the file icon (`setRepresentedFilename`).
  - The active hand lasts for the session, across arrangements, like the grid. It starts on right (D16).
  - Edit › Add Tempo / Meter / Key Change… opens the tab popup at the insertion point's measure. Without one, it opens at the first measure whose downbeat is visible. There's no playhead until slice 6.
  - Hovering an add tab opens the tab popup. The popup closes when the pointer leaves both the tab and the popup, or on Esc or a click outside.
  - A marker edit that the model would refuse (D11 collision) disables Apply, with the reason in its place. The check runs live on each change with `tryEdit`, the same rule as invalid input (UI_SPEC §7.3).
  - A hand color commits one undo step when a drag on the square or strip ends, a preset is clicked, Enter is pressed in the hex field, or Default is clicked. During a drag the color previews through the theme only.
  - The Extended-layout warning (§7) shows when 128 keys is chosen and the loaded soundfont's range is narrower than 0–127, or isn't known yet. It appears in the New-arrangement dialog and the Project drawer.

## Global Constraints

- **No new dependencies.** Electron's `dialog`, `fs/promises` and Zod cover everything.
- The project changes only through `performEdit`. Commands take ticks and pitches, never pixels. Refused edits change nothing and create no undo step (D10, D11).
- Edit logic never branches on orientation. Only `render/transform.ts`, `render/viewport.ts` and `features/editor/nudge.ts` know which axis is which. The marker tab position is computed from the transform's screen points (Task 13), not from the orientation's name.
- React never re-renders per frame. The canvas reads stores with `getState()` and redraws through `invalidate`.
- **Files are identified by content** (`format: "compasillo-project"`), never by extension. Open accepts any extension, and the Open dialog offers "All files" too.
- **The renderer never sends main a path that main didn't hand it.** Main validates every renderer → main payload with Zod in `shared/ipc-schemas.ts`, and checks every path against its registry.
- Main calls `dialog.showOpenDialog`, `dialog.showSaveDialog` and `dialog.showMessageBox` through the `dialog` object at call time, never a destructured copy, so e2e tests can replace them with `app.evaluate`.
- The app name is never written literally. It comes from `APP_NAME`. The extension comes from `PROJECT_EXTENSION`.
- Keys: E, R, T, Shift+E/R/T/Y are position-based (already in the shortcut table). Standard commands are letter-based.
- Copy is short, plain and in sentence case. Every new or changed string goes in the chunk report and in Task 19's list for approval.
- Every e2e launch uses a fresh temporary `userData` folder (Task 6), so tests never touch the developer's real settings or each other's.
- Flag platform-specific behavior for manual testing: the file association, double-click opening and the `open-file` event, Cmd+S/Cmd+O, the close prompt on Cmd+Q and on closing the window (macOS keeps running), and the window title and edited dot.

## Review Focus

1. **A save that fails halfway.** A disk-full or permission error while saving must leave the old file untouched, keep the arrangement unsaved, and show "This file couldn't be saved." with the system reason. Pinned in Task 3 (atomic write, the target is unchanged after a failed rename) and Task 4 (the unsaved flag after a failed save).
2. **Undo back to the save point, and edits after an undo.** Save, edit, undo → clean. Save, undo, redo → clean. Save, undo, make a different edit → unsaved, even though the history has the same length. Pinned in Task 2.
3. **Opening a file that isn't a project, or is from a newer version.** Opening must show the right one-line message, leave the current arrangement open and unchanged, and add nothing to the recent list. Pinned in Task 4 (messages) and Task 8 (recent list only on success).
4. **A corrupt or hand-edited settings file.** One bad field (`grid: "banana"`), a non-array `recent`, or text that isn't JSON must start the app with defaults for the bad parts and keep the good parts. Pinned in Task 6.
5. **Double-clicking a file while the app is running with unsaved work.** The second launch hands the path to the running app (single-instance lock), which asks Save / Don't Save / Cancel before opening it. Cancel keeps the current arrangement. Pinned in Task 9.

---

## Chunk 1: Save and open

### Task 1: Branch, plan and spec updates

**Files:**
- Modify: `UI_SPEC.md` §5, `ARCHITECTURE_SPEC.md` §9 (slices 5 and 6)

- [ ] **Step 1: Create the branch.** `git switch -c slice-5/arrangement-and-files main`.
- [ ] **Step 2: `UI_SPEC.md` §5.** After the thumbnail bullet, add: "Until slice 6, rows show a plain placeholder icon instead of the thumbnail, and Showcase ▶ is disabled."
- [ ] **Step 3: `ARCHITECTURE_SPEC.md` §9.**
  - Slice 5, after the Hands bullet: "The Look drawer with hand colors and the color picker (`UI_SPEC.md` §8.2). Recent files show a placeholder icon; thumbnails come in slice 6."
  - Slice 6, first bullet: append "The Look drawer's Showcase section and Preview button. Start-screen thumbnails."
- [ ] **Step 4: Commit** the plan and the spec changes: `docs: slice 5 plan; Look drawer hand colors in slice 5, thumbnails in slice 6`.

### Task 2: Unsaved state and the title-bar dot

**Files:**
- Create: `src/renderer/src/state/document-store.ts`, `src/renderer/src/state/document-store.test.ts`
- Modify: `src/renderer/src/features/editor/TopBar.tsx` (+ `.module.css`), `src/renderer/src/features/new-arrangement/NewArrangementDialog.tsx`

**Interfaces:**
- Consumes: `History`, `HistoryEntry` (`model/history.ts`), `useProjectStore`.
- Produces, in `document-store.ts`:
  ```ts
  interface DocumentState {
    /** The file this arrangement was opened from or saved to; null before the first save. */
    path: string | null
    /** The newest history entry when last saved or opened; null = the empty history. */
    savedEntry: HistoryEntry | null
    neverSaved: boolean
    /** Loading repaired overlaps or migrated the file (LoadResult.needsSave). */
    needsSave: boolean
    markNew(): void
    markOpened(path: string, needsSave: boolean): void
    markSaved(path: string): void
    reset(): void
  }
  export const useDocumentStore
  export const isDirty: () => boolean
  /** For React: re-renders only when the answer changes. */
  export const useIsDirty: () => boolean
  export const startArrangement: (project: Project, opened?: { path: string; needsSave: boolean }) => void
  ```
  - `isDirty()` is `neverSaved || needsSave || newest(history) !== savedEntry`, where `newest` is the last entry of `history.past`, or null.
  - `markSaved` sets `savedEntry` to the newest entry and clears `neverSaved` and `needsSave`.
  - `startArrangement` calls `openProject`, then `markOpened` or `markNew`, then `useViewStore.getState().resetForProject` and `setScreen('editor')`. `NewArrangementDialog` uses it instead of its own three calls. `closeProject` callers also call `reset()`.
- `TopBar`: an unsaved dot after the title while `useIsDirty()` is true, with `aria-label="Unsaved changes"` and `data-testid="unsaved-dot"`.

- [ ] **Step 1: Write the failing tests** in `document-store.test.ts`, using `createProject`, `sequentialIds` and `performEdit(addNotes, …)`:
  - After `startArrangement(p)` (new), `isDirty()` is true. After `markSaved('/a.cmps')`, it's false and `path` is `/a.cmps`.
  - Opened with `needsSave: false` → clean. With `needsSave: true` → unsaved until `markSaved`.
  - **Review Focus 2:** save, edit → unsaved; undo → clean. Save, undo, redo → clean. Save, undo, a different edit → unsaved (same history length, different entry).
  - A refused edit after saving leaves it clean.
  - Selection-only changes leave it clean.
- [ ] **Step 2: Run them to verify they fail.** `pnpm vitest run src/renderer/src/state/document-store.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement the store, `startArrangement`, the dialog change and the dot.**
- [ ] **Step 4: Run them to verify they pass**, plus `pnpm vitest run src/renderer/src/state`.
- [ ] **Step 5: Commit** with `feat(state): derive unsaved changes from the history and show the dot`.

### Task 3: File access in main

**Files:**
- Create: `src/main/files.ts`, `src/main/files.test.ts`
- Modify: `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`

**Interfaces:**
- Produces, in `shared/ipc.ts` (**new IPC contracts**):
  ```ts
  export type OpenedFile = { path: string; text: string }
  export type OpenResult =
    | { ok: true; file: OpenedFile }
    | { ok: false; reason: 'canceled' | 'not-allowed' }
    | { ok: false; reason: 'io'; message: string }
  export type SaveResult =
    | { ok: true; path: string }
    | { ok: false; reason: 'canceled' }
    | { ok: false; reason: 'io'; message: string }
  /** null: no arrangement is open. */
  export type DocumentInfo = { path: string | null; title: string; dirty: boolean } | null
  export type UnsavedChoice = 'save' | 'discard' | 'cancel'
  ```
  `IpcChannels` gains:
  - `'file:open-dialog': { request: undefined; response: OpenResult }`
  - `'file:read': { request: { path: string }; response: OpenResult }`: `not-allowed` unless the path is in the registry
  - `'file:save': { request: { text: string; saveAs: boolean }; response: SaveResult }`: writes to the document's path, or asks for one when there's none or `saveAs` is true
  - `'document:confirm-unsaved': { request: { title: string }; response: UnsavedChoice }`
  - `'app:show-error': { request: { message: string; detail?: string }; response: undefined }`

  `IpcEvents` gains `'document:set-state': DocumentInfo` (renderer → main). `PreloadApi` gains `openFileDialog()`, `readFile(path)`, `saveFile(request)`, `confirmUnsaved(title)`, `showError(message, detail?)`, `setDocumentState(info)`.
- `ipc-schemas.ts`: `readFileSchema` (`{ path: string ≤ 4096 }`), `saveFileSchema` (`{ text: string ≤ 64 MiB; saveAs: boolean }`), `documentInfoSchema`, `confirmUnsavedSchema`, `showErrorSchema` (strings ≤ 2000).
- `files.ts`:
  - `createPathRegistry(): { allow(path: string): void; has(path: string): boolean }`. It compares `path.resolve`d paths.
  - `readProjectFile(path: string): Promise<OpenResult>`. An I/O error gives `{ ok: false, reason: 'io', message: error.message }`.
  - `writeFileAtomic(path: string, text: string): Promise<void>`. It writes `<dir>/.<name>.<random>.tmp`, then `rename`s it over `path`. On any failure it removes the temporary file and rethrows.
  - `defaultFileName(title: string): string`. It removes `<>:"/\|?*` and control characters, trims spaces and dots, falls back to `"Untitled"`, and appends `.${PROJECT_EXTENSION}`.
- `index.ts` keeps `documentInfo: DocumentInfo` and a registry. Handlers:
  - The Open dialog filters are "{APP_NAME} projects" (`PROJECT_EXTENSION`) and "All files" (`*`). A chosen path is allowed, then read.
  - Save: the target is the document's path when it's set and `saveAs` is false. Otherwise the Save dialog opens in `app.getPath('documents')` with `defaultFileName(title)` (or in the current file's folder for Save As). The chosen path is allowed, then written with `writeFileAtomic`.
  - `document:set-state` is accepted only when `path` is null or `registry.has(path)`. It stores the info and sets the window title to `"{title} — {APP_NAME}"` (`APP_NAME` alone when null). On macOS it also calls `setDocumentEdited(dirty)` and `setRepresentedFilename(path ?? '')`.
  - Confirm-unsaved is a `showMessageBox` with message `Save changes to “{title}”?`, buttons Save / Don't Save / Cancel, `defaultId` 0, `cancelId` 2.

- [ ] **Step 1: Write the failing tests** in `files.test.ts`, in a temp folder:
  - The registry: allowing `a/../b.cmps` makes `b.cmps` allowed. Other paths aren't.
  - `readProjectFile` on a missing file → `{ ok: false, reason: 'io' }` with a non-empty message.
  - `writeFileAtomic` creates the file with the exact text and leaves no `.tmp` file behind.
  - **Review Focus 1:** with the target's folder made read-only (or, on Windows, the target opened as a directory so `rename` fails), `writeFileAtomic` rejects, the old content is unchanged, and no `.tmp` file is left. Use whichever failure `fs` gives reliably on all three OSes. The simplest is a target path that is an existing directory.
  - `defaultFileName('A/B: "C"?')` → `AB C.cmps`. `defaultFileName('  ...  ')` → `Untitled.cmps`.
  - `ipc-schemas`: `saveFileSchema` rejects a non-string `text`; `documentInfoSchema` accepts `null`.
- [ ] **Step 2: Run them to verify they fail.** `pnpm vitest run src/main/files.test.ts`.
- [ ] **Step 3: Implement `files.ts`, the schemas, the handlers and the preload methods.**
- [ ] **Step 4: Run them to verify they pass**, plus `pnpm typecheck`.
- [ ] **Step 5: Commit** with `feat(main): open and save project files through native dialogs`.

### Task 4: Open, save and close in the renderer

**Files:**
- Create: `src/renderer/src/features/files/file-actions.ts`, `file-actions.test.ts`, `src/renderer/src/features/files/load-messages.ts`, `load-messages.test.ts`, `src/renderer/src/features/files/document-sync.ts`, `src/renderer/src/features/editor/Banner.tsx` (+ `.module.css`)
- Modify: `src/renderer/src/app/app-commands.ts`, `src/renderer/src/state/ui-store.ts`, `src/renderer/src/features/start/StartScreen.tsx`, `src/renderer/src/features/editor/TopBar.tsx`, `src/renderer/src/features/editor/EditorScreen.tsx`, `src/renderer/src/main.tsx`

**Interfaces:**
- Consumes: Tasks 2–3, `loadProject`, `serializeProject`, `LoadErrorCode`.
- Produces:
  - `load-messages.ts`: `loadErrorMessage(code: LoadErrorCode, appName: string): string` (UI_SPEC §11):
    - `wrong-format` → "This file isn't a {app} project."
    - `newer-version` → "This project was made with a newer version of {app}."
    - `not-json`, `invalid`, `broken-invariant` → "This file couldn't be opened."
    - Also the constants `IO_OPEN_MESSAGE = "This file couldn't be opened."` and `SAVE_FAILED_MESSAGE = "This file couldn't be saved."` (new string). Their `detail` is the system message.
  - `file-actions.ts`: `createFileActions(api: FileApi): FileActions`, where `FileApi` is the `Pick` of the six `PreloadApi` methods from Task 3. The app instance is `fileActions = createFileActions(window.api)`.
    ```ts
    interface FileActions {
      /** Resolves true when it's fine to leave: saved, discarded, or nothing unsaved. */
      confirmLeave(): Promise<boolean>
      save(saveAs: boolean): Promise<boolean>
      openFromDialog(): Promise<void>
      openPath(path: string): Promise<void>
      /** Parses and opens; on failure shows the message and changes nothing. */
      openText(file: OpenedFile): Promise<boolean>
      close(): Promise<void>
    }
    ```
    - `confirmLeave`: if `!isDirty()` → true. Otherwise `confirmUnsaved(title)`: `save` → `save(false)`, `discard` → true, `cancel` → false.
    - `save`: `saveFile({ text: serializeProject(project), saveAs })`. On `ok`, `markSaved(path)`. On `io`, `showError(SAVE_FAILED_MESSAGE, message)` and the arrangement stays unsaved. On `canceled`, false.
    - `openFromDialog` / `openPath`: `confirmLeave()` first, then read, then `openText`.
    - `openText` failure: `showError(loadErrorMessage(code, APP_NAME))`. The current arrangement is untouched. Success: `startArrangement(project, { path, needsSave })`. If `repairs.length > 0`, show the banner "Some overlapping notes were trimmed."
    - `close`: `confirmLeave()`, then `closeProject()`, document `reset()` and the start screen.
  - `ui-store.ts`: `banner: string | null`, `showBanner(text)`, `dismissBanner()`. `setScreen('start')` clears it.
  - `Banner.tsx`: a slim bar at the top of the editor stage with the text and a ✕ button (`aria-label="Dismiss"`).
  - `document-sync.ts`: `startDocumentSync(): () => void`. It sends `setDocumentState({ path, title, dirty })` when any of them changes, and `null` when no project is open. It's started in `main.tsx`.
  - Commands (`app-commands.ts`):
    - `file.open` (always enabled) → `openFromDialog`
    - `file.save` and `file.saveAs` (enabled with an arrangement) → `save(false)` / `save(true)`
    - `file.close` → `close()`. ‹ Start in `TopBar` runs it too.
    - `file.new` → `confirmLeave()` first when an arrangement is open, then the dialog.
  - `StartScreen`: Open… is enabled and runs `file.open`, with the tooltip from the shortcut table.

- [ ] **Step 1: Write the failing tests.**
  - `load-messages.test.ts`: each code's message with `appName` "X".
  - `file-actions.test.ts`, with a fake `FileApi` that records calls and returns scripted results:
    - Saving a never-saved arrangement calls `saveFile` with `saveAs: false` and text that `loadProject` reads back equal. Afterwards `isDirty()` is false and `path` is the returned path.
    - **Review Focus 1:** a save that returns `io` calls `showError` with "This file couldn't be saved." and the system message, and `isDirty()` stays true.
    - `confirmLeave` when clean → true without asking. Unsaved + `cancel` → false. Unsaved + `discard` → true. Unsaved + `save` + `ok` → true. Unsaved + `save` + `canceled` → false.
    - **Review Focus 3:** `openText` with `wrong-format.json`'s text → `showError("This file isn't a {APP_NAME} project.")`. The open project is the same object as before. `newer-version.cmps` → the newer-version message.
    - `openText` with `overlapping-v1.cmps` → the project opens, the banner text is set, and `isDirty()` is true.
    - `openPath` when `confirmLeave` resolves false doesn't call `readFile`.
- [ ] **Step 2: Run them to verify they fail.** `pnpm vitest run src/renderer/src/features/files`.
- [ ] **Step 3: Implement it.** The fixtures are read with `fs` in the test (node environment), as `tests/model/persistence-fixtures.test.ts` does.
- [ ] **Step 4: Run them to verify they pass**, plus `pnpm typecheck && pnpm lint`.
- [ ] **Step 5: Commit** with `feat(files): open, save and save as with the unsaved prompt and repair banner`.

### Task 5: Close and quit prompt, and the smoke test

**Files:**
- Create: `src/main/close-guard.ts`, `src/main/close-guard.test.ts`, `tests/e2e/files.spec.ts`
- Modify: `src/shared/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`, `src/renderer/src/main.tsx`

**Interfaces:**
- Produces:
  - `IpcEvents` gains `'app:close-requested': undefined` (main → renderer) and `'app:close-confirmed': undefined` (renderer → main). `PreloadApi` gains `onCloseRequested(cb): () => void` and `confirmClose(): void`. **New IPC contracts.**
  - `close-guard.ts`: `createCloseGuard(deps: { isDirty(): boolean; ask(): void }): { onClose(event: { preventDefault(): void }): void; confirmed(): void }`.
    - `onClose` lets the close through when clean or already confirmed. Otherwise it prevents it and calls `ask()` (sends `app:close-requested`). A second close while asking doesn't ask twice.
    - `confirmed()` allows the next close.
  - `index.ts`: the window's `close` event goes through the guard. `app:close-confirmed` marks it confirmed and closes the window. Quit (menu, Cmd+Q, `app.quit()`) closes the window first, so the same guard covers it. After a confirmed close, quitting continues as before.
  - `main.tsx`: `onCloseRequested(async () => { if (await fileActions.confirmLeave()) window.api.confirmClose() })`.

- [ ] **Step 1: Write the failing tests.**
  - `close-guard.test.ts`: clean → not prevented and `ask` not called. Unsaved → prevented and `ask` called once, even for two closes. After `confirmed()` → not prevented.
  - `tests/e2e/files.spec.ts` (**the slice smoke test, "save → reopen"**). Each test replaces the dialogs in main with `app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }) }, path)`, and likewise `showOpenDialog` and `showMessageBox`.
    1. New arrangement "Round trip" → place two notes → the unsaved dot shows. `ControlOrMeta+s` (through `pressAccelerator`) → the dot is gone, and the file exists in the temp folder.
    2. Close to the start screen. Open… (dialog returns that path) → the editor shows "Round trip" with `data-note-count="2"` and no dot.
    3. Edit, then press ‹ Start with `showMessageBox` returning Cancel (2) → still in the editor. Returning Don't Save (1) → start screen.
    4. Open `tests/fixtures/projects/wrong-format.json` → `showMessageBox` is called with "This file isn't a {APP_NAME} project." and the start screen stays.
    5. With unsaved changes, `window.close()` from main with the box returning Don't Save → the app exits (on macOS, the window closes).
- [ ] **Step 2: Run them to verify they fail.** `pnpm build && pnpm test:e2e tests/e2e/files.spec.ts`.
- [ ] **Step 3: Implement the guard, the wiring and the listener.**
- [ ] **Step 4: Run the full check.** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** with `feat(app): ask before closing or quitting with unsaved changes`.
- [ ] **Step 6: Chunk report. STOP.** Ask before pushing `slice-5/arrangement-and-files`, then ask to open the slice's pull request as a draft. After CI has run, report:
  - what to try: `pnpm dev` → New → edit → Ctrl+S, close, Open…, Save As…, ‹ Start with unsaved work, closing the window, opening a non-project file
  - CI status on all three OSes
  - new strings: "Unsaved changes" (dot label), "Save changes to “{title}”?", Save / Don't Save / Cancel, "{app} projects", "All files", "This file couldn't be saved.", "Dismiss", the window title format, plus the UI_SPEC §11 messages now in use
  - flagged for manual testing: Cmd+S / Cmd+Shift+S / Cmd+O, the close prompt on Cmd+Q and on closing the window on macOS, the edited dot and file icon in the macOS title bar, native dialogs on Linux desktops
  - calls made: never-saved counts as unsaved, New asks before the dialog, atomic saves, the window title

  Wait for approval before Chunk 2.

---

## Chunk 2: Settings, recent files and the file association

### Task 6: The settings file in main

**Files:**
- Create: `src/shared/settings-schema.ts`, `src/shared/settings-schema.test.ts`, `src/main/settings.ts`, `src/main/settings.test.ts`, `tests/e2e/launch-app.ts`
- Modify: `src/shared/constants.ts` (`GRID_IDS`), `src/renderer/src/model/grid.ts` (derives `GridId` from `GRID_IDS`), `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/main/index.ts`, `src/preload/*`, every `tests/e2e/*.spec.ts` (launch through the helper)

**Interfaces:**
- Produces:
  - `constants.ts`: `GRID_IDS`, the 13 grid IDs in the order `model/grid.ts` uses today. `GridId` becomes `(typeof GRID_IDS)[number]`, and nothing else changes.
  - `settings-schema.ts`:
    ```ts
    export const RECENT_LIMIT = 10
    export type RecentEntry = { path: string; title: string; openedAt: string } // ISO time
    export type Settings = {
      recent: RecentEntry[]
      /** Slice 7: a user soundfont. Unused until then. */
      soundfontPath: string | null
      grid: GridId
      snap: boolean
      auditionNotes: boolean
      handSideBars: boolean
    }
    export const DEFAULT_SETTINGS: Settings // [], null, 'eighth', true, true, false
    /** Never throws: each field falls back to its default on its own. */
    export const parseSettings: (raw: unknown) => Settings
    export type SettingsPatch = Partial<Pick<Settings, 'grid' | 'snap' | 'auditionNotes' | 'handSideBars'>>
    export const settingsPatchSchema // strict
    export type SettingsView = Omit<Settings, 'recent'> & {
      recent: (RecentEntry & { exists: boolean; displayPath: string })[]
    }
    ```
    `parseSettings` uses each field's schema with `.catch(default)`. In `recent`, invalid entries are dropped, not the whole list. The list is capped at `RECENT_LIMIT`.
  - `settings.ts`: `createSettingsStore(file: string, deps: { now(): Date; exists(path: string): boolean; home: string }): Promise<SettingsStore>`:
    ```ts
    interface SettingsStore {
      get(): Settings
      view(): SettingsView // displayPath shows the home folder as "~"
      update(patch: SettingsPatch): Promise<void>
      addRecent(path: string, title: string): Promise<void> // moves it to the top, caps at 10
      removeRecent(path: string): Promise<void>
    }
    ```
    A missing file or invalid JSON gives `DEFAULT_SETTINGS`. Writes use `writeFileAtomic` (Task 3) and are serialized, so two quick updates can't interleave.
  - IPC (**new contracts**): `'settings:get': { request: undefined; response: SettingsView }` and `'settings:update': { request: SettingsPatch; response: SettingsView }`. `PreloadApi` gains `getSettings()` and `updateSettings(patch)`.
  - The settings file is `join(app.getPath('userData'), 'settings.json')`. Before `whenReady`, when `!app.isPackaged` and the switch `--test-user-data=<dir>` is given, main calls `app.setPath('userData', dir)`.
  - `tests/e2e/launch-app.ts`: `launchApp(options?: { args?: string[]; userData?: string; root?: boolean }): Promise<{ app: ElectronApplication; userData: string }>`. It creates a fresh temp folder unless `userData` is given, and launches `out/main/index.js` (or the repository root when `root` is true) with `--test-user-data`. All existing specs switch to it.

- [ ] **Step 1: Write the failing tests.**
  - `settings-schema.test.ts`, **Review Focus 4:**
    - `parseSettings(undefined)` and `parseSettings('x')` → `DEFAULT_SETTINGS`.
    - `{ grid: 'banana', snap: false }` → `grid: 'eighth'`, `snap: false`.
    - `recent: 'nope'` → `[]`. `recent` with one valid entry and one `{ path: 3 }` → only the valid one.
    - 12 valid entries → 10.
  - `settings.test.ts`, in a temp folder:
    - A missing file → defaults. A file with `{not json` → defaults, and the next `update` rewrites it as valid JSON.
    - `update({ grid: 'quarter' })` → reading the file back gives `grid: 'quarter'`.
    - `addRecent` twice with the same path → one entry, moved to the top with the new title and time. Eleven distinct paths → 10, the oldest gone.
    - `view()` marks a missing path `exists: false`, and `displayPath` of `<home>/Music/a.cmps` is `~/Music/a.cmps` (with `path.sep`).
- [ ] **Step 2: Run them to verify they fail.** `pnpm vitest run src/shared/settings-schema.test.ts src/main/settings.test.ts`.
- [ ] **Step 3: Implement the schema, the store, the IPC, the switch and the e2e helper.** Move every spec's `electron.launch` to `launchApp`. Delete their temp folders in `afterEach`/`finally`.
- [ ] **Step 4: Run them to verify they pass**, then `pnpm build && pnpm test:e2e`.
- [ ] **Step 5: Commit** with `feat(main): settings file with per-field fallback`.

### Task 7: Remembered preferences and the Settings dialog

**Files:**
- Create: `src/renderer/src/state/settings-store.ts`, `settings-store.test.ts`, `src/renderer/src/features/settings/SettingsDialog.tsx` (+ `.module.css`)
- Modify: `src/renderer/src/main.tsx`, `src/renderer/src/state/ui-store.ts` (`DialogId` adds `'settings'`), `src/renderer/src/app/App.tsx`, `src/renderer/src/app/app-commands.ts`, `src/renderer/src/features/start/StartScreen.tsx` (footer), `src/main/menu.ts` (+ test, only if `app.settings` isn't wired yet)

**Interfaces:**
- Produces:
  - `settings-store.ts`:
    - `useSettingsStore`: `{ handSideBars: boolean; recent: SettingsView['recent']; setHandSideBars(on: boolean): void; applyView(view: SettingsView): void }`.
    - `applySettingsView(view: SettingsView): void` sets the view store's `grid` and `snap` (without resetting the new-note length), the audio store's `previewNotes`, and the settings store.
    - `startSettingsSync(api: Pick<PreloadApi, 'updateSettings'>): () => void` sends a `SettingsPatch` with only what changed whenever `grid`, `snap`, `previewNotes` or `handSideBars` change, and applies the returned view's `recent`.
  - `main.tsx`: `applySettingsView(await window.api.getSettings())` before the first render, then `startSettingsSync(window.api)`.
  - `SettingsDialog.tsx` (UI_SPEC §12), with the title "Settings":
    - **Editing:** "Preview note audio" toggle, bound to `previewNotes`.
    - **Accessibility:** "Hand side bars" toggle, bound to `handSideBars`.
    - Close with a ✕ or Esc. No Sound section until slice 7.
  - `app.settings` (always enabled) opens the dialog. The start-screen footer reads "Settings · v{version}", and Settings is a link-styled button. Credits joins in slice 7.

- [ ] **Step 1: Write the failing tests** in `settings-store.test.ts`, with a fake `updateSettings`:
  - `applySettingsView({ …, grid: 'quarter', snap: false, auditionNotes: false })` → the view store has `grid 'quarter'`, `snap false`, and the audio store has `previewNotes false`.
  - After `startSettingsSync`, `setGrid('16th')` sends exactly `{ grid: '16th' }`. `toggleSnap()` sends `{ snap: … }`. `setHandSideBars(true)` sends `{ handSideBars: true }`.
  - Changing the new-note length sends nothing.
  - e2e (in `files.spec.ts` or a new `settings.spec.ts`): set the grid to Quarter, quit, relaunch with the same `userData` → the Grid selector reads "Quarter". Turn Preview Note Audio off in Settings, relaunch → still off.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(settings): remember grid, snap and preview audio; Settings dialog`.

### Task 8: Recent files

**Files:**
- Create: `src/renderer/src/features/start/RecentList.tsx` (+ `.module.css`), `src/renderer/src/features/start/relative-date.ts`, `relative-date.test.ts`
- Modify: `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/main/index.ts`, `src/main/menu.ts` (+ test), `src/preload/*`, `src/renderer/src/features/start/StartScreen.tsx`, `src/renderer/src/main.tsx`

**Interfaces:**
- Produces:
  - In main: when `document:set-state` carries a path that differs from the last one, or a saved title change, `addRecent(path, title)`. The recent paths are added to the path registry at startup and on every change, so `file:read` accepts them.
  - IPC (**new contracts**):
    - `'settings:remove-recent': { request: { path: string }; response: SettingsView }`
    - the event `'file:open-path': string` (main → renderer)
    - the event `'settings:changed': SettingsView` (main → renderer), sent after every recent-list change main makes itself (a save, an open), so the start screen is current
    - `PreloadApi` gains `removeRecent(path)`, `onOpenPath(cb): () => void` and `onSettingsChanged(cb): () => void`
  - `menu.ts`: `MenuInput` gains `recent: readonly { path: string; title: string }[]`. File › Open Recent lists them by title, and is disabled when empty. A click sends `file:open-path` with that path.
  - `main.tsx`: `onOpenPath((path) => void fileActions.openPath(path))` and `onSettingsChanged(applySettingsView)`. Note that `applySettingsView` mustn't echo the values back as a patch: the sync compares against what was last applied.
  - `relative-date.ts`: `relativeDate(now: Date, then: Date): string` → "today", "yesterday", "{n} days ago" (2–6), "last week" (7–13), "{n} weeks ago" (14–29), else the date as "Mar 4" this year or "Mar 4, 2025" in another year. **(call: plain English, as the rest of the app; new strings.)**
  - `RecentList.tsx` (UI_SPEC §5), under the heading "Recent", hidden when empty. One row per entry:
    - a placeholder icon, the title, `displayPath` and `relativeDate`
    - a disabled "Showcase ▶" button
    - clicking the row opens the file with `fileActions.openPath(path)`
    - missing files are dimmed and show "Remove" instead of Showcase, which calls `removeRecent`
    - each row is a button reachable by keyboard

- [ ] **Step 1: Write the failing tests.**
  - `relative-date.test.ts`: same day → "today". 1 day → "yesterday". 3 → "3 days ago". 8 → "last week". 20 → "2 weeks ago". 40 days in the same year → "Mar 4" style. The year before → with the year.
  - `menu.test.ts`: with two recent entries, Open Recent has two items labeled by title, and clicking one calls `dispatch`'s path callback with that path. With none, Open Recent is disabled.
  - e2e:
    - Save an arrangement "Recent one" → close → the start screen lists "Recent one". Click it → the editor opens it.
    - **Review Focus 3:** opening `wrong-format.json` through the Open dialog adds nothing to the list.
    - Delete the saved file, relaunch → the row is dimmed with "Remove". Click Remove → the row is gone, and after another relaunch it's still gone.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(start): recent files on the start screen and in File › Open Recent`.

### Task 9: Opening files by double-click

**Files:**
- Create: `src/main/launch-paths.ts`, `src/main/launch-paths.test.ts`
- Modify: `src/main/index.ts`, `src/shared/ipc.ts`, `src/preload/*`, `src/renderer/src/main.tsx`, `tests/e2e/files.spec.ts`, `docs/manual-testing.md`

**Interfaces:**
- Produces:
  - `launch-paths.ts`: `projectPathsFromArgv(argv: readonly string[], isPackaged: boolean): string[]`. Packaged, it skips `argv[0]`. In development, it skips `argv[0]` and the app path argument. Then it drops anything starting with `-` and returns the rest, `path.resolve`d. It doesn't filter by extension (files are identified by content).
  - IPC (**new contract**): `'file:take-launch-paths': { request: undefined; response: string[] }`. It returns and clears the queued paths, all of which are already in the registry. `PreloadApi` gains `takeLaunchPaths()`.
  - `index.ts`:
    - `app.requestSingleInstanceLock()`. If it's not granted, `app.quit()`.
    - At startup, `projectPathsFromArgv(process.argv, app.isPackaged)` queues the paths (allowed in the registry).
    - `second-instance`: focus or restore the window, then send `file:open-path` for each path in the new argv.
    - `open-file` (macOS), registered before `whenReady`: `preventDefault()`, then queue the path if the renderer hasn't taken the queue yet, else send `file:open-path`. With no window open (macOS after closing it), create one; the path waits in the queue.
  - `main.tsx`: after the first render, `for (const path of await window.api.takeLaunchPaths()) await fileActions.openPath(path)`. Only the last one stays open; earlier ones are replaced, each asking first if unsaved (call: rare in practice).

- [ ] **Step 1: Write the failing tests.**
  - `launch-paths.test.ts`: packaged `['C:\\App\\app.exe', 'C:\\a.cmps']` → `[resolve('C:\\a.cmps')]`. Development `['electron', '.', '--test-user-data=x', 'b.cmps']` → `[resolve('b.cmps')]`. Packaged with `--inspect` → ignored. A `.json` path is kept.
  - e2e:
    - Launch with a saved project's path as an extra argument → the editor opens it.
    - macOS (`test.skip` elsewhere): `app.evaluate(({ app }, p) => app.emit('open-file', { preventDefault() {} }, p), path)` → the editor opens it.
    - **Review Focus 5:** with unsaved work, `app.evaluate` emits `second-instance` with `[exe, path]` and the message box returns Cancel → the current arrangement stays. With Don't Save → the file opens.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Update `docs/manual-testing.md`.** Add a "Slice 5" section under macOS and Linux (and a short Windows note if the file has one):
  - Double-clicking a `.cmps` file in Finder / Explorer / the file manager opens it, with the app closed and with it running.
  - The `.cmps` file icon and "Open with" entry after installing (`pnpm package`), on Windows (NSIS), macOS (DMG) and Linux (.deb and .rpm; AppImage doesn't register file types).
  - On macOS, Cmd+S/Cmd+O, the close prompt on Cmd+Q and when closing the window, the edited dot and file icon in the title bar, and that the app keeps running after its window closes.
- [ ] **Step 5: Run the full check.** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
- [ ] **Step 6: Commit** with `feat(main): open project files passed at launch, from a second instance and on macOS open-file`.
- [ ] **Step 7: Chunk report. STOP.** Ask before pushing. Then report:
  - what to try: change the grid and Preview Note Audio, restart; save a few files and use the recent list and File › Open Recent; delete one and Remove it; `pnpm package` and double-click a `.cmps` file
  - CI status
  - new strings: "Settings", "Editing", "Preview note audio", "Accessibility", "Hand side bars", "Recent", "Remove", "Showcase ▶" (disabled), the relative dates, "Open Recent" item labels
  - flagged for manual testing: everything added to `docs/manual-testing.md` in Task 9
  - calls made: 10 recent files, titles in Open Recent, the Settings dialog without Sound, the disabled Showcase ▶, relative-date wording, several launch paths

  Wait for approval before Chunk 3.

---

## Chunk 3: Hands

### Task 10: The active hand and Set Hand

**Files:**
- Modify: `src/renderer/src/model/commands/hands.ts` (+ test), `src/renderer/src/state/view-store.ts` (+ test), `src/renderer/src/state/editing.ts` (remove `ACTIVE_HAND`), `src/renderer/src/features/editor/gestures.ts` (+ test), `src/renderer/src/features/editor/EditorCanvas.tsx`, `src/renderer/src/features/editor/edit-commands.ts`, `src/renderer/src/features/editor/BottomBar.tsx`
- Create: `src/renderer/src/features/editor/HandControl.tsx` (+ `.module.css`)

**Interfaces:**
- Produces:
  - `hands.ts`: `flipHands: Command<{ noteIds: readonly string[] }>`. Left ↔ right. Unassigned stays unassigned. An unknown ID is `invalid`. **New model command, approved with this plan.**
  - `view-store.ts`: `activeHand: 'left' | 'right'` (default `'right'`) and `setActiveHand(hand)`. `resetForProject` keeps it.
  - `gestures.ts`: the `place` intent gains `otherHand: boolean`, true when Alt was held for the double-click. `EditorCanvas` places with `otherHand ? opposite(activeHand) : activeHand`.
  - Commands, enabled with an arrangement open:
    - `hand.active.left` / `.right` / `.flip`, with `isChecked` for left and right
    - `hand.set.left` / `.right` / `.unassigned` → `performEdit(assignHand, …)`, and `hand.set.flip` → `performEdit(flipHands, …)`, enabled with a selection
  - `HandControl.tsx`: a bottom-bar `Segmented` L | R after the new-note length, `ariaLabel="Active hand"`, with the tooltips "Left hand (E)" and "Right hand (R)" from `useTooltip`. Each segment's text is colored with its hand color (`var(--hand-left)` / `var(--hand-right)` from the theme properties).

- [ ] **Step 1: Write the failing tests.**
  - `hands.test.ts`: `flipHands` on left, right and unassigned notes → right, left, unassigned, in one step. An unknown ID → `invalid`.
  - `view-store.test.ts`: the default is `'right'`. `setActiveHand('left')`, then `resetForProject(p)` → still `'left'`.
  - `gestures.test.ts`, in both orientations: a double-click with `alt: true` → `place` with `otherHand: true`. Without → `false`.
  - e2e (`editing.spec.ts`): press `e`, double-click → the new note's hand is left (add `data-selection-hand` to the canvas host: the shared hand of the selection, `mixed` or `none`). Alt+double-click elsewhere → right. Select both, press `Shift+R` → both right. `Shift+T` → both left. `Shift+Y` → unassigned. Undo → left.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(editor): active hand with E/R/T and Alt+double-click, Set Hand commands`.

### Task 11: Hand buttons and Split by pitch

**Files:**
- Create: `src/renderer/src/features/editor/SplitPopover.tsx` (+ `.module.css`), `src/renderer/src/features/editor/split.ts`, `split.test.ts`
- Modify: `src/renderer/src/features/editor/SelectionStrip.tsx` (+ `.module.css`), `src/renderer/src/state/ui-store.ts`, `src/renderer/src/render/overlay.ts`, `src/renderer/src/render/canvas2d/draw-notes.ts` (+ test), `src/renderer/src/render/keyboard-keys.ts` (+ test), `src/renderer/src/features/editor/EditorCanvas.tsx`, `edit-commands.ts`

**Interfaces:**
- Produces:
  - Strip: L | R | – buttons after the length, each `aria-pressed` when every selected note has that hand. The tooltips are "Left hand (Shift+E)", "Right hand (Shift+R)" and "Unassigned (Shift+Y)". They run the `hand.set.*` commands. Then a "Split…" button.
  - `ui-store.ts`: `split: { pitch: number } | null`, `openSplit(pitch)`, `setSplitPitch(pitch)`, `closeSplit()`. Opening another popover, a drawer or changing the selection closes it.
  - `split.ts`:
    - `DEFAULT_SPLIT_PITCH = 60` (D16)
    - `clampSplitPitch(pitch: number, layout: Layout): number`, between `low + 1` and `high`, so both sides exist
    - `splitLabel(pitch: number): string` → "Split at C4", spelled with `spellPitch` in C major, with the octave
  - `overlay.ts` adds `split: { pitch: number } | null`. `drawNotes` draws selected notes in the hand they would get (`pitch < split → left`). It also draws a 1px `text.primary` line at the low edge of the split pitch's lane (`span(pitch).start`) across the note area.
  - `keyboard-keys.ts`: `keyAt(keys: readonly KeyRect[], x: number, y: number): number | null`. Black keys are checked first.
  - `EditorCanvas`: while `split` is open, a click on the on-screen keyboard sets the split pitch to the key under it (clamped), and starts no gesture.
  - `SplitPopover.tsx` (UI_SPEC §6.6), anchored to the strip: "Split at C4" with ▲▼ buttons ("Higher" / "Lower" labels). ↑/↓ move a semitone. Enter or "Apply" runs `performEdit(splitByPitch, { noteIds, pitch })` and closes it (one undo step). Esc or "Cancel" closes it with no change. `notes.split` opens it, enabled with a selection.

- [ ] **Step 1: Write the failing tests.**
  - `split.test.ts`: `splitLabel(60)` → "Split at C4". `splitLabel(61)` → "Split at C♯4". `clampSplitPitch(10, 88)` → 22. `clampSplitPitch(200, 88)` → 108.
  - `keyboard-keys.test.ts`: for the falling and roll keyboards of the 88-key layout, the center of each key's rect maps back to that key. A point on a black key that overlaps a white key's rect gives the black key.
  - `draw-notes.test.ts`: with `split: { pitch: 60 }`, a selected right-hand note at 55 is filled with `hand.left`, an unselected one at 55 keeps `hand.right`. The split line is stroked.
  - e2e: select notes at C3 and C5 → Split… → Enter → hands left and right (`data-selection-hand` is `mixed`). Undo → both back. Open Split…, click the keyboard's G4 key → the label reads "Split at G4".
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(editor): hand buttons in the strip and Split by pitch with a live preview`.

### Task 12: Hand side bars

**Files:**
- Modify: `src/renderer/src/render/renderer.ts` (`FrameInput.handBars: boolean`), `src/renderer/src/render/canvas2d/draw-notes.ts` (+ test), `src/renderer/src/features/editor/EditorCanvas.tsx` (reads `useSettingsStore`, subscribes the draw loop)

**Interfaces:**
- Produces: when `handBars` is true, each note gets a 3px bar inside its rect filled with `hand.{hand}.ink`: on the rect's screen-left side for left hand, its screen-right side for right hand, none for unassigned. It's skipped when the rect is narrower than 10px. The same applies to drag previews (UI_SPEC §6.5).

- [ ] **Step 1: Write the failing tests** in `draw-notes.test.ts`, in both orientations:
  - `handBars: true`, a left-hand note → a fill of width 3 at the rect's left edge in `hand.left.ink`. A right-hand note → at the right edge.
  - Unassigned → no bar. `handBars: false` → no bar.
  - A rect 8px wide → no bar.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run the full check.**
- [ ] **Step 5: Commit** with `feat(render): hand side bars as the non-color hand cue`.
- [ ] **Step 6: Chunk report. STOP.** Ask before pushing. Then report:
  - what to try: E/R/T and the L | R control, Alt+double-click, Shift+E/R/T/Y, the strip's hand buttons, Split… with ▲▼ and keyboard clicks, Hand side bars in Settings, in both views
  - CI status
  - new strings: "Active hand", "Left hand (E)", "Right hand (R)", "Left hand (Shift+E)", "Right hand (Shift+R)", "Unassigned (Shift+Y)", "Split…", "Split at {note}", "Higher", "Lower", "Apply", "Cancel"
  - flagged for manual testing: Alt+double-click on Linux desktops, Option+double-click on macOS
  - calls: the active hand lasts across arrangements, the split line style

  Wait for approval before Chunk 4.

---

## Chunk 4: Tempo, meter and key markers

**Chunk 4 globals:**
- Labels, tabs and notches are drawn behind notes, after the grid (UI_SPEC §6.4).
- The tab popup and editors are React popovers anchored to the tab's screen rect, which the canvas publishes through the UI store on open. They don't follow the canvas per frame: scrolling or zooming closes them **(call)**.
- Only one popover is open at a time (tab popup, an editor, or Split).

### Task 13: Planning and drawing markers

**Files:**
- Create: `src/renderer/src/render/markers.ts`, `markers.test.ts`, `src/renderer/src/render/canvas2d/draw-markers.ts`, `draw-markers.test.ts`
- Modify: `src/renderer/src/render/canvas2d/canvas2d-renderer.ts`, `src/renderer/src/render/overlay.ts` (`hoverTab: number | null`, the hovered tab's measure)

**Interfaces:**
- Produces, in `markers.ts`:
  ```ts
  export type LabelPart = { text: string } | { glyph: 'sharp' | 'flat' } | { noteValue: NoteValue }
  export type MarkerLabel = { tick: number; measure: number; parts: LabelPart[] }
  export type MarkerPlan = {
    /** Every visible downbeat gets a tab. */
    tabs: { tick: number; measure: number }[]
    /** Downbeats that carry a tempo, meter or key change. */
    labels: MarkerLabel[]
    /** Imported tempo changes that aren't at a measure start (D6). */
    notches: TempoChange[]
  }
  export const planMarkers: (project: Project, range: { from: number; to: number }) => MarkerPlan
  export const labelParts: (project: Project, tick: number) => LabelPart[]
  /** Screen geometry; the tab sits at the end of the line nearest the top-left corner. */
  export const tabRect: (view: ViewParams, tick: number) => Rect
  export const notchRect: (view: ViewParams, tick: number) => Rect
  export type MarkerTarget =
    | { kind: 'tab' | 'label'; measure: number; tick: number }
    | { kind: 'notch'; tick: number }
  export const markerAt: (
    view: ViewParams, project: Project, x: number, y: number, measure: (label: MarkerLabel) => number,
  ) => MarkerTarget | null
  ```
  - Label order: tempo, meter, key, comma-separated (UI_SPEC §6.4). Tempo uses `displayTempo` (D6 units), as `noteValue` then `=88`. Meter uses `formatMeter`. Key uses `formatKeyShort`, split with `splitAccidentals`.
  - `tabRect`: a 14×10px tab (long side along the line) at whichever end of the downbeat line has the smaller `x + y` on screen. It's computed from the transform's two end points, never from the orientation's name.
  - `markerAt` checks tabs, then notches, then labels. A label's box needs its drawn width, so `markerAt` takes an extra `measure: (label: MarkerLabel) => number` argument (text width in px). `EditorCanvas` passes one backed by the renderer's `labelBox`, and tests pass a constant.
- `draw-markers.ts`: `drawMarkers(ctx: DrawContext, frame: FrameInput): void`. Downbeat lines with a label use `grid.downbeatChanged` and break around the label, which is centered in the visible width, in `label.change` at `TYPE_SCALE.label`. Tabs are `accent` at 45% opacity, 100% for `overlay.hoverTab`. Notches are hollow 2px `label.change` outlines. Glyphs are drawn with `Path2D` from `GLYPH_PATHS`. It also exports `labelBox(ctx, frame, label): Rect` so hit-testing uses the drawn size.

- [ ] **Step 1: Write the failing tests.**
  - `markers.test.ts`:
    - A project with tempo 88 and 3/4 and C♯ minor at measure 3 → one label at measure 3 with text "♩=88, 3/4, C♯m" (join the parts, writing glyphs as ♯/♭ and the note value as ♩).
    - In 6/8 a stored tempo of 60 quarter notes per minute shows in dotted quarters: "♩.=40" (per `displayTempo`).
    - Measure 1 always has a label (its markers are at tick 0).
    - A tempo at a mid-measure tick → in `notches`, not in `labels`.
    - `tabRect` in falling and roll: the tab's center lies on the downbeat line, at the left end (falling) and the top end (roll), checked through screen coordinates. The test computes the expected end from `noteRect` positions, not from the orientation.
    - `markerAt` at a tab's center → `{ kind: 'tab', measure }`. Away from everything → null.
  - `draw-markers.test.ts`: the label's text is recorded with `fillText`. The tab's `globalAlpha` is 0.45, or 1 when `hoverTab` is its measure.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.** Call `drawMarkers` in the renderer after the grid and measure numbers, before notes.
- [ ] **Step 4: Run them to verify they pass**, and look at both views with `pnpm dev`. Take a screenshot for the chunk report.
- [ ] **Step 5: Commit** with `feat(render): change labels, add tabs and mid-measure tempo notches`.

### Task 14: Hovering and clicking markers, and the tab popup

**Files:**
- Create: `src/renderer/src/features/markers/TabPopup.tsx` (+ `.module.css`), `src/renderer/src/features/markers/marker-actions.ts`, `marker-actions.test.ts`, `src/renderer/src/components/Popover.tsx` (+ `.module.css`)
- Modify: `src/renderer/src/features/editor/gestures.ts` (+ test), `EditorCanvas.tsx`, `src/renderer/src/state/ui-store.ts`, `EditorScreen.tsx`, `edit-commands.ts`

**Interfaces:**
- Produces:
  - `gestures.ts`:
    - `hover(p, env)` now returns `HoverTarget = { kind: 'note'; id: string } | { kind: 'marker'; target: MarkerTarget } | null`. A note under the pointer wins over a label. A tab wins over a note.
    - New intent `{ kind: 'marker'; target: MarkerTarget }` from `down` on a tab, a notch, or a label with no note under it.
  - `ui-store.ts`:
    ```ts
    type MarkerPopover =
      | { kind: 'tab'; measure: number; tick: number; anchor: Rect }
      | { kind: 'tempo' | 'meter' | 'key'; tick: number; measure: number; existing: boolean; anchor: Rect }
    markerPopover: MarkerPopover | null
    openMarkerPopover(p: MarkerPopover): void
    closeMarkerPopover(): void
    ```
  - `Popover.tsx`: a positioned panel at an anchor rect inside the stage, staying inside it. Esc and a click outside call `onClose`. Enter is left to the content. It uses the popover shadow and radius tokens.
  - `marker-actions.ts`:
    - `changesAt(project: Project, tick: number): { tempo?: TempoChange; meter?: MeterChange; key?: KeyChange }`
    - `removeMarker(kind: 'tempo' | 'meter' | 'key', tick: number): CommandResult`, through `performEdit`. It's refused for tick 0.
    - `addChangeTarget(project: Project, insertion: InsertionPoint | null, view: ViewParams): { measure: number; tick: number }`: the insertion point's measure, else the first measure whose downbeat is visible
  - `TabPopup.tsx` (UI_SPEC §7.1), titled "Measure N":
    - Changes on this line come first, highlighted, each with its label text, ✎ ("Edit tempo change", …) and ✕ ("Remove tempo change", …). There's no ✕ on measure 1.
    - Then "+ Tempo change", "+ Meter change", "+ Key change" for the types not on this line.
    - ✎ and + open that editor (Tasks 15–16) at the same anchor. ✕ removes in one undo step, with no confirmation.
  - `EditorCanvas`: hovering a tab opens the tab popup. It closes when the pointer leaves both the tab and the popup (after 250 ms), on Esc or on a click outside. A `marker` intent on a label opens the popup. On a notch, it opens the tempo editor directly. Scroll or zoom closes any marker popover.
  - `edit.addChange` (enabled with an arrangement) opens the tab popup at `addChangeTarget`, scrolling that measure into view first if needed.

- [ ] **Step 1: Write the failing tests.**
  - `gestures.test.ts`, both orientations: `down` on a tab → `marker` with `kind: 'tab'`. On a label with a note across it → `select` (the note wins). `hover` over a tab → `{ kind: 'marker' }`.
  - `marker-actions.test.ts`: `removeMarker('meter', 0)` → refused, nothing changes. Removing a meter change at measure 3 → gone, and one undo brings it back. `addChangeTarget` with an insertion at tick 2000 in 4/4 → measure 2. Without an insertion, scrolled to tick 3840 → measure 3.
  - e2e: hover measure 2's tab → the popup "Measure 2" shows "+ Tempo change", "+ Meter change" and "+ Key change". Press Esc → it's gone.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(markers): hover tabs, click labels, tab popup with remove`.

### Task 15: The tempo editor

**Files:**
- Create: `src/renderer/src/features/markers/TempoEditor.tsx` (+ `.module.css`), `src/renderer/src/features/markers/tempo-draft.ts`, `tempo-draft.test.ts`, `src/renderer/src/features/markers/tap-tempo.ts`, `tap-tempo.test.ts`, `src/renderer/src/features/markers/position-text.ts`, `position-text.test.ts`

**Interfaces:**
- Produces:
  - `tempo-draft.ts`: `parseTempoDraft(text: string, meter: Meter): { ok: true; bpm: number } | { ok: false; reason: string }`. The text is in the displayed unit (D6). It converts with `toStoredBpm` and rounds to two decimals. Out of range → `"Between {low} and {high}"` in the displayed unit, from `tempoLimitsInUnit` (**new string**). Not a number → `"Enter a number"` (**new string**). `stepTempo(text: string, delta: number, meter: Meter): string` steps by `delta` in the displayed unit (±1, Shift ±10), clamped.
  - `tap-tempo.ts`: `createTapTempo(now: () => number): { tap(): number | null }`. It averages the intervals of the last 4 taps and returns the tempo in the displayed unit's beats per minute (the caller passes beats of the displayed unit). It resets after 2000 ms without a tap. One tap → null.
  - `position-text.ts`: `positionText(meters: readonly MeterChange[], tick: number): string` → "measure 9" at a downbeat, "measure 5, beat 2½" mid-measure, with fractions ½ ⅓ ⅔ ¼ ¾ when exact, otherwise one decimal ("beat 2.4").
  - `TempoEditor.tsx` (UI_SPEC §7.2), titled "Tempo · {positionText}":
    - the note symbol for the unit, "=", a number field selected on open, ▲▼ ("Faster" / "Slower")
    - Tap
    - "Remove" when the change exists and isn't at tick 0, Cancel, and Apply
    - Apply runs `addTempoChange` or `changeTempoChange`, and is disabled with the reason in its place when the draft is invalid. Enter applies; Esc cancels.
    - The unit is the meter in force at the tick.

- [ ] **Step 1: Write the failing tests.**
  - `tempo-draft.test.ts`: "88" in 4/4 → 88. "60" in 6/8 → 90 (a dotted quarter is 1.5 quarters). "5" in 4/4 → "Between 10 and 400". In 6/8 the limits read "Between 6.67 and 266.67". "abc" → "Enter a number". `stepTempo('88', 10, 4/4)` → "98". `stepTempo('399', 10, 4/4)` → "400".
  - `tap-tempo.test.ts`: taps at 0, 500, 1000, 1500 → 120. A 2500 ms gap resets: the next single tap → null.
  - `position-text.test.ts`: tick 3840 in 4/4 → "measure 3". Tick 1920 + 720 in 4/4 → "measure 2, beat 2½". In 6/8 the beat is the dotted quarter.
  - e2e: tab popup at measure 3 → "+ Tempo change" → type 90 → Enter → the label at measure 3 reads "♩=90" (read through `data-marker-labels` on the canvas host: the visible labels joined with " | "). Undo → gone.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(markers): tempo editor with tap tempo and D6 units`.

### Task 16: The meter and key editors, and collision refusals

**Files:**
- Create: `src/renderer/src/features/markers/KeyEditor.tsx` (+ `.module.css`), `src/renderer/src/features/markers/key-buttons.ts`, `key-buttons.test.ts`, `src/renderer/src/features/markers/marker-refusal.ts`, `marker-refusal.test.ts`, `src/renderer/src/features/markers/MeterChangeDialog.tsx`
- Modify: `src/renderer/src/features/meter-editor/MeterEditor.tsx` (an optional `refusal?: string` prop that disables Apply with that text), `src/renderer/src/features/markers/TabPopup.tsx`, `EditorScreen.tsx`

**Interfaces:**
- Produces:
  - `marker-refusal.ts`: `markerRefusalMessage(project: Project, result: CommandResult): string | null`. A `marker-collision` gives "Would move the {meter|key} change at measure {a} onto another" for the first collision (**new string**), where `a` is the measure of its `fromTick` in the current project (`positionAt`). It names only the current measure, since the new numbering doesn't exist yet. Other results → null.
  - `MeterChangeDialog.tsx`: the `MeterEditor` in a `Dialog` titled "Meter · measure N". `onApply` runs `addMeterChange` or `changeMeterChange`. A live `tryEdit` of the current draft feeds `refusal`. `onRemove` exists only for an existing change not at tick 0.
  - `key-buttons.ts`: `keyButtons(mode: 'major' | 'minor', current: Key | null): { tonic: string; signature: number; extra: boolean }[]`: the 13 `KEY_CHOICES` for that mode, plus the current key as a 14th `extra` button when it's one of the 7-sharp or 7-flat keys (UI_SPEC §7.4).
  - `KeyEditor.tsx` (UI_SPEC §7.4), a popover titled "Key · measure N": Major | Minor, the grid of buttons ("C –", "G 1♯", …, accidentals as glyphs), Remove, Cancel, Apply. Switching mode relabels the grid (same index = relative key) and keeps the selected index. Apply runs `addKeyChange` or `changeKeyChange`, with the same live refusal as the meter dialog.

- [ ] **Step 1: Write the failing tests.**
  - `marker-refusal.test.ts`: the fixture from `markers.test.ts` ("lands a key change on another"): 4/4 at 0, 2/4 at 1920, key changes at 2880 (measure 3) and 3840 (measure 4). Changing measure 2 to 4/4 → "Would move the key change at measure 3 onto another". A non-collision result → null.
  - `key-buttons.test.ts`: major with current C → 13 buttons, none extra. Major with current C♯ (7♯) → 14, the last one extra and labeled C♯ with signature 7. Minor → first tonic is A.
  - e2e:
    - tab popup at measure 2 → "+ Meter change" → click "3/4" in Common → Apply → the label reads "3/4", and measure numbers re-bar (`data-marker-labels` contains "3/4").
    - "+ Key change" at measure 3 → Minor → "D" (1♭ in minor) → Apply → the label reads "Dm".
    - Edit › Add Tempo / Meter / Key Change… (through the menu item in main) with an insertion point in measure 4 → the popup says "Measure 4".
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run the full check.** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
- [ ] **Step 5: Commit** with `feat(markers): meter and key editors with collision refusals, Edit › Add Change`.
- [ ] **Step 6: Chunk report. STOP.** Ask before pushing. Then report:
  - what to try: hover tabs and add each change type, edit and remove them, tap tempo, a meter change that re-bars later markers, a collision, Edit › Add Change…, both views
  - the screenshot from Task 13
  - CI status
  - new strings: "Measure N", "+ Tempo change", "+ Meter change", "+ Key change", the ✎/✕ labels, "Tempo · …", "Faster", "Slower", "Tap", "Remove", "Between {low} and {high}", "Enter a number", "beat 2½" style positions, "Meter · measure N", "Key · measure N", "Major", "Minor", the collision message
  - calls: scroll or zoom closes popovers, hover-to-open timing, the tab size, live collision checks

  Wait for approval before Chunk 5.

---

## Chunk 5: Project and Look drawers, layout change, and done

### Task 17: The rail and the Project drawer

**Files:**
- Create: `src/renderer/src/features/project/ProjectDrawer.tsx` (+ `.module.css`), `src/renderer/src/features/project/layout-check.ts`, `layout-check.test.ts`, `src/renderer/src/features/project/extended-warning.ts`, `extended-warning.test.ts`
- Modify: `src/renderer/src/features/editor/Rail.tsx` (+ `.module.css`), `src/renderer/src/state/ui-store.ts` (`DrawerId` adds `'project' | 'look'`), `src/renderer/src/state/view-store.ts` (+ test), `src/renderer/src/app/app-commands.ts`, `EditorScreen.tsx`, `src/renderer/src/features/new-arrangement/NewArrangementDialog.tsx`

**Interfaces:**
- Produces:
  - `layout-check.ts`: `layoutBlockers(project: Project, layout: Layout): { noteIds: string[]; firstMeasure: number; lastMeasure: number } | null`, using `setLayout`'s refusal (`noteIds`) and `positionAt`. Also `blockerText(b, layout): string`: "12 notes are outside 61 keys (measures 4–9)." and "1 note is outside 61 keys (measure 4)." (UI_SPEC §8.1 wording, singular form new).
  - `extended-warning.ts`: `showsExtendedWarning(layout: Layout, keyRange: { low: number; high: number } | null): boolean`, true for 128 when `keyRange` is null or narrower than 0–127. The warning text is "Notes outside the soundfont's range may be silent." (**new string**, §7).
  - `view-store.ts`: when the open project's `layout` changes (a subscription to the project store), `canvasLayout` is recomputed and the pitch scroll clamped.
  - Rail (UI_SPEC §6.1): Project, Look and Shortcuts icons, in that order, each `aria-pressed` while its drawer is open, with the tooltips "Project", "Look" and "Keyboard shortcuts (Ctrl+/)". `view.project` and `view.look` toggle the drawers, enabled with an arrangement.
  - `ProjectDrawer.tsx` (UI_SPEC §8.1), titled "Project":
    - Title, Composer and Arranger fields. Each commits on blur or Enter as one `setMetadata` step. Clearing the title shows "Title required" and keeps the previous title.
    - Keyboard: 61 | 88 | 128 Extended. A blocked option is disabled, and the `blockerText` line under it has a "Select them" button that selects those notes. Choosing an option runs `performEdit(setLayout, …)`.
    - The Extended warning under the control when `showsExtendedWarning`.
  - `NewArrangementDialog`: the same Extended warning under its Keyboard control.

- [ ] **Step 1: Write the failing tests.**
  - `layout-check.test.ts`: notes at pitch 30 in measures 4 and 9 → for 61, 2 notes, measures 4–9, and `blockerText` gives "2 notes are outside 61 keys (measures 4–9).". One note → the singular form. For 88 → null.
  - `extended-warning.test.ts`: (128, null) → true. (128, 20–109) → true. (128, 0–127) → false. (88, null) → false.
  - `view-store.test.ts`: after `performEdit(setLayout, { layout: 61 })`, `canvasLayout.pitch` covers 36–96.
  - e2e: Project drawer → type a new title + Enter → the top bar shows it, and Undo restores it. Place a note at the bottom of an 88-key layout → 61 is disabled with the "outside 61 keys" line → "Select them" → `data-selection-count="1"`. Delete it → choose 61 → the keyboard shrinks (`data-layout="61"` on the canvas host).
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(project): Project drawer with metadata and layout change`.

### Task 18: The Look drawer's hand colors

**Files:**
- Create: `src/renderer/src/features/look/LookDrawer.tsx` (+ `.module.css`), `src/renderer/src/features/look/ColorPicker.tsx` (+ `.module.css`), `src/renderer/src/features/look/color-math.ts`, `color-math.test.ts`, `src/renderer/src/features/look/presets.ts`, `src/renderer/src/state/theme-sync.ts`, `theme-sync.test.ts`
- Modify: `src/renderer/src/model/commands/project.ts` (+ test), `src/renderer/src/state/theme-store.ts`, `src/renderer/src/main.tsx`, `EditorScreen.tsx`

**Interfaces:**
- Produces:
  - `color-math.ts`: `hexToHsv(hex: string): { h: number; s: number; v: number }`, `hsvToHex(hsv): string` (lowercase `#rrggbb`), `normalizeHex(text: string): string | null` (accepts `#abc`, `abc`, `#aabbcc`, any case).
  - `presets.ts`: `COLOR_PRESETS`, 18 colors that read well on the dark background **(proposed; the maintainer approves them in the chunk report)**: `#45d3c4`, `#f4a259`, `#7a849f`, `#5b8cff`, `#8f7bff`, `#d77bff`, `#ff6fb1`, `#ff8a7a`, `#ffd166`, `#c3e86b`, `#5ee08b`, `#4fc3f7`, `#a0c4ff`, `#ffadad`, `#e9c46a`, `#b8f2e6`, `#cdb4db`, `#f1f5ff`. None is the `danger` red, which marks conflicts.
  - `theme-store.ts`: `preview: { hand: HandColorKey; color: string } | null` and `setPreview(p)`.
  - `theme-sync.ts`: `startThemeSync(): () => void`. Whenever track 0's `handColors` or the preview change, it runs `buildTheme({ ...handColors, ...previewOverride })`, then `setTheme` and `applyTheme(document.documentElement.style, theme)`. With no project, it uses the defaults. It's started in `main.tsx`. The canvas already redraws on theme changes; check that `EditorCanvas` subscribes to the theme store and add the subscription if not.
  - `ColorPicker.tsx` (UI_SPEC §8.2), a popover anchored to the swatch:
    - a saturation/brightness square and a hue strip, each draggable and focusable, with arrow keys nudging (1% steps, Shift 10%)
    - the 18 presets
    - a hex field and a "Default" button
    - during a drag, `setPreview`. On release, a preset click, Enter in the hex field, or Default: `performEdit(setHandColor, …)` (Default passes `color: null`) and clear the preview
  - `LookDrawer.tsx`, titled "Look", with one section in this slice:
    - "Hand colors": Left, Right and Unassigned swatches (buttons labeled "Left hand color", …) and "Reset to defaults", which runs `performEdit(resetHandColors, { trackId })`: one undo step.
  - `model/commands/project.ts`: `resetHandColors: Command<{ trackId: string }>` removes the track's `handColors`. With none set, it makes no patches (so no undo step). An unknown track is `invalid`. **New model command, approved with this plan.**

- [ ] **Step 1: Write the failing tests.**
  - `project.test.ts`: `resetHandColors` on a track with left and right overrides → `handColors` is gone, in one step, and undo restores both. On a track with none → no patches.
  - `color-math.test.ts`: `hsvToHex(hexToHsv('#45d3c4'))` → `#45d3c4`. Pure red → `{ h: 0, s: 1, v: 1 }`. `normalizeHex('ABC')` → `#aabbcc`. `normalizeHex('#12345')` → null.
  - `theme-sync.test.ts`: opening a project whose track has `handColors.left = '#ff0000'` makes the theme's `hand.left` `#ff0000` and `hand.left.black` the derived shade. A preview of right `#00ff00` changes `hand.right` without touching the project or the history. Clearing the preview restores the project's color.
  - e2e: Look → Left hand color → click a preset → the swatch shows it, and the unsaved dot appears. Undo → the old color. Reset to defaults after two changes → one Undo brings both back.
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** with `feat(look): Look drawer with per-project hand colors and the color picker`.

### Task 19: The slice's done test and wrap-up

**Files:**
- Modify: `tests/e2e/files.spec.ts`, `README.md`, `docs/manual-testing.md`

- [ ] **Step 1: Write the done test** in `files.spec.ts` (`ARCHITECTURE_SPEC.md` §9, slice 5 "Done"):
  1. New arrangement "Survivor". Place a left-hand note and a right-hand note. Add a tempo change (♩=90) at measure 2, a meter change (3/4) at measure 3 and a key change (D major) at measure 4. Save to a temp path.
  2. Quit the app (`app.close()`).
  3. Relaunch with the same `userData` and the saved file's path as an argument (the double-click path).
  4. The editor shows "Survivor" with no unsaved dot, 2 notes with hands left and right, and `data-marker-labels` contains "♩=90", "3/4" and "D".
- [ ] **Step 2: Run it.** `pnpm build && pnpm test:e2e tests/e2e/files.spec.ts`. Expected: PASS (every part already exists).
- [ ] **Step 3: Update the README.** The status line becomes: "**Status:** early development. You can write an arrangement in either view with hands, tempo, meter and key changes, hear notes as you place them, and save and reopen it. Showcase, MIDI import and export aren't there yet." Change nothing else unless it's now wrong.
- [ ] **Step 4: Check `docs/manual-testing.md`** has every slice 5 item: the Task 9 list, Alt/Option+double-click from chunk 3, and the color picker's drag on a trackpad.
- [ ] **Step 5: Run the full check.** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
- [ ] **Step 6: Commit** with `test(e2e): an arrangement with hands and changes survives quitting`, and the README and manual-testing changes with `docs: slice 5 status and manual tests`.
- [ ] **Step 7: Chunk report and slice summary. STOP.**
  - **Ask before pushing.** After the push, add a "Chunk 5" section to the slice's pull request.
  - **The report covers:**
    - what to try: the Project drawer (title, layout, Select them, Extended warning), the Look drawer and color picker, then the full done path
    - CI status on all three OSes
    - **every new or changed in-app string in the slice**, marked as from `UI_SPEC.md` or new: the chunk 1–4 lists plus "Project", "Look", "Title", "Composer", "Arranger", "Title required", "Keyboard", "61", "88", "128 Extended", the blocker lines, "Select them", the Extended warning, "Hand colors", "Left hand color" / "Right hand color" / "Unassigned color", "Reset to defaults", "Default", the hex field label, and the README status line
    - the 18 color presets, for approval
    - everything flagged for manual macOS and Linux testing (`docs/manual-testing.md`)
  - **Ask to mark the pull request ready for review.** The slice is then complete. CI must pass on Windows, macOS and Linux. The maintainer reviews and merges.

**Slice 5 done:** an arrangement with hands, a tempo change, a meter change and a key change survives quitting, including reopening by double-click.
