# Slice 6: Showcase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **This slice is built in four chunks. Stop at every "Chunk report" step and wait for the maintainer's approval before starting the next chunk.**

**Goal:** Open an arrangement in Showcase and screen-record a clean video from start to finish (`ARCHITECTURE_SPEC.md` §9, slice 6).

**Architecture:**
- **Scheduling.** A pure `transport` sends notes to the synth about 100 ms ahead, timed by the audio clock. The synth can't cancel queued notes, so pause and seek only ever have that short queue to deal with.
- **One playback controller.** `state/playback.ts` owns play, pause, seek and the position for both the Editor and Showcase. The position is read each frame and is never Zustand state.
- **Position is a tick, in every phase.** The title card and lead-in are negative ticks at the opening tempo, so every Showcase frame depends only on the position and the project (D20).
- **One canvas module** handles size, display scaling and the draw loop. The Editor and Showcase each give it a frame to draw.
- **Main owns the window:** full screen, the menu bar, keeping the display awake, and thumbnail files.

**Tech Stack:** Web Audio and spessasynth_lib 4.4.12 (`noteOn`/`noteOff` with `{ time }`), Canvas 2D, React 19, Zustand, Zod 4, Electron 44 (`BrowserWindow.setFullScreen`, `powerSaveBlocker`), Vitest, Playwright.

**Spec:** `ARCHITECTURE_SPEC.md` (§9 slice 6, D12, D14, D19, D20, D23, D24, D27, §7), `UI_SPEC.md` (§3.2, §3.4, §4, §5, §6.1, §6.5, §7.5, §8.2, §9, §10.1, §12) and `CLAUDE.md`. Slices 1–5 are merged.

**Branch:** `slice-6/showcase`, cut from `main`. After chunk 1, ask to open the slice's pull request as a draft. Each later chunk's push then runs CI on all three OSes. Ask before every push.

**Maintainer approval needed.** Approving this plan approves:
- **IPC channels:** `window:set-full-screen`, `window:full-screen-changed`, `window:set-showcase` (Task 7), `thumbnail:save` and `thumbnail:read` (Task 14).
- **Settings field:** `showcaseAutoplay`, off by default (Task 7). The project schema doesn't change.
- **Keeping the display awake** while Showcase is playing (Task 7), so a long recording isn't cut off by the screen saver.
- **The spec edits** in Task 1.

## Design

**Decided by the maintainer (2026-12-24)**
- Showcase waits for play when it opens. The app setting **"Auto-play when Showcase opens"**, off by default, makes it start at once.
- From the Editor, Showcase can start from the beginning or from the current location (the playhead). View › Showcase becomes a submenu with both.
- Notes are queued about 100 ms ahead by our own scheduler, not played by the synth library's MIDI player.
- The chunk order below, with Go to Measure in chunk 1.

**Chunks**
1. Playback in the Editor (Tasks 1–6)
2. Showcase, start to finish (Tasks 7–10)
3. The look (Tasks 11–13)
4. Start screen and finish (Tasks 14–16)

**Calls for this slice** (the maintainer can overturn them at any chunk report)

*Playback*
- Play from the middle of a held note restarts that note, so a lit key always sounds.
- Editing while playing is allowed. A deleted note that is already sounding rings to its old end. A tempo edit carries on from the same tick.
- The Editor stops at the end of the last note. Play at or past that point starts from the beginning. With no notes, Play is disabled.
- Note previews are silent during playback.
- If the soundfont is missing or audio fails, playback still runs, silently.
- Scrolling by hand during playback stops the view following until the next play.
- The selection strip and hover popups hide during playback.
- Pasting at the playhead snaps to the grid when snap is on.
- Space presses a button that was focused with the keyboard. Otherwise it plays or pauses.
- The position readout's third number is the sixteenth within the beat.

*Showcase*
- **Start from Beginning** is F5, the top bar's Showcase ▶ and the Look drawer's Preview. **Start from Current Location** is Shift+F5, and is only in the menu.
- Starting from the current location skips the title card and lead-in: the first frame is the music at the playhead. Restart, Home and the scrubber still reach the real beginning.
- Leaving Showcase puts the Editor's playhead back where it was.
- The controls show when it opens and fade after 2 s without movement, playing or not. Keyboard focus on a control keeps them up.
- Dragging the scrubber pauses the sound while the picture follows, then carries on if it was playing.
- Leaving Showcase also leaves full screen if Showcase was what entered it.
- A file whose overlaps were repaired on loading opens in the Editor instead, so its notice is seen.
- Pitch guide lines fade in as the title card fades out.

*Thumbnails*
- They're made when a file is opened as well as when it's saved, so files from elsewhere get one too.

**Found while planning**
- `UI_SPEC.md` §3.4 gives notes a sheen, but the app never drew one. Task 9 adds it to both the Editor and Showcase.
- The Showcase mockup keeps the controls hidden after the ending. `UI_SPEC.md` §9 shows them, and the text wins.

## Global Constraints

- **No new dependencies.** No network access.
- **No schema change.** Showcase settings change only through the existing `setShowcase` command and `performEdit`. Showcase itself never issues an edit command (D14).
- **React never re-renders per frame.** Time shown in React updates at most 10 times a second, and only when its text changes.
- Playback position is never put in a Zustand store.
- Only `audio/` imports `spessasynth_lib`, and no spessasynth types leave it.
- **Showcase drawing depends only on the position and the project**, never on earlier frames (D20).
- Showcase never draws change labels, add tabs, measure numbers or a playhead.
- Only `render/transform.ts`, `render/viewport.ts` and `features/editor/nudge.ts` may choose behavior by orientation. Drawing code may use orientation for screen coordinates, as today.
- Frame rate (§7): 60 fps at 1080p on the maintainer's Ryzen 7 7730U laptop is a must; 60 fps at 4K-equivalent there is a should. **If Canvas 2D misses a must, stop and ask.**
- Main validates every renderer payload with Zod and checks every path against its registry.
- The app name comes only from `APP_NAME`. Music symbols are drawn as vectors.
- Every new or changed string goes in the chunk report for approval.
- Before each commit: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass.

## Review Focus

