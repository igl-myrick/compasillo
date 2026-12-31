# Slice 7: MIDI and Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **This slice is built in four chunks. Stop at every "Chunk report" step and wait for the maintainer's approval before starting the next chunk. Chunk 4 also has a testing gate: nothing after it starts until people have tested the installers on Linux and macOS, or the maintainer has explicitly accepted what's untested.**

**Goal:** Import and export MIDI, use your own soundfont, credit every third party, and end with installers that are tested and ready to release (`ARCHITECTURE_SPEC.md` §9, slice 7).

**Architecture:**
- **`midi/` is pure.** It turns bytes into a project plus a report of what changed, and a project into bytes. It knows nothing about files, dialogs or wording.
- **Main moves bytes.** It shows the dialogs, and reads and writes the MIDI and soundfont files. The renderer never sends a path for them.
- **A new soundfont gets a new engine.** It replaces the old one only after it has loaded, so a bad file never costs the user the sound they had.
- **Credits come from the packages themselves.** License texts are read from `node_modules` at build time, and a test fails if a shipped package has no entry.

**Tech Stack:** midi-file 1.2.4 (replaces @tonejs/midi), spessasynth_lib 4.4.12, Electron 44, React 19, Zustand, Zod 4, electron-builder 26, Vitest, Playwright.

**Spec:** `ARCHITECTURE_SPEC.md` (§6, §7, §9 slice 7, D2, D4–D7, D9, D10, D14, D16, D21, D22, D26, D27), `UI_SPEC.md` (§4, §5, §9, §10.1, §11, §12) and `CLAUDE.md`. Slices 1–6 are merged.

**Branch:** `slice-7/midi-and-release`, cut from `main`. After chunk 1, ask to open the slice's pull request as a draft. Each later chunk's push then runs CI on all three OSes. Ask before every push.

**Maintainer approval needed.** Approving this plan approves:
- **Dependency:** remove `@tonejs/midi` 2.0.28, add `midi-file` 1.2.4 (MIT). Decided 2026-12-26.
- **IPC channels:** `midi:import-dialog`, `midi:export` (Tasks 4 and 6), `soundfont:choose`, `soundfont:keep`, `soundfont:use-built-in`, and a request field and extra response fields on `audio:read-soundfont` (Task 8).
- **`SettingsView`** shows the soundfont's name and whether it's missing, not its path. The settings file and the project schema don't change.
- **The spec edits** in Task 1.

**Needed from the maintainer**

| What | By |
|---|---|
| ~~MIDI files from other programs~~ Done 2026-12-26: Für Elise (Mutopia, public domain) and three MAESTRO performances (CC BY-NC-SA 4.0) are kept by the maintainer, outside the repository. **Never commit the MAESTRO files.** A MuseScore Studio export would still help. | Chunk 1 report |
| ~~The CC BY 3.0 legal code~~ Done 2026-12-26: downloaded from creativecommons.org to `resources/licenses/CC-BY-3.0.txt` with the maintainer's OK | Chunk 3 |
| An app icon: one square PNG of at least 1024×1024. The project has none, so installers would show Electron's. | Chunk 4 |
| Testing on Linux, and a volunteer with a Mac or a decision to ship macOS untested by hand | The testing gate |

## Design

**Decided by the maintainer (2026-12-26)**
- `midi-file` replaces `@tonejs/midi`, which writes wrong key signatures.
- A piece whose main tempo is outside 10–400 BPM is rescaled so it sounds the same: 480 BPM in 4/4 becomes 240 BPM in 4/8, with every note half as long. A brief tempo outside the range moves to the nearest limit instead, so one spike never rewrites the whole piece. The import summary says which happened.
- Tasks are built natively: one agent in one session, with a fresh reviewer on the whole branch at the end.
- The release waits for hand testing on Linux and macOS.

**Chunks**
1. Import (Tasks 1–5)
2. Export (Tasks 6–7)
3. Soundfonts and Credits (Tasks 8–10)
4. Installers, the testing gate, then release (Tasks 11–13)

**Calls for this slice** (the maintainer can overturn them at any chunk report)

*Import*
- A "part" is one channel within one MIDI track. Hands are assigned per part, so a one-track file with a channel per hand still works.
- A name gives a hand when it contains `left`, `lh` or `l.h.` (or the right-hand forms) as a whole word. A name with both gives none. In a format 0 file the only name is the song's, so names are ignored there.
- If some parts are named by hand and others aren't, the others are split at middle C.
- The pedal applies to its own channel, across all tracks. A value of 64 or more is down. A pedal never released holds to the file's last event.
- A note that is never released ends at the file's last event. A note of zero length becomes 1 tick long.
- When two tempo, meter or key changes land on the same tick, the later one in the file wins. A change that repeats the one before it is dropped without a mention, since it changes nothing.
- The main tempo is the one in force for the most ticks, from the start to the last event. Equal tempos count together, and a tie goes to the earlier one. The time before the first tempo counts as 120 BPM.
- Rescaling halves or doubles as often as needed, up to 16 times either way. The whole piece is scaled at once, so measures keep their contents. Tempos still out of range after that move to the nearest limit.
- A meter with no exact match in the allowed denominators (3/32, 5/64) merges two or four measures into one: 3/32 becomes 3/16. One that still doesn't fit is skipped, and the summary says so.
- A numerator over 31 is split into groups as equal as possible: 33 becomes 17+16.
- A file with no notes left to import is refused with a message. So are files timed in video frames (SMPTE), which have no beats.
- "Import into Showcase" always opens Showcase. The summary appears if the user goes on to the Editor.

*Export*
- Export is disabled while there are no notes, like Play.
- Exporting doesn't mark the arrangement saved, and the file doesn't join the recent list.
- A successful export shows no message, as with Save.

*Soundfont*
- A missing soundfont stays in the settings, so it's used again once its drive is back. The notice returns at each start until then.
- A file that can't be used is refused when chosen, and the current sound stays.