1. **Pause, then play or seek at once.** Notes still queued in the synth must not sound late or cut off restarted notes. Pinned in Task 3.
2. **Leaving while the soundfont is still loading.** Space followed by ‹ Start must not start sound on the start screen later. Pinned in Task 4.
3. **The audio clock stops** (a Bluetooth headset disconnects, or there's no output device). The picture must keep moving instead of freezing mid-recording. Pinned in Task 2.
4. **The window is minimized or covered while playing.** Timers slow to about one a second, and the music must not stutter. Pinned in Task 3.
5. **Long or missing title-card text.** A 200-character title must fit on screen, and blank composer or arranger fields must leave no gap. Pinned in Task 12.

## File Structure

| File (under `src/renderer/src/` unless noted) | Responsibility |
|---|---|
| `render/canvas-surface.ts` | Canvas size, display scaling, draw loop. Shared by both screens |
| `audio/play-clock.ts` | A smooth clock built from the audio and frame clocks |
| `audio/transport.ts` | The scheduler: play, pause, seek, mute, hold. No Web Audio in it |
| `audio/silent-engine.ts` | An `AudioEngine` with no sound, for when audio fails |
| `state/playback.ts` | The playback controller the UI uses |
| `state/follow.ts` | The scroll position while the Editor follows the playhead |
| `render/sounding.ts` | Which notes are visible, sounding or glowing at a tick |
| `render/showcase-timeline.ts` | Start, end, lead-in and title-card timing, in ticks |
| `render/canvas2d/draw-keyboard.ts`, `note-shape.ts` | Drawing shared by both frames, moved out of existing files |
| `render/canvas2d/draw-showcase.ts` | The Showcase frame |
| `render/canvas2d/draw-title-card.ts`, `draw-note-names.ts`, `draw-key-glow.ts` | One Showcase layer each |
| `features/showcase/` | The screen, its controls, and when they hide |
| `features/files/thumbnail.ts` | Renders a thumbnail |
| `src/main/window-mode.ts`, `src/main/thumbnails.ts` | Full screen, menu bar and display sleep; thumbnail files |

---

## Chunk 1: Playback in the Editor

### Task 1: Specs, the shared canvas module and the time direction

**Files:**
- Modify: `ARCHITECTURE_SPEC.md`, `UI_SPEC.md`, `render/draw-loop.ts` (+ test), `render/transform.ts` (+ test), `render/markers.ts`, `features/editor/pointer-session.ts`, `features/editor/EditorCanvas.tsx`
- Create: `render/canvas-surface.ts`, `render/canvas-surface.test.ts`

**Interfaces:**
- Produces, in `draw-loop.ts`: `draw: (frameTime: number) => void`, plus `setContinuous(on: boolean): void`. While on, every frame requests the next.
- Produces, in `canvas-surface.ts`:
  ```ts
  export type CanvasSurface = {
    renderer: Renderer
    invalidate(): void
    setContinuous(on: boolean): void
    dispose(): void
  }
  export const createCanvasSurface: (canvas: HTMLCanvasElement, options: {
    draw(renderer: Renderer, frameTime: number): void
    onResize(size: { width: number; height: number }): void
  }) => CanvasSurface
  ```
  It takes over the `ResizeObserver`, the pixel-ratio media query, the draw right after a resize and the redraw on `document.fonts.ready` from `EditorCanvas`.
- Produces, in `transform.ts`:
  ```ts
  /** Unit vector on screen toward later ticks: up in falling, right in the roll. */
  export const timeDirection: (view: ViewParams) => { x: number; y: number }
  /** The line at a tick across the whole note area, from its top-left end. */
  export const tickLine: (view: ViewParams, tick: number) => { from: Point; to: Point }
  ```
  `markers.ts` drops `towardEarlier` and its own line measuring, and `pointer-session.ts` drops the two made-up notes in `resizeCursor`. Both use these instead.

- [ ] **Step 1: Update the specs.**
  - `UI_SPEC.md` §9: Showcase opens on its first frame and waits, unless "Auto-play when Showcase opens" is on. Add the Showcase calls above.
  - `UI_SPEC.md` §4 and §10.1: View › Showcase ▸ Start from Beginning (F5), Start from Current Location (Shift+F5).
  - `UI_SPEC.md` §12: add "**Showcase:** Auto-play when Showcase opens (off by default)."
  - `UI_SPEC.md` §5: thumbnails are made on save **and on open**.
  - `UI_SPEC.md` §6.1, §6.5 and §7.5: add the playback calls above.
  - `ARCHITECTURE_SPEC.md` D21: the settings file also holds `showcaseAutoplay`. D23: replace "to build with the playhead in slice 6" with the built rule from Task 5. §9 slice 6: add Go to Measure.
- [ ] **Step 2: Commit** the plan and spec changes: `docs: slice 6 plan; Showcase waits for play, with an auto-play setting`.
- [ ] **Step 3: Write the failing tests.**
  - `transform.test.ts`: `timeDirection` is `{ x: 0, y: -1 }` in falling and `{ x: 1, y: 0 }` in the roll. `tickLine` in an 800×600 falling view with `scrollTick: 0` and `pxPerTick: 0.1`, at tick 480, runs from `{0, 552}` to `{800, 552}`; in the roll, from `{48, 0}` to `{48, 600}`.
  - `draw-loop.test.ts`: `setContinuous(true)` draws on every fake frame with that frame's time. After `setContinuous(false)`, one `invalidate()` draws once. `stop()` cancels a continuous loop.
  - `canvas-surface.test.ts`, with stubbed `ResizeObserver` and `matchMedia`: a resize calls `onResize`, then `draw`, before the next frame. `dispose()` disconnects the observer and stops the loop.
- [ ] **Step 4: Run them to verify they fail.** `pnpm vitest run src/renderer/src/render`.
- [ ] **Step 5: Implement it**, and move `EditorCanvas` onto `createCanvasSurface`. The existing marker and pointer-session tests must pass unchanged.
- [ ] **Step 6: Run** `pnpm test`, then `pnpm build && pnpm test:e2e tests/e2e/editor.spec.ts tests/e2e/markers.spec.ts`. Expected: PASS.
- [ ] **Step 7: Commit** with `refactor(render): one canvas module, and the transform says which way time runs`.

### Task 2: The play clock

**Files:** Create `audio/play-clock.ts`, `audio/play-clock.test.ts`

**Interfaces:**
- Produces:
  ```ts
  /** Both inputs and the result are in seconds, except frameTimeMs. */
  export type PlayClock = { at(frameTimeMs: number): number; reset(): void }
  export const createPlayClock: (audioTime: () => number) => PlayClock
  ```

The audio clock can advance in uneven steps, which would make falling notes jitter, so the picture runs on frame time and is steered by the audio clock:
- The estimate is `frameTimeMs / 1000 + offset`. Each call moves `offset` 5% of the way toward the measured difference.
- A difference over 50 ms jumps straight to the audio clock.
- If `audioTime()` hasn't changed for 500 ms, `offset` freezes, so time keeps moving. When it changes again, steering resumes from the current estimate without jumping backward.
- `at` never returns less than its previous result until `reset()`.

- [ ] **Step 1: Write the failing tests**, with frames every 16.667 ms:
  - Audio time that advances in 10 ms steps → after 60 frames, each frame's advance is within 1 ms of 16.667 ms.
  - Audio running 0.1% fast for 60 s → the final error is under 10 ms.
  - A jump of 1 s in audio time → the next result is within 1 ms of it.
  - **Review Focus 3:** audio time stops for 3 s → results keep advancing by about 3 s. When it resumes from where it stopped, no result is lower than the one before.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. `pnpm vitest run src/renderer/src/audio/play-clock.test.ts`.
- [ ] **Step 3: Commit** with `feat(audio): a smooth playback clock steered by the audio clock`.

### Task 3: The scheduler and the engine

**Files:**
- Create: `audio/transport.ts`, `audio/transport.test.ts`, `audio/silent-engine.ts`
- Modify: `audio/engine.ts`, `audio/spessasynth-engine.ts`, `audio/fake-engine.ts`

**Interfaces:**
- Consumes: `createPlayClock`; `tickToSeconds`, `secondsToTick`.
- Produces, in `engine.ts`:
  ```ts
  export type PlayableNote = Pick<Note, 'id' | 'pitch' | 'velocity' | 'startTick' | 'durationTicks' | 'hand'> & { trackId: string }
  export type PlaybackSource = {
    notes: readonly PlayableNote[]
    tempos: readonly TempoChange[]
    /** Playback stops here. */
    endTick: number
  }
  export type MuteTarget = { trackId: string; hand?: Note['hand'] }
  export interface PlaybackEngine {
    setSource(source: PlaybackSource): void
    /** May be negative: the time before the piece. */
    play(fromTick: number): void
    pause(): void
    seek(tick: number): void
    /** Fractional. Pass the animation frame's time when drawing. */
    positionTick(frameTimeMs?: number): number
    readonly playing: boolean
    /** Called once when playback reaches endTick. */
    onEnded(cb: () => void): () => void
    setMuted(target: MuteTarget, muted: boolean): void
    /** Stops advancing at this tick until cleared (D24, for Practice). */
    holdAt(tick: number | null): void
  }
  export interface AudioEngine extends PlaybackEngine { /* the existing members */ }
  ```
- Produces, in `transport.ts`:
  ```ts
  export type TransportDeps = {
    now(): number
    noteOn(pitch: number, velocity: number, time: number): void
    noteOff(pitch: number, time: number): void
    /** How far sound lags behind now(), in seconds. */
    latency(): number
    setTimer(cb: () => void, ms: number): () => void
  }
  export const createTransport: (deps: TransportDeps) => PlaybackEngine & { setHidden(hidden: boolean): void; dispose(): void }
  export const LOOKAHEAD_S = 0.1
  export const HIDDEN_LOOKAHEAD_S = 2
  export const PUMP_MS = 25
  ```
- Produces: `createSilentEngine(): AudioEngine`, a transport on `performance.now()` whose notes go nowhere.

**Rules the scheduler follows**
- Each pump sends every note-on and note-off due before `now + lookahead`, note-offs first at equal times. A note-off is sent when it comes due, not together with its note-on.
- **Stopping:** each sounding note gets a note-off now. Each note-on still queued gets a note-off at that note-on's own time, because the synth sorts its queue stably and can't cancel. The latest time sent is remembered as the horizon.
- **Starting:** the run starts at `max(now + 0.02, horizon)`, so nothing left in the queue can touch it. The position stays at the start tick until then.
- **Notes crossing the start tick** begin at the start.
- **`setSource` while playing:** a new tempo list restarts from the current position. Otherwise what was sent stays sent, sounding notes keep their old ends, and the next pump reads the new notes.
- **Position** is the play clock minus `latency()`, so the picture matches what's heard.
- **Hidden window:** `setHidden(true)` uses the longer look-ahead and pumps at once.

The spessasynth engine passes `context.currentTime`, `context.outputLatency || 0` and `noteOn(1, pitch, velocity, { time })`. Playback uses channel 1, so previews on channel 0 can't cut its notes. It calls `setHidden` on `visibilitychange`.

- [ ] **Step 1: Write the failing tests** in `transport.test.ts`, with a manual clock and a recorder that keeps the synth's queue rule (stable sort by time). At 120 BPM a quarter note lasts 0.5 s:
  - Quarters at ticks 0 and 480, played from 0 → on/off pairs 0.5 s apart, and nothing is sent more than 0.1 s ahead.
  - Two notes of the same pitch back to back → the off comes before the second on.
  - Tempo 120, then 60 at tick 480: a quarter at 480 lasts 1 s.
  - `play(-960)` at 120 BPM → the note at tick 0 sounds 1 s after the start, and `positionTick()` begins at −960.
  - Play from tick 240 inside a quarter at 0 → it sounds at once and stops at tick 480's time.
  - **Review Focus 1:** pause with one note sounding and one queued, then play again 5 ms later → each earlier note is off, no queued event falls after the new run starts, and every note in the new run gets its full length.
  - **Review Focus 4:** `setHidden(true)` with pumps 1 s apart → no event is sent after its own time.
  - `setSource` without a sounding note → its off is still sent at the old end. `setSource` with a new tempo → the position doesn't change.
  - Reaching `endTick` → `playing` is false, `positionTick()` is `endTick`, and `onEnded` fires once.
  - `setMuted({ trackId, hand: 'left' }, true)` → left-hand notes send nothing. `holdAt(480)` → the position stays at 480 until `holdAt(null)`.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. `pnpm vitest run src/renderer/src/audio`.
- [ ] **Step 3: Extend `fake-engine.ts`** with a silent transport on a settable clock, for the next task's tests.
- [ ] **Step 4: Commit** with `feat(audio): playback scheduling with play, pause, seek, mute and hold`.

### Task 4: The playback controller, transport buttons and readout

**Files:**
- Create: `state/playback.ts`, `state/playback.test.ts`, `features/editor/Transport.tsx` (+ `.module.css`), `features/editor/position-readout.ts` (+ test)
- Modify: `state/audio.ts` (+ test), `app/app-commands.ts`, `app/commands.ts` (+ test), `app/keyboard.ts`, `features/editor/BottomBar.tsx`, `state/document-store.ts`, `features/files/file-actions.ts`

**Interfaces:**
- Consumes: `AudioEngine`, `createSilentEngine`.
- Produces, in `audio.ts`: `playbackEngine(): Promise<AudioEngine>`. It awaits `startAudio()`, then gives the loaded engine, or the silent one when the status is `missing` or `failed`. `contained` wraps the new methods too. `audition` does nothing while the engine is playing.
- Produces, in `state/playback.ts`:
  ```ts
  export type PlaybackRange = { startTick: number; endTick: number }
  export const usePlaybackStore // { status: 'stopped' | 'starting' | 'playing' }
  export const playback: {
    play(): Promise<void>
    pause(): void
    toggle(): void
    seek(tick: number): void
    toStart(): void
    positionTick(frameTimeMs?: number): number
    /** Seeks, starts and stops; not every frame. */
    subscribe(cb: () => void): () => void
    /** Showcase sets its own range; null goes back to the Editor's: 0 to the last note's end. */
    setRange(getRange: ((project: Project) => PlaybackRange) | null): void
    /** Stops and goes back to tick 0, for another arrangement or none. */
    reset(): void
  }
  ```
  - `lastNoteEnd(project): number` moves from `render/viewport.ts` to `model/last-note-end.ts`, for both to use.
  - `positionTick` works before any engine has loaded.
  - `play()` sets `starting` and remembers a run number. If the number changed while it waited, it does nothing.
  - Playing and seeking clear the insertion point (D23).
  - It subscribes to the project store and calls `setSource` on each change. `startArrangement` and `close` call `reset()`.
- Produces, in `position-readout.ts`: `positionParts(meters, tick): string` → `"12 · 3 · 1"` (measure, beat, sixteenth within the beat).
- `CommandContext` gains `showcase: boolean`, false until Task 8.

- [ ] **Step 1: Write the failing tests.**
  - `playback.test.ts`, with the fake engine: seek to 960 while stopped → `positionTick()` is 960. Play at the last note's end → starts from 0. Play clears the insertion point. An edit while playing reaches `setSource`. Opening another project stops and resets to 0.
  - **Review Focus 2**, same file: `play()` while the soundfont loads, then `reset()`, then loading finishes → the engine never plays and the status is `stopped`. A second `toggle()` while starting cancels.
  - `audio.test.ts`: with status `missing`, `playbackEngine()` gives an engine whose position advances. `audition` during playback sends nothing.
  - `position-readout.test.ts`: 4/4, tick 0 → `1 · 1 · 1`. Tick 1920 + 480 + 240 → `2 · 2 · 3`. In 6/8, tick 720 → `1 · 2 · 1`.
  - `commands.test.ts`: `playback.toggle` is disabled with no notes.
- [ ] **Step 2: Run them to verify they fail**, then implement.
  - `Transport.tsx`: ⏮ ("Back to start") and ▶ / ❚❚ ("Play" / "Pause"), then the position and the tempo in the meter's beat unit (`displayTempo`, `LabelText`). The text updates on a 100 ms timer while playing and on `playback.subscribe` otherwise. It has `data-testid="position"`.
  - Commands `playback.toggle` and `playback.toStart`.
  - `keyboard.ts`: Space is left to the browser when the target matches `button:focus-visible, [role="switch"]:focus-visible, select:focus-visible`.
- [ ] **Step 3: Write the e2e test** `tests/e2e/playback.spec.ts`: place two notes, press Space → the button reads "Pause" and the position changes. Space again → it stops changing. Home → `1 · 1 · 1`. Click the Falling button with the mouse, then Space → plays. Tab to Undo, then Space → undoes and doesn't play.
- [ ] **Step 4: Run** `pnpm test`, then `pnpm build && pnpm test:e2e tests/e2e/playback.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(editor): play, pause and back to start, with a position readout`.

### Task 5: The playhead, seeking and paste

**Files:**
- Create: `render/playhead.ts` (+ test)
- Modify: `render/renderer.ts`, `render/canvas2d/canvas2d-renderer.ts` (+ test), `features/editor/EditorCanvas.tsx`, `features/editor/pointer-session.ts` (+ test), `state/selection-store.ts` (+ test), `state/editing.ts` (+ test), `render/snapping.ts` if it lacks a nearest-line function

**Interfaces:**
- Consumes: `playback`, `tickLine`, `timeDirection`.
- Produces, in `playhead.ts`: `playheadCap(view, tick): Rect` (12×12 px at the line's top-left end, kept inside the area) and `onPlayheadCap(view, tick, x, y): boolean`.
- `FrameInput` gains `playheadTick: number | null`. It's drawn over the notes: a 1.5px `playhead` line, kept fully inside the area, and a triangular cap pointing along the line.
- `selection-store.ts` gains `atPlayhead: boolean`. Playing, seeking and `clear()` set it. `pickNotes` and a non-null `setInsertion` (which cut uses) clear it. `setSelection` and copying leave it alone.
- `editing.ts` gains `pasteTick(): number`: the playhead when `atPlayhead`, else `targetTick()`, else the playhead. A playhead position is snapped to the nearest grid line, or rounded to a whole tick with snap off. `targetTick()` stays as it is for Add Change.

- [ ] **Step 1: Write the failing tests.**
  - `playhead.test.ts`: the cap is at the left end in falling and the top in the roll. At tick 0 in falling it's fully inside the area.
  - `canvas2d-renderer.test.ts`: the line is drawn after the notes, and not at all when `playheadTick` is null or off screen.
  - `pointer-session.test.ts`: pressing the cap and dragging seeks (snapped when snap is on, never below 0), makes no undo step and leaves the selection alone. If it was playing, it pauses for the drag and resumes on release. At measure 1, x = 6 grabs the cap and x = 20 still hits the add tab.
  - `editing.test.ts` (D23): select notes, copy, seek to 1920, paste → pasted at 1920 although notes are selected. Undo, paste → 1920 again. Seek to 1920, then copy the still-selected notes and paste → 1920. Copy, click a note, paste → at that note's start. Playhead at 1000 with an eighth grid → 960; with snap off → 1000.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. The canvas runs continuously while the status is `playing`, and redraws on `playback.subscribe` otherwise. Add `data-playhead` for e2e tests, updated on `playback.subscribe`.
- [ ] **Step 3: Commit** with `feat(editor): a playhead to drag, seek and paste at`.

### Task 6: Follow Playhead and Go to Measure

**Files:**
- Create: `state/follow.ts` (+ test), `features/go-to-measure/GoToMeasureDialog.tsx` (+ `.module.css`)
- Modify: `render/viewport.ts` (+ test), `model/time/meter.ts` (+ test), `features/editor/EditorCanvas.tsx`, `features/editor/pointer-session.ts`, `features/editor/SelectionStrip.tsx`, `app/app-commands.ts`, `app/App.tsx`, `state/ui-store.ts` (`DialogId` gains `'goToMeasure'`), `tests/e2e/playback.spec.ts`, `docs/manual-testing.md`

**Interfaces:**
- Produces, in `viewport.ts`: `followScroll(state: ViewState, layout: CanvasLayout, tick: number): number`. Falling returns `tick`, clamped at 0. The roll keeps its scroll until the playhead passes 90% of the width or is off screen, then puts it at 10%.
- Produces, in `state/follow.ts`:
  ```ts
  /** The Editor's view for this frame. Drawing and pointer hit-testing both use it. */
  export const liveView: (frameTimeMs?: number) => ViewState
  export const useFollowStore // { on: boolean; toggle(): void }, on by default, for the session
  /** Writes the followed scroll to the view store and stops following until the next play. */
  export const stopFollowing: () => void
  ```
  The view store isn't written while following, so nothing in React or the menus runs per frame. Pausing, ending, switching view, zooming and scrolling by hand all call `stopFollowing` first.
- Produces, in `meter.ts`: `tickOfMeasure(meters, measure): number`, the inverse of `positionAt`.

- [ ] **Step 1: Write the failing tests.**
  - `viewport.test.ts`: the `followScroll` rules above, in both views.
  - `follow.test.ts`: while playing, `liveView().scrollTick` tracks the position and the view store gets no updates. After pause, the store holds the last scroll. A wheel scroll while playing → `liveView()` stays at the scrolled place while the position moves on; the next play follows again.
  - `meter.test.ts`: `tickOfMeasure` for 4/4 with 3/4 from measure 3: measure 3 → 3840, measure 4 → 5280. For measures 1–20, `positionAt(tickOfMeasure(m)).measure === m`.
  - `pointer-session.test.ts`: a click while following selects the note drawn under the pointer. Hovering a tab while playing opens nothing.
- [ ] **Step 2: Run them to verify they fail**, then implement.
  - The dialog is titled "Go to measure", with one number field labeled "Measure", selected on open, and "Go". A number outside 1 to the last scrollable measure disables Go and shows "Measures 1–{n}". Going seeks and calls `revealTick`.
  - `view.followPlayhead` is a checked menu item.
- [ ] **Step 3: Add e2e checks** to `playback.spec.ts`: Ctrl+G, 5, Enter → the position reads `5 · 1 · 1`. While playing in each view, `data-playhead` stays within the visible range.
- [ ] **Step 4: Run** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(editor): Follow Playhead and Go to Measure`. Add to `docs/manual-testing.md` for macOS and Linux: Space, Home and Cmd/Ctrl+G; picture and sound in step, also on Bluetooth; playback continuing while minimized.
- [ ] **Step 6: Chunk report. STOP.**
  - **Ask before pushing**, then ask to open the slice's pull request as a draft.
  - **To try:** play, pause and drag the playhead in both views; edit while playing; paste at the playhead; minimize while playing.
  - **Strings:** "Back to start", "Play", "Pause", "Go to measure", "Measure", "Go", "Measures 1–{n}".
  - **Ask** whether the default velocity (80) and the sound's timing feel right, now that whole pieces can be heard (D3).

---

## Chunk 2: Showcase, start to finish

### Task 7: Window control and the auto-play setting

**Files:**
- Create: `src/main/window-mode.ts`, `src/main/window-mode.test.ts`, `components/Toggle.tsx` (+ `.module.css`, moved out of `SettingsDialog`)
- Modify: `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/shared/settings-schema.ts` (+ test), `src/preload/index.ts`, `src/main/index.ts`, `state/settings-store.ts` (+ test), `features/settings/SettingsDialog.tsx`, `tests/e2e/settings.spec.ts`

**Interfaces:**
- Produces, in `IpcEvents`:
  ```ts
  /** renderer → main */
  'window:set-full-screen': boolean
  'window:set-showcase': { active: boolean; playing: boolean }
  /** main → renderer */
  'window:full-screen-changed': boolean
  ```
  In `PreloadApi`: `setFullScreen(on)`, `setShowcase(state)` and `onFullScreenChanged(cb): () => void`.
- Produces, in `window-mode.ts`:
  ```ts
  export type WindowModeDeps = {
    platform: AppPlatform
    setMenuBarVisible(on: boolean): void
    startBlocker(): number
    stopBlocker(id: number): void
  }
  export const createWindowMode: (deps: WindowModeDeps) => {
    fullScreenChanged(on: boolean): void
    showcaseChanged(state: { active: boolean; playing: boolean }): void
    /** The window closed or its page crashed. */
    reset(): void
  }
  ```
  - On Windows and Linux the menu bar hides while Showcase is active **and** the window is full screen. `setMenuBarVisibility(false)` keeps the shortcuts working; `removeMenu` would not.
  - The display is kept awake (`powerSaveBlocker`, `'prevent-display-sleep'`) while Showcase is active and playing.
- `Settings`, `SettingsPatch` and `useSettingsStore` gain `showcaseAutoplay: boolean`, default `false`.

- [ ] **Step 1: Write the failing tests.**
  - `window-mode.test.ts`: the menu bar hides only with both conditions, and never on macOS. The blocker starts once and stops on pause, on leaving and on `reset()`.
  - `settings-schema.test.ts`: missing or `"yes"` → `false`, with the other fields kept.
  - `settings-store.test.ts`: turning it on sends `{ showcaseAutoplay: true }`.
  - `settings.spec.ts`: turn on "Auto-play when Showcase opens", relaunch → still on.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Settings gets a **Showcase** section between Editing and Accessibility with the toggle "Auto-play when Showcase opens". Main sends `window:full-screen-changed` on `enter-full-screen` and `leave-full-screen`.
- [ ] **Step 3: Commit** with `feat(main): full screen and display sleep for Showcase, and an auto-play setting`.

### Task 8: The Showcase timeline and screen

**Files:**
- Create: `render/showcase-timeline.ts` (+ test), `features/showcase/ShowcaseScreen.tsx` (+ `.module.css`), `features/showcase/ShowcaseCanvas.tsx`, `features/showcase/ShowcaseControls.tsx`, `features/showcase/controls-visibility.ts` (+ test), `features/showcase/open-showcase.ts`, `features/showcase/time-text.ts` (+ test), `tests/e2e/showcase.spec.ts`
- Modify: `state/ui-store.ts` (+ test), `app/App.tsx`, `app/app-commands.ts`, `features/editor/TopBar.tsx`, `src/shared/shortcuts.ts` (+ test), `src/main/menu.ts` (+ test)

**Interfaces:**
- Consumes: `playback.setRange`, `createCanvasSurface`, `tickToSeconds`, `secondsToTick`.
- Produces, in `showcase-timeline.ts`:
  ```ts
  export const CARD_HOLD_S = 3
  export const CARD_FADE_S = 0.6
  export const ENDING_HOLD_S = 2
  export type ShowcaseTimeline = {
    /** Ticks visible between the top edge and the keyboard. */
    fallTicks: number
    /** Where the title card appears; equal to leadInTick when it's off. */
    startTick: number
    leadInTick: number
    endTick: number
  }
  export const showcaseTimeline: (project: Project) => ShowcaseTimeline
  /** 1 while the card holds, falling to 0 over the fade; 0 when it's off. */
  export const cardOpacity: (project: Project, t: ShowcaseTimeline, tick: number) => number
  ```
  - `fallTicks` = `fallSeconds` at the opening tempo.
  - `leadInTick` = `min(0, firstNoteStart − fallTicks)`, or 0 with no notes.
  - `startTick` = `leadInTick` minus 3.6 s at the opening tempo when the card is on.
  - `endTick` = 2 s after the last note ends, through the tempo map.
- `Screen` gains `'showcase'`. `ui-store` gains `showcaseFrom: 'editor' | 'start'` and `openShowcase(from)`. `CommandContext.showcase` is `screen === 'showcase'`.
- Produces: `openShowcase(from: 'editor' | 'start', at?: 'beginning' | 'playhead'): void` (default `'beginning'`) and `leaveShowcase(): void` in `open-showcase.ts`. Opening pauses, remembers the Editor's playhead, sets the Showcase range, goes to `startTick` or the playhead, and plays if `showcaseAutoplay` is on. Leaving pauses, restores the range and playhead, and leaves full screen if Showcase entered it. From `'start'`, leaving goes through `fileActions.close()`, and Cancel stays in Showcase.
- New command `view.showcaseFromPlayhead`, bound to Shift+F5 and labeled "Showcase from current location" in the Shortcuts drawer. `view.showcase` keeps F5 and is relabeled "Showcase from beginning". Both are enabled only in the Editor.
- Produces, in `controls-visibility.ts`: `createControlsVisibility({ setTimer, onChange })` with `moved()`, `playbackStarted()`, `playbackStopped()`, `focusChanged(inside: boolean)` and `visible`. `HIDE_AFTER_MS = 2000`.
- `timeText(seconds: number): string` → `0:41`, `12:05`, `1:02:03`.

- [ ] **Step 1: Write the failing tests.**
  - `showcase-timeline.test.ts`, at 120 BPM with `fallSeconds: 3`: `fallTicks` is 2880. First note at 0 → `leadInTick` −2880. At 1920 → −960. At 9600 → 0. Card on with the first note at 0 → `startTick` is −2880 − 3456. A last note ending at 3840 → `endTick` 5760. With the tempo halved at 3840 → 4800. `cardOpacity` is 1 at the start, 0.5 at 3.3 s and 0 at `leadInTick`.
  - `controls-visibility.test.ts`: shown at first, hidden after 2 s. `moved()` shows them and restarts the 2 s. `playbackStarted()` hides at once. `playbackStopped()` shows them. Focus inside keeps them shown.
  - `ui-store.test.ts`: opening Showcase closes any drawer or popover.
  - `menu.test.ts`: View › Showcase holds "Start from Beginning" (F5) and "Start from Current Location" (Shift+F5).
- [ ] **Step 2: Run them to verify they fail**, then implement.
  - Controls (`UI_SPEC.md` §9): a floating bottom bar with restart, play/pause, elapsed time, a range input and total time; "‹ Editor" or "‹ Start" top left; "Full screen" / "Exit full screen" top right. Elapsed time counts from `startTick`. The cursor hides with them.
  - Esc leaves full screen first, then Showcase. Space and Home use the playback commands.
  - In Showcase, disable zoom, view switching, the drawers, Follow Playhead, Go to Measure and both Showcase commands. Editing commands are already off, since only `EditorScreen` registers them.
  - The Editor's top bar gets "Showcase ▶", and `view.showcase` (F5) does the same.
  - Until Task 9, the canvas draws only the Midnight background and the keyboard.
- [ ] **Step 3: Write the e2e tests** in `showcase.spec.ts`:
  - F5 → "‹ Editor" is visible and nothing plays (`data-playing="false"`). Space → playing, and the controls hide. Esc → the Editor, with its playhead where it was, no unsaved dot and no new undo step.
  - Playhead at measure 3, Shift+F5 → `data-position` is measure 3's tick and nothing plays. Home → the timeline's `startTick`. Esc → the Editor's playhead is still at measure 3.
  - With auto-play on, it's playing after opening, from either start.
  - A one-note arrangement plays to the end → `data-playing="false"` and the controls are shown.
  - Full screen button → `BrowserWindow.isFullScreen()` is true; Esc → false and still in Showcase. Skip on Linux CI if the virtual display has no window manager, and list it for hand testing.
- [ ] **Step 4: Run** `pnpm test`, then `pnpm build && pnpm test:e2e tests/e2e/showcase.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(showcase): the Showcase screen, its timeline and hiding controls`.

### Task 9: Drawing the Showcase frame

**Files:**
- Create: `render/sounding.ts` (+ test), `render/canvas2d/note-shape.ts`, `render/canvas2d/draw-keyboard.ts`, `render/canvas2d/draw-showcase.ts` (+ test)
- Modify: `render/renderer.ts`, `render/canvas2d/canvas2d-renderer.ts`, `render/canvas2d/draw-notes.ts` (+ test), `features/showcase/ShowcaseCanvas.tsx`

**Interfaces:**
- Produces, in `sounding.ts`:
  ```ts
  export type NoteIndex = {
    /** Notes overlapping [from, to), black keys last. */
    visible(from: number, to: number): readonly Note[]
    /** Notes with startTick <= tick < end. */
    soundingAt(tick: number): readonly Note[]
  }
  /** Cached per project object, which never changes in place. */
  export const noteIndexOf: (project: Project) => NoteIndex
  ```
  Notes are sorted by start with a running maximum end, so a frame searches instead of scanning the whole piece.
- Produces, in `renderer.ts`:
  ```ts
  export type ShowcaseFrame = {
    project: Project
    layout: CanvasLayout
    theme: Theme
    tick: number
    timeline: ShowcaseTimeline
  }
  // Renderer gains:
  drawShowcase(frame: ShowcaseFrame): void
  ```
- Produces: `fillNote(ctx, rect, radius, color, sheen)` and `drawHandBar(ctx, rect, hand, colors)` in `note-shape.ts`; `drawKeyboard(ctx, view, layout, colors, lit: ReadonlyMap<number, string>)` in `draw-keyboard.ts`. The Editor passes an empty map.
- **Sheen** (`UI_SPEC.md` §3.4): white at 18%, fading to 0 at mid-width. Falling lanes are all the same width, so make one gradient per frame and translate it to each note, never one gradient per note.
- The Showcase view is the falling view with `scrollTick: tick` and `pxPerTick: noteArea.height / fallTicks`.
- Lit keys take the note's hand color, or `hand.*.black` on black keys.

- [ ] **Step 1: Write the failing tests.**
  - `sounding.test.ts`: a long note that starts well before the range is still found. A note ending exactly at the tick isn't sounding; one starting there is. Results match a plain filter over 500 pseudo-random notes from a fixed seed.
  - `draw-showcase.test.ts`, with the recording context: at `leadInTick`, no notes are drawn. At the first note's start its bottom edge is at the keyboard and its key is lit in the hand color. No text is drawn with note names off. Drawing the same frame twice, with another tick in between, records the same calls (D20).
  - `draw-notes.test.ts`: Editor notes have the sheen; a refused preview doesn't.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again.
- [ ] **Step 3: Commit** with `feat(render): the Showcase frame with lit keys, and the note sheen`.

### Task 10: Measuring the frame rate

**Files:**
- Create: `playwright.perf.config.ts`, `tests/perf/showcase-frame-rate.spec.ts`, `tests/perf/dense-project.ts`
- Modify: `docs/manual-testing.md`

**Interfaces:**
- Produces: `denseProject(): Project`. 88 keys, 3 minutes at 120 BPM, about 40 notes a second across both hands from a fixed seed, with no overlaps. `fallSeconds: 5`, key glow, the `dusk` background and note names all on.
- The test isn't part of CI, whose machines have no real GPU. It's run by hand:
  ```sh
  pnpm build
  pnpm exec playwright test -c playwright.perf.config.ts
  ```

- [ ] **Step 1: Write the test.** Open the dense project full screen in Showcase, play for 20 s, and collect the times between animation frames in the page. Run it once normally and once with `--force-device-scale-factor=2`. Print the canvas's pixel size, median, 95th and 99th percentile, and the share of frames over 20 ms. It fails when more than 1% are over 20 ms in the normal run, and only reports for the 4K-equivalent run.
- [ ] **Step 2: Run it** and record the numbers and machine in `docs/manual-testing.md`. If it isn't the maintainer's Ryzen laptop, ask them to run it.
- [ ] **Step 3: If the 1080p run misses**, profile and fix the drawing first. If it still misses, **stop and ask** (§7).
- [ ] **Step 4: Run** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`, then commit with `test(perf): Showcase frame rate on a dense piece`.
- [ ] **Step 5: Chunk report. STOP.** Ask before pushing.
  - **To try:** F5, Shift+F5, Space, moving the mouse, scrubbing, full screen, Esc, and auto-play.
  - **Report** the frame-rate numbers.
  - **Ask** whether 3 s and the 1–10 range feel right for fall speed (D19 marks them provisional).
  - **Strings:** "Start from Beginning", "Start from Current Location", "Showcase from beginning", "Showcase from current location", "Showcase ▶", "‹ Editor", "‹ Start", "Full screen", "Exit full screen", "Restart", "Play", "Pause", the scrubber's label "Position", "Showcase" (Settings section), "Auto-play when Showcase opens".
  - **Hand testing on macOS and Linux:** full screen by button, F11 or Ctrl+Cmd+F, and Esc; the menu bar hiding in full screen with shortcuts still working; the display staying awake; and the cursor hiding.

---

## Chunk 3: The look

### Task 11: Backgrounds, guide lines, side bars and note names

**Files:**
- Create: `render/canvas2d/draw-note-names.ts` (+ test)
- Modify: `render/canvas2d/draw-showcase.ts` (+ test), `render/canvas2d/draw-markers.ts` (export its text-and-glyph drawing), `features/showcase/ShowcaseCanvas.tsx`

**Interfaces:**
- Consumes: `resolveBackground`, `cardOpacity`, `noteIndexOf`, `drawHandBar`, `spellPitch(pitch, key)`, `inForce`, `splitAccidentals`.
- Produces: `drawNoteNames(ctx, frame, view): void` and `noteNameSize(laneWidth: number): number`, which is `0.62 × laneWidth`, at most 28px. Under 7px, names are hidden.

- [ ] **Step 1: Write the failing tests.**
  - **Background:** `ember` fills with `#140d0b` → `#2d1a14`; an unknown ID gives Midnight; `solid` is flat.
  - **Guide lines:** on → 1px `grid.beat` lines at every B|C and E|F boundary and at each visible downbeat, none before tick 0. Off → none. While the card is up, the pitch lines are drawn at `1 − cardOpacity`.
  - **Side bars:** `handBars` on → the ink bar on the hand's side.
  - **Names:** pitch 61 is "D♭" in A♭ major and "C♯" in D major, using the key in force at the note's start, in the hand's ink color, near the bottom edge. No octave number. The accidental is a path, never text. A note shorter than 1.6 × the text height has no name. A name wider than its lane is scaled to fit.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Await `document.fonts.load('700 16px Manrope')` when the canvas mounts, then redraw.
- [ ] **Step 3: Commit** with `feat(showcase): backgrounds, guide lines, side bars and note names`.

### Task 12: The title card and key glow

**Files:**
- Create: `render/canvas2d/draw-title-card.ts` (+ test), `render/canvas2d/draw-key-glow.ts` (+ test)
- Modify: `render/canvas2d/draw-showcase.ts`, `render/sounding.ts` (+ test), `render/renderer.ts` (`DrawContext` gains `createRadialGradient`), `render/testing/recording-context.ts`

**Interfaces:**
- Produces: `planTitleCard(project, size, measureText): CardLine[]`, with `type CardLine = { text: string; font: string; y: number; color: string } | { rule: true; y: number; width: number }`, and `drawTitleCard(ctx, frame, opacity)`.
- Produces, in `sounding.ts`: `glowAt(note, tick, tempos): number`, from 0 to 1: 1 at the strike, easing to 0.6 over 150 ms, holding while the note sounds, then fading to 0 over 250 ms after it ends. It depends only on its arguments (D20).

**Card layout** at 1080p, scaling with the window's height:
- Title 72px, weight 800, `text.primary`. The `accent` rule is 44×2px. Composer 28px. "arranged by {name}" 24px, `text.muted`.
- Centered in the area above the keyboard.
- A title wider than 80% of the window shrinks to no less than half size, then wraps to at most 3 lines at word breaks (or mid-word when there are none). Anything left is cut with "…".
- Composer and arranger shrink the same way and stay on one line.

- [ ] **Step 1: Write the failing tests.**
  - **Card:** all fields → title, rule, composer, arranger, in order. **Review Focus 5:** a 200-character title at 1280×720, with and without spaces → at most 3 lines, each within 80% of the width, all above the keyboard. Composer missing or only spaces → no line and no gap for it. Title only → no rule.
  - `drawTitleCard` at opacity 0 draws nothing.
  - **Glow:** the `glowAt` values at the strike, 150 ms, mid-note, 125 ms after the end (about 0.3) and 250 ms after (0). With `effect: 'none'` there's no radial gradient. With `keyGlow`, one per glowing key in its hand color, clipped to the note area.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Glow is drawn over the notes and under the keyboard.
- [ ] **Step 3: Commit** with `feat(showcase): title card and key glow`.

### Task 13: The Look drawer's Showcase section

**Files:**
- Create: `features/look/ShowcaseSection.tsx` (+ `.module.css`), `features/look/fall-speed-text.ts` (+ test)
- Modify: `features/look/LookDrawer.tsx`, `tests/e2e/drawers.spec.ts`

**Interfaces:**
- Consumes: `setShowcase`, `performEdit`, `Toggle`, `Segmented`, `BACKGROUNDS`, `openShowcase('editor')`.
- Produces: `fallSpeedText(seconds: number): string` → "Notes take 3 s to fall", "Notes take 2.5 s to fall".

- [ ] **Step 1: Write the failing tests.**
  - `fall-speed-text.test.ts`: the two examples above.
  - `drawers.spec.ts`: pick Ember, turn on Note names, choose Key glow → three undo steps and the unsaved dot. Drag the fall-speed slider → one undo step. **Preview in Showcase ▶** opens Showcase with `data-background="ember"`, and leaving returns to the Editor.
- [ ] **Step 2: Run them to verify they fail**, then implement `UI_SPEC.md` §8.2:
  - **Background:** a radio group of five swatches with their names.
  - **Toggles:** Title card, Note names, Guide lines, Hand side bars.
  - **Effect:** None | Key glow.
  - **Fall speed:** a slider from Fast (1) to Slow (10) in steps of 0.5. It commits on release, or per arrow key press, and its readout follows live.
  - **Preview in Showcase ▶** at the bottom.
- [ ] **Step 3: Run** the frame-rate test again with everything on, then `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`.
- [ ] **Step 4: Commit** with `feat(look): Showcase settings and Preview in the Look drawer`.
- [ ] **Step 5: Chunk report. STOP.** Ask before pushing.
  - **To try:** each background, the title card with a long title, note names in several keys, key glow, side bars, and fall speed at both ends.
  - **Tune by eye:** glow strength, sheen, note-name size and title-card sizes.
  - **Report** the frame-rate numbers with everything on.
  - **Strings:** "Showcase", "Background", "Midnight", "Solid", "Dusk", "Deep sea", "Ember", "Title card", "Note names", "Guide lines", "Hand side bars", "Effect", "None", "Key glow", "Fall speed", "Fast", "Slow", "Notes take {n} s to fall", "Preview in Showcase ▶", "arranged by {name}".

---

## Chunk 4: Start screen and finish

### Task 14: Thumbnails

**Files:**
- Create: `src/main/thumbnails.ts` (+ test), `features/files/thumbnail.ts` (+ test)
- Modify: `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/preload/index.ts`, `src/main/index.ts`, `src/main/settings.ts`, `features/files/file-actions.ts` (+ test), `features/start/RecentList.tsx` (+ `.module.css`), `tests/e2e/recent.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  // IpcEvents, renderer → main
  'thumbnail:save': { path: string; png: Uint8Array }
  // IpcChannels
  'thumbnail:read': { request: { path: string }; response: Uint8Array | null }
  ```
  Main rejects a path outside its registry, more than 256 KB, or bytes without the PNG signature.
- Produces, in `thumbnails.ts`: `createThumbnailStore(folder)` with `save(path, png)`, `read(path)` and `keepOnly(paths)`. Files live in `userData/thumbnails/`, named by the SHA-256 of the path, and are written atomically. `keepOnly` runs when the recent list changes.
- Produces, in `thumbnail.ts`: `thumbnailFrame(project, size): ShowcaseFrame` and `renderThumbnail(project): Promise<Uint8Array | null>`. 72×48 CSS px, drawn at 3×.
  - It shows the moment the first note reaches the keyboard, in the project's colors and background, without the card, names, guide lines or glow.
  - The keyboard is cut to the octaves used by the notes on screen, at least two, so notes stay visible at this size.

- [ ] **Step 1: Write the failing tests.**
  - `thumbnails.test.ts`: save then read gives the same bytes. An unknown path → null. `keepOnly` deletes the rest. A path with `..` or non-Latin characters stays inside the folder.
  - `thumbnail.test.ts`: notes in C4–G4 → a range of two whole octaves containing them. No notes → C3–B4, with no error.
  - `file-actions.test.ts`: a save and an open each send one thumbnail. When rendering fails, the save still succeeds and nothing is shown.
  - `recent.spec.ts`: save, go to the start screen → the row has an image. A row whose thumbnail file was deleted shows the placeholder.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Rendering waits for `requestIdleCallback`, so it never delays saving. Rows use a `blob:` URL, revoked on unmount, with empty alt text.
- [ ] **Step 3: Commit** with `feat(start): thumbnails for recent files`.

### Task 15: Showcase from the start screen

**Files:** Modify `features/files/file-actions.ts` (+ test), `state/document-store.ts` (+ test), `features/start/RecentList.tsx`, `tests/e2e/recent.spec.ts`

**Interfaces:**
- `startArrangement(project, opened?, screen: 'editor' | 'showcase' = 'editor')`.
- `FileActions` gains `openInShowcase(path: string): Promise<void>`.

- [ ] **Step 1: Write the failing tests.**
  - `file-actions.test.ts`: `openInShowcase` opens Showcase with `showcaseFrom: 'start'`. A repaired file opens in the Editor with its banner. A file that fails to load shows the message and stays on the start screen.
  - `recent.spec.ts`: "Showcase ▶" on a recent row → "‹ Start" is shown. Esc → the start screen, with no prompt. Replace the old check that this button is disabled.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again.
- [ ] **Step 3: Commit** with `feat(start): open a recent file straight into Showcase`.

### Task 16: The slice's done test and wrap-up

**Files:** Modify `tests/e2e/showcase.spec.ts`, `README.md`, `docs/manual-testing.md`

- [ ] **Step 1: Write the done test:** save an arrangement with both hands, a tempo change, a key change, the title card, note names and key glow. Reopen it from the recent list with Showcase ▶ and play from start to finish. At the card, mid-piece and in the ending, the controls are hidden, and `data-position` only goes up. At the end the controls appear. The project is still clean.
- [ ] **Step 2: Run it.** `pnpm build && pnpm test:e2e tests/e2e/showcase.spec.ts`. Expected: PASS.
- [ ] **Step 3: Update the README status line** to: "**Status:** early development. You can write an arrangement in either view with hands, tempo, meter and key changes, play it back, save and reopen it, and present it in Showcase for screen recording. MIDI import and export aren't there yet."
- [ ] **Step 4: Check `docs/manual-testing.md`** has every item flagged in chunks 1–4.
- [ ] **Step 5: Run everything:** `pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`, then the frame-rate test.
- [ ] **Step 6: Commit** with `test(e2e): an arrangement plays in Showcase from start to finish` and `docs: slice 6 status and manual tests`.
- [ ] **Step 7: Chunk report and slice summary. STOP.** Ask before pushing.
  - **Ask the maintainer to record** a real piece with their own screen recorder, from the title card to the end. That recording is the slice's "done".
  - **Report** CI on all three OSes, the final frame-rate numbers, every string from the four chunks, the README change, and everything flagged for macOS and Linux.
  - **Ask to mark the pull request ready for review.** The maintainer reviews and merges.

**Slice 6 done:** an arrangement opens in Showcase and records as a clean video from start to finish.