*Broken and malicious soundfonts* (added 2026-12-29, at the maintainer's request)

A soundfont is a file from a stranger. It's parsed only in the sandboxed page, by JavaScript and WebAssembly, so it can't run code or reach files. What it can do is exhaust memory or time, which crashes the page and loses unsaved work. Measured on spessasynth_core 4.4.15:
- A 1 MB file whose 1,000 samples all cover the same audio takes 1 GB, since each sample is copied. The format allows 65,000 samples.
- A 0.5 MB file whose zones run backwards takes 26 seconds.
- A 111 KB Ogg Vorbis sample decodes to 209 MB. The bundled piano expands about 24 times.

So:
- **Main** opens only a regular file of under 2 GB, and at most a quarter of the computer's memory, whose first bytes say it's a soundfont. It never reads more than the size it checked. A device, pipe or folder is refused.
- **The page fetches the file in pieces of 16 MB** (`soundfont:read-chunk`), into one buffer that is handed to the synth without copying. Passing it whole took 2.8 GB of memory for a 500 MB file; this takes about 1 GB. (Added 2026-12-31, so that the 1.3 GB Salamander Grand loads. SF2 can't go past 4 GB, and Electron allows no buffer of 2 GB.)
- **The synth doesn't copy the samples.** The library has the option (`copySampleData`) but doesn't pass it on, so the build changes that one default in its processor file and fails if it can't.
- **The page checks the whole file before the library sees it** (`audio/check-soundfont.ts`). The check takes time in proportion to the file's tables. It accepts one strict layout, so the library can't read different tables from the ones checked, and refuses files that would need too much memory at one key and velocity, too many layers per key, or tables that point backwards or outside themselves. SoundFont 2 and 3 only: DLS, SFe, sf2pack and extended (`xdta`) files are refused.
- **The synth keeps at most 1 GB of unpacked audio** and releases what was played longest ago.
- **Loading has a time limit** of 60 seconds. After it, the new engine is thrown away and the old one stays.
- **A file is saved in the settings only after it has loaded,** so a file that crashes the page isn't loaded again at the next start.
- **If the page crashes within a minute of being given the user's soundfont,** main goes back to the built-in piano in the settings, so the app doesn't crash again at the next start. The user can choose a soundfont again.

*Credits*
- About and Credits & Licenses open the same dialog.
- Electron's own license is listed. Chromium's is about 20 MB, so it ships as a file and the dialog says where.

**Found while planning**
- `midi-file` reads a cut-off file without an error and gives events with missing numbers. Task 1 rejects such events.
- `midi-file` writes one byte per character, so titles need UTF-8 encoding first (Task 6).
- The present overlap repair searches the whole note list for each repair. That's fine for a damaged project, but too slow for a large import. Task 2 fixes it in the shared code.
- `docs/manual-testing.md` says a Mac's first launch needs right-click → Open. Current macOS needs System Settings → Privacy & Security → Open Anyway (D26). Corrected after chunk 1.

## Global Constraints

- **Dependencies:** only the swap above. No network access at runtime.
- **Only `midi/` imports `midi-file`,** by ESLint rule. `midi/` may import `model/` and `@shared`, and nothing from React, `state/`, `features/` or `audio/`.
- **No project schema change.** Musical time stays in whole ticks at 480 PPQ.
- **Import may trim; edits may not** (D10).
- **The app name** comes only from `APP_NAME`. File extensions for MIDI are constants in `shared/`.
- **The renderer never names a MIDI or soundfont path** in an IPC call.
- **License texts** are shown exactly as shipped, never retyped.
- **All in-app text** is listed in the chunk report for approval.
- **Before each chunk report:** `pnpm typecheck && pnpm lint && pnpm exec prettier --check . && pnpm test && pnpm build && pnpm test:e2e`.

## Review Focus

1. **Damaged or odd files.** A cut-off file, a text file renamed `.mid`, an empty file and a file with only drums must each give a message and leave the open arrangement alone. Pinned in Tasks 1 and 4.
2. **Large files.** 50,000 notes with constant pedal must import in a few seconds, not freeze the window. Pinned in Task 2.
3. **A piece whose title contains "left" or "right".** It must not land entirely in one hand. Pinned in Task 3.
4. **Choosing a soundfont while music plays, or a broken or malicious one.** Playback stops cleanly, and a bad file leaves the old sound working without freezing or crashing the app. Pinned in Task 8.
5. **Titles outside English.** "Für Elise" and "月光" must survive export, both as the file name and inside the file. Pinned in Task 6.

## File Structure

| File (under `src/renderer/src/` unless noted) | Responsibility |
|---|---|
| `midi/read-song.ts` | Bytes → notes, pedal and changes in the file's own ticks. The only reader of `midi-file` |
| `midi/fold-pedal.ts` | Pedal into note lengths |
| `midi/import-changes.ts` | Tempo limits, allowed meters, measure starts, keys |
| `midi/assign-hands.ts` | Hands from names, two parts, or a split |
| `midi/import-midi.ts` | Puts the steps together: project + report |
| `midi/export-midi.ts` | Project → bytes |
| `midi/testing/build-midi.ts` | Builds small MIDI files for tests |
| `features/files/import-summary.ts` | The report in words |
| `features/editor/ImportBanner.tsx` | The summary banner with Details |
| `features/start/ImportMenu.tsx` | The ▾ beside Import MIDI… |
| `features/settings/SoundSection.tsx` | Soundfont name, Choose…, Use built-in |
| `components/SoundfontNotice.tsx` | "Your soundfont wasn't found…" |
| `features/credits/credits.ts`, `CreditsDialog.tsx` | Third-party list; the dialog |
| `src/main/midi-files.ts` | Import and export dialogs, reading and writing |
| `src/main/soundfont.ts` | Choosing and reading a soundfont, with the fallback |
| `audio/check-soundfont.ts` | Refuses a soundfont that is broken or would use too much memory or time |
| `tests/packaged/` | A smoke test of the packaged app |

---

## Chunk 1: Import

### Task 1: The library swap, spec edits and reading a file

**Files:**
- Create: `midi/read-song.ts` (+ test), `midi/testing/build-midi.ts`
- Modify: `package.json`, `pnpm-lock.yaml`, `eslint.config.mjs`, `tests/tooling/import-boundaries.test.ts`, `CLAUDE.md`, `ARCHITECTURE_SPEC.md`, `UI_SPEC.md`

**Interfaces:**
- Produces, in `read-song.ts`:
  ```ts
  export type SongNote = {
    part: number
    pitch: number
    velocity: number
    startTick: number
    endTick: number
  }
  export type SongPart = { name: string; channel: number }
  export type Song = {
    format: 0 | 1 | 2
    ppq: number
    /** Only parts with notes, in file order. SongNote.part is an index into this. */
    parts: SongPart[]
    notes: SongNote[]
    /** Sorted by tick, by channel. */
    pedal: { channel: number; tick: number; down: boolean }[]
    tempos: { tick: number; bpm: number }[]
    meters: { tick: number; numerator: number; denominator: number }[]
    keys: { tick: number; accidentals: number; mode: 'major' | 'minor' }[]
    lastTick: number
    drumNotes: number
  }
  export type ReadError = 'unreadable' | 'no-notes'
  export const readSong: (bytes: Uint8Array) => { ok: true; song: Song } | { ok: false; error: ReadError }
  ```
  - Ticks are the file's own; nothing is rescaled here.
  - `readSong` never throws. `midi-file` throws plain strings.
  - Note-ons pair with note-offs first in, first out, per track, channel and pitch.
- Produces, in `build-midi.ts`:
  ```ts
  /** Events with absolute ticks; the builder sorts them and adds deltas and the end of track. */
  export type TestEvent = { tick: number } & Record<string, unknown>
  export const buildMidi: (options: { format?: 0 | 1; ppq?: number; tracks: TestEvent[][] }) => Uint8Array
  export const note: (pitch: number, start: number, end: number, options?: { channel?: number; velocity?: number }) => TestEvent[]
  ```

- [ ] **Step 1: Swap the library.** `pnpm remove @tonejs/midi`, then `pnpm add midi-file@1.2.4`. In `eslint.config.mjs` rename the `tonejsMidi` ban to `midiFile`, with group `['midi-file', 'midi-file/*']` and message "Only renderer/src/midi/ may use midi-file." Change the module name in `import-boundaries.test.ts`. Run `pnpm test tests/tooling`. Expected: PASS.
- [ ] **Step 2: Edit the specs.**
  - `CLAUDE.md`: the stack table row, the pinned version, the layout comment and the import boundary name `midi-file` 1.2.4 (MIT).
  - `ARCHITECTURE_SPEC.md` §6 step 6: "Keep tempo changes at their exact ticks. If the main tempo (in force for the most ticks) is outside 10–400 BPM, the whole piece is rescaled by a power of two so it sounds the same: tempos, note times and meter denominators change together. Any other tempo outside the range moves to the nearest limit. The import summary lists both."
  - §6 step 8: add the rules for /32 and smaller denominators, for equal groups, and for skipped meters, as in Design.
  - §6 step 5: add the rules for parts, format 0 names and partly named files.
  - §9 slice 7: add "Hand testing on Linux and macOS comes after the installers and before the release."
  - `UI_SPEC.md` §11: the import banner's lines and Details from Task 5, the two new error messages from Task 4 and the unreadable-soundfont message from Task 9.
  - `UI_SPEC.md` §9: an arrangement imported straight into Showcase shows both "‹ Start" and "‹ Editor".
- [ ] **Step 3: Write the failing tests** in `read-song.test.ts`:
  - Two notes on one pitch where the second starts as the first ends → two notes, each with its own length.
  - A note-on with velocity 0 ends a note.
  - Channel 10 notes are left out and counted in `drumNotes`. Only drums → `'no-notes'`.
  - Two channels in one track → two parts. A track with no notes gives no part, but its tempos, meters and keys are read.
  - Pedal events on a track with no notes keep their channel. Values 63 and 64 → up and down.
  - Key events −3 major and 0 minor → `accidentals` −3 `'major'` and 0 `'minor'`. A key of 9 is ignored.
  - An unreleased note ends at `lastTick`.
  - Each of these → `'unreadable'`, without throwing: zero bytes, a text file, a PPQ of 0, SMPTE timing, and format 2.
  - A valid file with its last 6 bytes cut off, so that a note event has no velocity → `'unreadable'`.
- [ ] **Step 4: Run them to verify they fail**, implement, and run again. Expected: PASS.
- [ ] **Step 5: Commit** with `chore!: replace @tonejs/midi with midi-file`, `docs: slice 7 spec changes` and `feat(midi): read a MIDI file`.

### Task 2: Pedal folding and fast overlap trimming

**Files:**
- Create: `midi/fold-pedal.ts` (+ test)
- Modify: `model/overlap.ts` (+ test)

**Interfaces:**
- Consumes: `Song`, `SongNote`.
- Produces, in `overlap.ts`:
  ```ts
  /** The trims a list needs, by index: the new duration, or null when nothing would be left. */
  export const overlapTrims: (notes: readonly Span[]) => Map<number, number | null>
  ```
  `repairOverlaps` uses it and keeps its signature, results and order.
- Produces, in `fold-pedal.ts`:
  ```ts
  /** Extends notes to the pedal's release. `extended` counts the notes that got longer. */
  export const foldPedal: (song: Song) => { notes: SongNote[]; extended: number }
  ```
  - A note whose end falls while its channel's pedal is down ends at the release instead.
  - It never extends past the next start of the same pitch in any part. If the note already overlapped that start, folding leaves its end alone, so the overlap is still found and reported later.

- [ ] **Step 1: Write the failing tests.**
  - `fold-pedal.test.ts`: pedal 0–960, note 0–240 → ends at 960. The same pitch again at 480 → the first ends at 480 and the second at 960. A note ending exactly when the pedal comes up isn't extended. Pedal on channel 2 leaves channel 1 alone. A pedal never released → the note ends at `lastTick`. A note overlapping the next same-pitch start keeps its end.
  - `overlap.test.ts`: `overlapTrims` on three stacked notes of one pitch and equal start → the two shorter are `null`. All existing `repairOverlaps` tests pass unchanged.
  - Speed: 50,000 notes on 88 pitches, each overlapping the next, under a constant pedal → `foldPedal` plus `overlapTrims` in under 2 s.
- [ ] **Step 2: Run them to verify they fail**, then implement. Both work per pitch on sorted arrays. `repairOverlaps` filters each track once instead of searching for every repair.
- [ ] **Step 3: Run** `pnpm test src/renderer/src/midi src/renderer/src/model`. Expected: PASS.
- [ ] **Step 4: Commit** with `feat(midi): fold the pedal into note lengths, and trim overlaps faster`.

### Task 3: From a song to a project

**Files:**
- Create: `midi/import-changes.ts`, `midi/assign-hands.ts`, `midi/import-midi.ts` (+ a test each), `tests/fixtures/midi/` (+ `README.md`), `tests/model/midi-fixtures.test.ts`

**Interfaces:**
- Consumes: `readSong`, `foldPedal`, `overlapTrims`, `createProject`, `nextMeasureStartAtOrAfter`, `roundBpm`, `positionAt`, `TONICS`, `LAYOUT_RANGES`, `LIMITS`, `MAX_TICK`.
- Produces, in `import-changes.ts`. `tempoRescale` takes the file's own ticks and values. The others take ticks already at 480 PPQ, with rescaled tempos and meters:
  ```ts
  /** Multiply tempos by `factor`, ticks by `factor`, and divide meter denominators by it. */
  export type TempoRescale = { from: number; to: number; factor: number }
  /** Null when the main tempo is in range. */
  export const tempoRescale: (tempos: Song['tempos'], ppq: number, lastTick: number) => TempoRescale | null
  export type TempoClamp = { tick: number; from: number; to: number }
  export const importTempos: (tempos: Song['tempos']) => { changes: TempoChange[]; clamped: TempoClamp[] }
  export type MeterConversion = { tick: number; from: string; to: string | null }
  export const importMeters: (meters: Song['meters']) => {
    changes: MeterChange[]
    converted: MeterConversion[]
    moved: number
  }
  export const importKeys: (keys: Song['keys'], meters: readonly MeterChange[]) => { changes: KeyChange[]; moved: number }
  ```
  - `from` and `to` in a tempo clamp are quarter notes per minute, rounded to two decimals. `to` in a meter conversion is `null` when it was skipped.
  - Defaults at tick 0: 120 BPM, 4/4, C major.
  - Changes past `MAX_TICK`, before or after moving, are dropped.
- Produces, in `assign-hands.ts`:
  ```ts
  export type HandSource = 'names' | 'two-parts' | 'split'
  export const assignHands: (song: Pick<Song, 'format' | 'parts' | 'notes'>) => { hands: Hand[]; source: HandSource }
  ```
  `hands` is in note order. `source` is `'split'` whenever any note was split at middle C (60 and above is right).
- Produces, in `import-midi.ts`:
  ```ts
  export type ImportReport = {
    notes: number
    lowestPitch: number
    highestPitch: number
    overlapsTrimmed: number
    pedalExtended: number
    rescaled: TempoRescale | null
    clampedTempos: (TempoClamp & { measure: number })[]
    convertedMeters: (MeterConversion & { measure: number })[]
    movedChanges: number
    drumNotes: number
    /** Notes dropped or cut short by the length cap. */
    pastCap: number
    handSource: HandSource
  }
  export type ImportResult =
    | { ok: true; project: Project; report: ImportReport }
    | { ok: false; error: ReadError }
  export const importMidi: (bytes: Uint8Array, title: string, newId: IdGenerator) => ImportResult
  ```
- **Order:** read, fold pedal, work out the tempo rescale, convert start and end to 480 PPQ times its factor in one step (whole ticks, at least 1 long), apply the cap, trim overlaps, assign hands, pick the layout, build. `overlapsTrimmed` counts notes trimmed or removed by overlaps in the file, not those capped by pedal folding. After a rescale, `from` in `convertedMeters` is the file's own meter, so 4/4 → 4/8 is listed.

- [ ] **Step 1: Write the failing tests.**
  - `import-changes.test.ts`, rescaling: 480 BPM throughout → `{ from: 480, to: 240, factor: 0.5 }`. 1000 → 250, factor 0.25. 8 → 16, factor 2. 400 and 10 → `null`. 120 with one beat at 480 → `null`. 480 with a short 120 at the end → factor 0.5. No tempo events → `null`. 12,000 → factor 1/16.
  - Tempos: 480 BPM at 1920 → 400, with `clamped` `[{ tick: 1920, from: 480, to: 400 }]`. 6 BPM → 10. 400 and 10 aren't clamped. 97.3499 → 97.35. A mid-measure tempo keeps its tick. Tempos of 480 then 500 → one change at 400 and two clamps. The first tempo at 960 → 120 at tick 0, then the change.
  - Meters: 3/1 → 6/2. 6/32 → 3/16. 3/32 → 3/16. 5/64 → 5/16. 33/8 → numerator 33, groups `[17, 16]`. 255/8 → skipped, `to: null`, and the meter before it stays. 0/4 → ignored. 3/4 at tick 1000 in 4/4 → tick 1920, `moved` 1. Two changes moving to the same start → the later wins. A repeated 4/4 → dropped.
  - Keys: −3 major → E♭ major (`'Eb'`). 0 minor → A minor. A key at 1000 in 4/4 → 1920.
  - `assign-hands.test.ts`: "Left Hand" / "Right Hand", "LH" / "RH", "Piano (l.h.)" → by name. "Unassigned" → `null`. Two unnamed parts → the higher average is right. One unnamed part → split at 60, where 59 is left and 60 is right. "Left Hand" plus an unnamed part → named notes left, others split, source `'split'`. "Left and right" → no hand from the name. Format 0 named "Left Alone" → names ignored. "Brighton" and "Cleft" → no match.
  - `import-midi.test.ts`, rescaling: a 4/4 piece at 480 BPM with quarter notes → 240 BPM, 4/8, notes 240 ticks long, each note in the same measure and at the same second as in the file (`tickToSeconds`). At 8 BPM in 4/4 → 16 BPM, 4/2. A 480 BPM piece in 3/16 → 3/32, which merges to 3/16. Its key changes stay on measure starts.
  - `import-midi.test.ts`, the rest: PPQ 96 → ticks × 5. PPQ 1024 → rounded, never 0 long. Notes 36–96 → layout 61; 35 → 88; 20 → 128. A note crossing `MAX_TICK` is cut; one starting at it is dropped. Every result passes `projectSchemaV1` and `checkInvariants`, and `repairOverlaps` finds nothing. A blank title → "Untitled".
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Expected: PASS.
- [ ] **Step 3: Add the fixtures.** Write these with `buildMidi`, and commit the `.mid` files with a README saying they were made for this project: `named-hands`, `format-0-two-channels`, `pedal`, `overlaps`, `ppq-96`, `drums-and-strings`, `odd-meters`, `tempo-limits` (120 BPM with one measure at 480), `fast-main-tempo` (480 BPM throughout), `past-cap`. Also copy in `fur_Elise_WoO59.mid` (public domain), with its source and license in the README and in `THIRD_PARTY_NOTICES.md` as a test file that doesn't ship: 3/8 at 72 BPM, A minor, and two parts named `up:` and `down:`, so its hands come from `'two-parts'`. `midi-fixtures.test.ts` imports each and checks its report and note count.
- [ ] **Step 4: Commit** with `feat(midi): turn a MIDI file into a project`.

### Task 4: Importing from the menu and the start screen

**Files:**
- Create: `src/main/midi-files.ts` (+ test), `features/start/ImportMenu.tsx` (+ `.module.css`), `tests/e2e/midi.spec.ts`
- Modify: `src/shared/constants.ts`, `src/shared/ipc.ts`, `src/preload/index.ts`, `src/main/index.ts`, `src/main/menu.ts` (+ test), `features/files/file-actions.ts` (+ test), `features/files/load-messages.ts` (+ test), `state/document-store.ts`, `app/app-commands.ts`, `features/start/StartScreen.tsx`, `features/showcase/open-showcase.ts` (+ test), `features/showcase/ShowcaseControls.tsx`, `state/ui-store.ts` (+ test)

**Interfaces:**
- Consumes: `importMidi`, `randomId`, `startArrangement`.
- Produces, in `constants.ts`: `MIDI_EXTENSIONS = ['mid', 'midi'] as const`, `MAX_MIDI_BYTES = 64 * 1024 * 1024`.
- Produces, in `IpcChannels`:
  ```ts
  /** Shows the dialog. `name` is the file's name without its extension. */
  'midi:import-dialog': {
    request: undefined
    response:
      | { ok: true; name: string; bytes: Uint8Array }
      | { ok: false; reason: 'canceled' }
      | { ok: false; reason: 'io'; message: string }
  }
  ```
  In `PreloadApi`: `importMidiDialog()`.
- Produces, in `midi-files.ts`: `readMidiFile(path: string)` with that response type. A file over `MAX_MIDI_BYTES` is an `io` failure, checked before reading.
- `FileActions` gains `importMidi(target: 'editor' | 'showcase'): Promise<void>`, inside the same queue as the others.
- `ui-store` gains `importReport: ImportReport | null` and `showImportReport(report)`. `banner` and `importReport` never show together: setting one clears the other, and `dismissBanner()` clears both. Going to the start screen clears both too.
- Produces, in `open-showcase.ts`: `continueInEditor(): void`. It pauses, goes to the Editor and puts the playhead at the start.

- [ ] **Step 1: Write the failing tests.**
  - `file-actions.test.ts`: importing asks about unsaved work first, and Cancel shows no dialog. A good file opens the Editor with the file's name as title, no path, unsaved, and a report. `'showcase'` opens Showcase from `'start'`. A canceled dialog changes nothing. `'unreadable'`, `'no-notes'` and `io` each show their message and keep the open arrangement and its undo history.
  - `load-messages.test.ts`: `'unreadable'` → "This MIDI file couldn't be read." `'no-notes'` → "This MIDI file has no notes to import."
  - `menu.test.ts`: with no window open on macOS, Import MIDI… is available (add it to `WINDOWLESS_COMMANDS`).
  - `midi-files.test.ts`: `Song.name.mid` → `Song.name`. A missing file → `io`.
  - `ui-store.test.ts`: the banner rules above.
- [ ] **Step 2: Run them to verify they fail**, then implement.
  - The dialog filters are "MIDI files" and "All files".
  - Import MIDI… on the start screen runs `file.import`. The ▾ beside it is a button named "More import options" that opens a menu with one item, "Import into Showcase". Arrow keys, Enter and Esc work, and focus returns to the button.
  - Showcase shows both "‹ Start" and "‹ Editor" when it was opened from the start screen and `importReport` isn't null. Esc is "‹ Start" and asks about unsaved work.
- [ ] **Step 3: Write the e2e tests** in `midi.spec.ts`, with the Open dialog answered by a fixture:
  - Import `named-hands.mid` → the Editor, the file's name as heading, the right `data-note-count`, and the unsaved dot.
  - Import into Showcase → "‹ Start" and "‹ Editor" both show. "‹ Editor" → the Editor with the summary banner.
  - Import `wrong-format.json` → the message, still on the start screen.
- [ ] **Step 4: Run** `pnpm test`, then `pnpm build && pnpm test:e2e tests/e2e/midi.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(files): import a MIDI file into the Editor or Showcase`.

### Task 5: The import summary

**Files:**
- Create: `features/files/import-summary.ts` (+ test), `features/editor/ImportBanner.tsx` (+ `.module.css`)
- Modify: `features/editor/EditorScreen.tsx`, `features/files/file-actions.ts`, `tests/e2e/midi.spec.ts`

**Interfaces:**
- Consumes: `ImportReport`, `useAudioStore().keyRange`.
- Produces, in `import-summary.ts`:
  ```ts
  export type ImportSummary = { line: string; details: string[] }
  export const importSummary: (report: ImportReport, keyRange: { low: number; high: number } | null) => ImportSummary
  ```
  `line` is `Imported 1,204 notes`, plus ` with warnings` when there are any. `details` has the warnings first. Numbers use `toLocaleString('en-US')`, and every count has a singular form. The exact texts, and which of them are warnings, are in `UI_SPEC.md` §11. (Changed after the chunk 1 report, at the maintainer's request: the line used to list every change.)

  Tempos are quarter notes per minute, which is what "BPM" means in MIDI files.

- [ ] **Step 1: Write the failing tests** in `import-summary.test.ts`: one per text, checking the exact text, singular and plural. A plain file → only `Imported 12 notes` and no details. An unknown `keyRange` (`null`) → no out-of-range line.
- [ ] **Step 2: Run them to verify they fail**, then implement.
  - The banner shows the line, **View summary** (`aria-expanded`, only when there are details) and ✕ ("Dismiss"). The summary is a list that scrolls past 40% of the window height.
  - The import starts loading the piano (`startAudio`), so the out-of-range line can appear once `keyRange` is known.
- [ ] **Step 3: Extend `midi.spec.ts`:** import `tempo-limits.mid` → the banner ends in "with warnings", the summary lists the measure and both tempos, and ✕ closes it. Save the arrangement → the file holds `"bpm": 400`. Import `fast-main-tempo.mid` → the summary contains "note lengths halved", and the saved file holds `"bpm": 240`.
- [ ] **Step 4: Run** the full check from Global Constraints. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(editor): a summary of what a MIDI import changed`.
- [ ] **Step 6: Add this chunk's hand checks** to `docs/manual-testing.md`: the import dialog and its filters, Import MIDI… on macOS with no window open, the ▾ menu by keyboard, and an import into Showcase.
- [ ] **Step 7: Chunk 1 report. STOP.** Ask before pushing, then ask to open the draft pull request. List every string above. Ask the maintainer to import the collected MIDI files and say whether hands, pedal and timing look right.

---

## Chunk 2: Export

### Task 6: Writing a file and the round trip

**Files:**
- Create: `midi/export-midi.ts` (+ test), `midi/round-trip.test.ts`

**Interfaces:**
- Consumes: `microsPerQuarter`, `TONICS`, `importMidi`.
- Produces: `exportMidi(project: Project): Uint8Array`.
  - Format 1 at 480 PPQ. The first MIDI track holds the title, tempos, meters and keys.
  - Then "Right Hand", "Left Hand" and "Unassigned", skipping empty ones, on channels 1, 2 and 3 in that order. Later project tracks take the next free channels, never 10. With more than one project track, names start with the track's name.
  - Each note track starts with program 0. At one tick, note-offs come before note-ons.
  - Text is UTF-8.

- [ ] **Step 1: Write the failing tests.**
  - `export-midi.test.ts`, reading the result with `readSong` and `midi-file`: track names and channels as above. Only right-hand notes → one note track. E♭ major → key −3; A minor → 0, minor. 97.35 BPM → 616333 microseconds. 3+3+2/8 → 8/8. The title "Für Elise 月光" decodes from UTF-8 unchanged. Two touching notes of one pitch stay two notes. A note ending at `MAX_TICK` survives. Every velocity from 1 to 127 survives.
  - `round-trip.test.ts`: for every fixture, `M1 = import(file)` and `M2 = import(export(M1))` match on tempos (as microseconds), meters, keys and notes, as §6 lists. The same for a project with all three hands, all 15 major and 15 minor keys, and a mid-measure tempo change. `M2`'s report has no trims, clamps, conversions or moves.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Expected: PASS.
- [ ] **Step 3: Commit** with `feat(midi): write a project as a MIDI file`.

### Task 7: Exporting from the menu

**Files:**
- Modify: `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts` (+ test), `src/preload/index.ts`, `src/main/index.ts`, `src/main/midi-files.ts` (+ test), `src/main/files.ts` (+ test), `features/files/file-actions.ts` (+ test), `app/app-commands.ts`, `tests/e2e/midi.spec.ts`

**Interfaces:**
- Consumes: `exportMidi`, `writeFileAtomic`.
- Produces, in `IpcChannels`:
  ```ts
  /** Asks where, then writes. Never touches the document's own path. */
  'midi:export': {
    request: { bytes: Uint8Array }
    response: { ok: true } | { ok: false; reason: 'canceled' } | { ok: false; reason: 'io'; message: string }
  }
  ```
  In `PreloadApi`: `exportMidi(bytes)`. Its schema takes at most `MAX_MIDI_BYTES`, starting with `MThd`.
- `defaultFileName(title: string, extension: string = PROJECT_EXTENSION)`.
- `FileActions` gains `exportMidi(): Promise<void>`.

- [ ] **Step 1: Write the failing tests.**
  - `file-actions.test.ts`: exporting commits text still being typed. It leaves the unsaved state, path and history alone. A failure shows "This file couldn't be saved."
  - `ipc-schemas.test.ts`: bytes without `MThd` are rejected.
  - `files.test.ts`: `defaultFileName('Für Elise', 'mid')` → `Für Elise.mid`.
- [ ] **Step 2: Run them to verify they fail**, then implement. The dialog starts in the project's folder, or Documents, with the filter "MIDI files" and the overwrite question on. `file.export` is enabled in the Editor and Showcase when there are notes.
- [ ] **Step 3: Write the slice's smoke test** in `midi.spec.ts`: a new arrangement, two notes, one in each hand → Export MIDI… → the file exists, and the unsaved dot is still there. Import that file → the same note count.
- [ ] **Step 4: Run** the full check. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(files): export an arrangement as MIDI`.
- [ ] **Step 6: Add this chunk's hand checks** to `docs/manual-testing.md`: the export dialog, its suggested name and the overwrite question, and an exported file opening in another program.
- [ ] **Step 7: Chunk 2 report. STOP.** Ask before pushing. Ask the maintainer to open an exported file in MuseScore and check its hands, key, meter and tempo.

---

## Chunk 3: Soundfonts and Credits

### Task 8: Loading and switching soundfonts

**Files:**
- Modify: `src/main/soundfont.ts` (+ test), `src/main/index.ts`, `src/main/settings.ts` (+ test), `src/shared/settings-schema.ts` (+ test), `src/shared/ipc.ts`, `src/shared/ipc-schemas.ts`, `src/preload/index.ts`, `state/audio.ts` (+ test), `state/playback.ts` (+ test)

**Interfaces:**
- Produces, in `IpcChannels`:
  ```ts
  'audio:read-soundfont': {
    request: { builtIn: boolean }
    response:
      | {
          ok: true
          bytes: ArrayBuffer
          name: string
          builtIn: boolean
          /** Why the user's own soundfont wasn't the one read. */
          fellBack: 'missing' | 'unreadable' | null
        }
      | { ok: false; reason: 'missing' | 'unreadable' }
  }
  /** Shows the dialog and reads the file. Main remembers it but saves nothing yet. */
  'soundfont:choose': {
    request: undefined
    response: { ok: true; bytes: ArrayBuffer; name: string } | { ok: false; reason: 'canceled' | 'unreadable' }
  }
  /** Saves the file just chosen, once the renderer has loaded it. */
  'soundfont:keep': { request: undefined; response: SettingsView }
  'soundfont:use-built-in': { request: undefined; response: SettingsView }
  ```
- `SettingsView` drops `soundfontPath` and gains `soundfont: { name: string; missing: boolean } | null`, where `null` is the built-in one.
- `SettingsStore` gains `setSoundfont(path: string | null): Promise<void>`.
- `AudioController` gains:
  ```ts
  /** Loads into a new engine and swaps only on success. Resolves false if the file can't be used. */
  switchSoundfont(bytes: ArrayBuffer): Promise<boolean>
  ```
- `useAudioStore` gains `soundfontProblem: 'missing' | 'unreadable' | null`.
- `checkSoundfont(bytes: ArrayBuffer): string | null` in `audio/check-soundfont.ts`: why the file is refused, for the log, or null.

- [ ] **Step 1: Write the failing tests.**
  - `soundfont.test.ts`: a user file that's there → it, `builtIn: false`. A missing one → the built-in, `fellBack: 'missing'`. `{ builtIn: true }` → always the built-in.
  - `soundfont.test.ts`, bad files: a folder, a file over the limit, a text file and an empty file are refused without being read whole.
  - `check-soundfont.test.ts`: the bundled soundfont passes. Each of the three measured attacks is refused in under a second, and so are tables that point outside themselves, a second hidden `pdta`, an unsupported format, and the bundled file cut off at many places or with bytes changed (it's refused or passes, but never throws or hangs).
  - `settings.test.ts`: a missing soundfont stays in the settings file, and the view says `missing: true`.
  - `audio.test.ts`: a user file the engine rejects at startup → the built-in is loaded, `soundfontProblem` is `'unreadable'`, status is `ready`. `switchSoundfont` with a good file → the old engine is disposed, `keyRange` is the new one, and `soundfontProblem` clears. With a bad file → `false`, the old engine still plays, and the new one is disposed. A second switch while one is loading → the last chosen wins.
  - `playback.test.ts`: switching while playing stops at the current position, and Play then uses the new engine.
- [ ] **Step 2: Run them to verify they fail**, implement, and run again. Playback pauses before the old engine is disposed. A key held on the on-screen keyboard is let go.
- [ ] **Step 3: Commit** with `feat(audio): load a user's soundfont, falling back to the built-in piano`.

### Task 9: The Sound setting and the missing-soundfont notice

**Files:**
- Create: `features/settings/SoundSection.tsx`, `components/SoundfontNotice.tsx` (+ `.module.css`), `features/settings/choose-soundfont.ts` (+ test), `tests/e2e/soundfont.spec.ts`
- Modify: `features/settings/SettingsDialog.tsx`, `features/start/StartScreen.tsx`, `features/editor/EditorScreen.tsx`, `state/settings-store.ts` (+ test)

**Interfaces:**
- Consumes: `switchSoundfont`, the IPC calls from Task 8.
- Produces: `chooseSoundfont(): Promise<void>` and `useBuiltInSoundfont(): Promise<void>`. Choosing goes: dialog, load, and only then keep.

Text:
- Settings, a **Sound** section above Editing: "Soundfont" with the file's name, or "YDP Grand Piano (built-in)". Buttons **Choose…** and **Use built-in** (disabled when it's already in use). While loading, the name reads "Loading…". When missing: "{name} (not found)".
- Notice: "Your soundfont wasn't found. Using the built-in piano." or "Your soundfont couldn't be read. Using the built-in piano.", with **Choose…** and ✕.
- A chosen file that can't be used: "This soundfont couldn't be loaded." (native dialog).
- Dialog filters: "Soundfonts" (`sf2`, `sf3`) and "All files".

- [ ] **Step 1: Write the failing tests.**
  - `choose-soundfont.test.ts`: a file that loads → `soundfont:keep` is called. One that doesn't → the message, and `keep` isn't called. Cancel → nothing.
  - `soundfont.spec.ts`: choose a copy of the bundled soundfont under another name → Settings shows it, and it's still there after a relaunch. Delete the copy and relaunch → the notice shows on the start screen before any click. Use built-in → the notice is gone. Choose a text file → the message, and the name doesn't change.
- [ ] **Step 2: Run them to verify they fail**, then implement. The notice shows on the start screen and in the Editor, never in Showcase. A missing file is known at startup from `SettingsView`, an unreadable one once audio loads. ✕ hides it until the next start.
- [ ] **Step 3: Run** `pnpm test`, then `pnpm build && pnpm test:e2e tests/e2e/soundfont.spec.ts`. Expected: PASS.
- [ ] **Step 4: Commit** with `feat(settings): choose your own soundfont`.

### Task 10: Credits and third-party notices

**Files:**
- Create: `features/credits/credits.ts` (+ test), `features/credits/CreditsDialog.tsx` (+ `.module.css`), `tests/tooling/third-party.test.ts`, `resources/licenses/CC-BY-3.0.txt` (already added)
- Modify: `state/ui-store.ts`, `app/App.tsx`, `app/app-commands.ts`, `src/main/menu.ts` (+ test), `features/start/StartScreen.tsx`, `THIRD_PARTY_NOTICES.md`, `electron-builder.config.cjs`, `tests/tooling/builder-config.test.ts`, `tests/e2e/start.spec.ts`

**Interfaces:**
- Produces, in `credits.ts`:
  ```ts
  export type Credit = {
    name: string
    version?: string
    author: string
    license: string
    /** Source, changes and links, above the license text. */
    notes?: string
    text: string
  }
  export const APP_LICENSE_TEXT: string
  export const CREDITS: readonly Credit[]
  ```
  License texts are `?raw` imports of each package's own LICENSE file. Versions come from each package's `package.json`.
- `DialogId` gains `'credits'`. `help.credits` and `help.about` both open it, on every screen, and both join `WINDOWLESS_COMMANDS`.

**Entries:** YDP Grand Piano (CC BY 3.0), Manrope (OFL 1.1), React, React DOM, scheduler, Zustand, Immer, Zod, fflate and midi-file (MIT), spessasynth_lib, spessasynth_core and stb-vorbis (Apache-2.0), Electron (MIT).

- [ ] **Step 1: Write the failing tests.**
  - `third-party.test.ts` walks `dependencies` in `package.json` and theirs, adds `react`, `react-dom`, `scheduler` and `electron`, and checks that each has a `CREDITS` entry and a `THIRD_PARTY_NOTICES.md` entry with the installed version and the license from its `package.json`.
  - `credits.test.ts`: every entry has an author and license text. The soundfont's notes name roberto@zenvoid.org, FreePats, the source link, the license link and the SF3 conversion.
  - `builder-config.test.ts`: the CC BY text ships in `licenses/`. On macOS `node_modules/electron/dist/LICENSES.chromium.html` ships in `licenses/`; on Windows and Linux Electron already puts it beside the app.
  - `menu.test.ts`: both items work with no window open on macOS.
  - `start.spec.ts`: Credits in the footer → the dialog. Expand "YDP Grand Piano" → its text shows. Help › About opens the same dialog.
- [ ] **Step 2: Run them to verify they fail**, then implement.
  - The dialog is titled "Credits & Licenses" and shows the app name, "Version 0.1.0", "Licensed under GPL v3" (expandable) and a "Third-party software and sounds" list. Each row expands in place and scrolls inside the dialog.
  - Electron's notes read: "Includes Chromium and other open source software. Their licenses are in LICENSES.chromium.html, installed with the app."
  - The start screen footer becomes Settings · Credits · version.
- [ ] **Step 3: Complete `THIRD_PARTY_NOTICES.md`:** fill in Dependencies and remove the "comes with the credits screen" sentence.
- [ ] **Step 4: Run** the full check. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(credits): Credits & Licenses, with every third-party license`.
- [ ] **Step 6: Add this chunk's hand checks** to `docs/manual-testing.md`: choosing a real `.sf2` of 100 MB or more, the notice after moving it, and About in the macOS app menu.
- [ ] **Step 7: Chunk 3 report. STOP.** Ask before pushing. Ask the maintainer to try a soundfont of their own and to read the Credits entries closely, since attribution is a license requirement.

---

## Chunk 4: Installers, testing and release

### Task 11: Installers ready to test

**Files:**
- Create: `build/icon.png` (from the maintainer), `playwright.packaged.config.ts`, `tests/packaged/packaged.spec.ts`
- Modify: `electron-builder.config.cjs`, `tests/tooling/builder-config.test.ts`, `.github/workflows/ci.yml`, `THIRD_PARTY_NOTICES.md`, `docs/manual-testing.md`

- [ ] **Step 1: Add the icon.** electron-builder makes each OS's format from the one PNG. Test that `build/icon.png` exists and is square and at least 1024 px. Record its author in `THIRD_PARTY_NOTICES.md` if it isn't the maintainer's own.
- [ ] **Step 2: Write the packaged smoke test.** It launches the app from `dist/` (`win-unpacked`, `linux-unpacked`, or the `.app` for the runner's processor) with its own `--user-data-dir`, and checks:
  - a `.cmps` path on the command line opens in the Editor
  - placing a note loads the bundled soundfont (audio status `ready`, read from a `data-audio` attribute on the editor canvas host)
  - Credits opens and expands a license
  - the soundfont and license files are in the resources folder
- [ ] **Step 3: Run it in CI** after "Package unsigned installers" on all three OSes, with `pnpm exec playwright test -c playwright.packaged.config.ts`, under `xvfb-run -a` on Linux. (The installers' `retention-days` is already 30.)
- [ ] **Step 4: Review the menu bar.** On Windows in dark mode, look at the light line under the menu bar and take a screenshot. Add the Linux menu bar check to `docs/manual-testing.md`. Give the maintainer the choice of keeping the native menus or planning a change after the first version. Changing them isn't part of this slice.
- [ ] **Step 5: Turn `docs/manual-testing.md` into a release checklist.**
  - "How to test" and the macOS first-launch steps were done after chunk 1. Check that they still fit.
  - Mark each open item **Must** or **Later**. Must items are: installing and first launch, opening by double-click, saving and unsaved-work prompts, sound in the packaged app, playback in step, editing shortcuts as real key presses, Showcase full screen and a recorded video, MIDI import and export, and Credits. Everything else is Later.
  - Put the Must items first, for Linux, macOS and Windows, in an order one person can follow in about an hour. Merge duplicates from earlier slices, and don't drop any item.
- [ ] **Step 6: Commit** with `feat(package): an app icon`, `test(package): a smoke test of the packaged app` and `docs: the release checklist`.
- [ ] **Step 7: Report. STOP at the testing gate.** Ask before pushing. Once CI is green, give the maintainer the link to the installers and the checklist.

### Testing gate

**No work past this line until the gate is met.** The maintainer decides when it is.

| OS | Needed to pass |
|---|---|
| Linux | Every Must item checked on Fedora, by the maintainer or someone they ask. The `.rpm` and AppImage there, and the `.deb` on Ubuntu or Debian. |
| macOS | Every Must item checked by a volunteer with a Mac. **Or** the maintainer says in the conversation that macOS ships untested by hand, which D26 allows for an experimental build. The release notes then say so. |
| Windows | Every Must item checked on the maintainer's own machine, with the installed app. |

- An agent never ticks an item it wasn't told a person checked. Each tick records who, when and on what system.
- A Must item that fails goes to Task 12. A Later item that fails becomes a line in the release notes' known issues, or a fix if the maintainer wants one.
- Testing can start earlier. The installers from chunk 1 onward are on each CI run, so slice 3–6 items can be ticked while chunks 2 and 3 are being built.

### Task 12: Fixes from testing

**Files:** whatever each problem needs.

- [ ] **Step 1: List every failed item** with its OS and steps, and agree with the maintainer which ones block the release.
- [ ] **Step 2: Fix each blocking problem on its own,** using superpowers:systematic-debugging. First write a test that fails without the fix. For a Mac-only bug it must run in CI on macOS (D26). Where no test can reach it, say so in the commit.
- [ ] **Step 3: Run** the full check, ask before pushing, and give the testers new installers. Only the failed items and what the fix touches are tested again.
- [ ] **Step 4: Report. STOP** until the maintainer says the gate is met.

### Task 13: README, release notes and wrap-up

**Files:** Modify `README.md`, `docs/manual-testing.md`, `CLAUDE.md`

- [ ] **Step 1: Update the README** for approval:
  - The status note: "**Status:** first version. Write an arrangement, play it back, present it in Showcase, and import or export MIDI. macOS builds are experimental."
  - "Planned for the first version" becomes "Features".
  - A **Download** section: which file to pick for each OS, the Windows SmartScreen warning for unsigned apps, and the macOS "Open Anyway" steps.
- [ ] **Step 2: Update `CLAUDE.md`'s "Project status"** to say the first version is complete, for approval.
- [ ] **Step 3: Draft the release notes** in the chunk report, not as a file: what the app does, what was tested by hand on which systems, known issues, and that macOS is experimental.
- [ ] **Step 4: Run** the full check and the frame-rate test. Expected: PASS, with at most 1% of frames over 20 ms.
- [ ] **Step 5: Commit** with `docs: README and status for the first version`.
- [ ] **Step 6: Slice report. STOP.** Ask before pushing. Report CI on all three OSes, the gate's results, every string from the four chunks, and the README and `CLAUDE.md` changes. Ask to mark the pull request ready for review. The maintainer reviews and merges.
- [ ] **Step 7: The release itself is the maintainer's step.** After the merge, offer to prepare a GitHub Release from the installers built on `main`: the version number, the tag, the notes and the files. Create or publish nothing without a yes to exactly that.

**Slice 7 done:** a shippable first version, tested by people on the systems it claims to support.
