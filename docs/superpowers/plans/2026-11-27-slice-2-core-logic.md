# Slice 2: Core Logic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The complete, tested domain layer with no UI: project schema v1, loading/saving/migration, time math, key spelling, edit commands, undo/redo, grid snapping, the screen transform and hit-testing.

**Architecture:** The Zod schema and constants live in `src/shared/`. Everything else is pure TypeScript in `src/renderer/src/model/` (no React, no DOM, no audio, no MIDI) and in `src/renderer/src/render/` (transform, snapping, hit-testing, which may import `model/`). Edit commands are functions `(project, args, ctx) → CommandResult` built on Immer's `produceWithPatches`. One central history applies the patches.

**Tech Stack:** TypeScript (strict), Zod, Immer (patches), Vitest.

**Spec:** `ARCHITECTURE_SPEC.md` (§3 D2–D13, D16–D19, D23, D25, D27; §4; §5), `UI_SPEC.md` §13 (schema additions) and `CLAUDE.md`. Slice 1 must be complete.

## Global Constraints

- `PPQ = 480`. All stored time is integer ticks from 0 to `MAX_TICK = 2 ** 28 - 1` (the length cap, D7), note ends included. Seconds exist only as derived values.
- `PROJECT_FORMAT_ID = "compasillo-project"`, `CURRENT_SCHEMA_VERSION = 1`. Serialized files start with `format`, then `schemaVersion`.
- Layouts: `61` → MIDI 36–96, `88` → 21–108 (default), `128` → 0–127.
- Velocity 1–127, new-note default 80.
- Tempo: quarter notes per minute, 10–400, two decimal places. First change at tick 0. May sit at any tick.
- Meter: denominator ∈ {2, 4, 8, 16}. Numerator 1–31 without groups. With groups: 2–8 groups, each 1–31, numerator = sum (max 248). First change at tick 0. Every change at a measure start.
- Compound: no groups, numerator a multiple of 3 and > 3, denominator 8 or 16 → beats of three units.
- Key: `{ tonic, mode }`, with mode `major|minor` and tonic from the 15 conventional names per mode (7 flats to 7 sharps). Stored in ASCII (`F#`, `Bb`), shown with ♯/♭. First change at tick 0 (default C major). Every change at a measure start. Keys only affect spelling.
- Within a track, same-pitch notes never overlap. **Edits that would overlap are refused as a whole** and return the conflicting notes. Only file repair (and, in slice 7, MIDI import) trims.
- Notes and markers keep their ticks when meters change. Meter/key markers left off a measure start move to the next measure start, in the same command.
- One command = one undo step. Selection before and after is stored per step. Selection-only changes never create steps. Empty patches are never recorded.
- No `finger` field. No split point stored anywhere.
- IDs: `crypto.randomUUID()` in the app, wrapped as `randomId` in `src/renderer/src/state/ids.ts`, outside `model/`: the model's ES2023-only tsconfig has no `crypto` global, and D17 already passes the generator in. Commands receive `newId` through `ctx`.
- `model/` imports only `@shared/*`, `zod`, `immer` and itself. Its tsconfig has no DOM lib.
- No new dependencies.
- Named exports only. No `any`.

## Review Focus

1. **Hostile or damaged `.cmps` files**: empty file, a JSON array, `NaN` or `1e400` ticks, fractional ticks, negative durations, duplicate IDs across tracks, a meter with groups that don't sum to the numerator. Each must return a typed load error, never throw. Pinned in Task 6.
2. **Floating-point drift in tempo math**: `secondsToTick(tickToSeconds(t))` must round back to exactly `t` for awkward tempos like 120.33 and 37.5 across several tempo changes. Pinned in Task 3.
3. **Boundary edits**: moving a note to a negative tick or past the layout edge, or resizing it below 1 tick, is refused, not clamped. Pinned in Task 7.
4. **Meter edits that collide markers**: re-barring that pushes a marker onto a tick where another marker of the same type already sits. The whole edit is refused with `marker-collision` (D11); no marker is dropped. Removing the tick-0 marker is refused. Pinned in Task 8.
5. **Undo restoring a selection that names notes which no longer exist**: restored selections are filtered to existing IDs. Pinned in Task 9.

---

### Task 1: Schema v1, model types, IDs and new projects

**Files:**
- Modify: `src/shared/constants.ts`
- Create: `src/shared/project-schema.ts`, `src/shared/project-schema.test.ts`
- Create: `src/renderer/src/model/types.ts`, `src/renderer/src/model/ids.ts`, `src/renderer/src/model/factory.ts`, `src/renderer/src/model/factory.test.ts`
- Create: `src/renderer/src/state/ids.ts` (the app's `randomId`; type-checked by `tsconfig.web.json`, which has the DOM lib)

**Interfaces:**
- Produces, in `@shared/constants`:
  - `CURRENT_SCHEMA_VERSION = 1`
  - `LAYOUT_RANGES: Record<61 | 88 | 128, { low: number; high: number }>`
  - `METER_DENOMINATORS = [2, 4, 8, 16] as const`
  - `LIMITS = { velocity: [1,127], bpm: [10,400], numerator: [1,31], groupCount: [2,8], groupSize: [1,31], fallSeconds: [1,10] } as const`
  - `DEFAULT_VELOCITY = 80`
- Produces, in `@shared/project-schema`: `projectSchemaV1` (Zod), plus the exported sub-schemas `noteSchema`, `trackSchema`, `tempoChangeSchema`, `meterSchema`, `meterChangeSchema`, `keySchema`, `keyChangeSchema`, `showcaseSchema`, and `TONICS: { major: readonly string[]; minor: readonly string[] }` (ASCII).
- Produces, in `model/types.ts` (inferred from the schemas): `Project`, `Track`, `Note`, `Hand = 'left' | 'right' | null`, `TempoChange`, `Meter`, `MeterChange`, `Key`, `KeyChange`, `Layout = 61 | 88 | 128`, `ShowcaseSettings`, and `NewNote = Omit<Note, 'id'>`.
- `ShowcaseSettings = { titleCard: boolean; noteNames: boolean; guideLines: boolean; handBars: boolean; effect: 'none' | 'keyGlow'; background: string; fallSeconds: number }`. `background` is a preset ID. `@shared/constants` exports `BACKGROUND_PRESETS = ['midnight', 'solid', 'dusk', 'deepSea', 'ember'] as const` and `DEFAULT_BACKGROUND = 'midnight'`. The schema accepts any non-empty string, so a file from a later version with a new preset still opens; the renderer draws unknown IDs as Midnight (`UI_SPEC.md` §13 item 1).
- `Track` gains optional `handColors?: { left?: string; right?: string; unassigned?: string }`, each matching `/^#[0-9a-f]{6}$/` (lowercase, normalized by the command that sets it). A missing color means the app default. `@shared/constants` exports `HEX_COLOR = /^#[0-9a-f]{6}$/`.
- Produces, in `model/ids.ts`: `type IdGenerator = () => string` and `sequentialIds(prefix: string): IdGenerator` (yields `prefix1`, `prefix2`, …, for tests).
- Produces, in `state/ids.ts`: `randomId: IdGenerator`, calling `crypto.randomUUID()`. Slice 3 imports it from here.
- Produces, in `model/factory.ts`: `createProject(options: NewProjectOptions, newId: IdGenerator): Project`, where `NewProjectOptions = { title?: string; composer?: string; arranger?: string; layout?: Layout; meter?: Meter; bpm?: number; key?: Key }`.

The schema validates shape and local rules only: types, ranges, integer ticks, two-decimal BPM, group sums, first marker at tick 0, strictly increasing marker ticks, non-empty title. Rules that need time math or the whole project (layout range, measure starts, unique IDs, overlaps) belong to Task 5.

- [ ] **Step 1: Write the failing tests.**
  - `project-schema.test.ts`:
    - a minimal valid project parses
    - `meterSchema` rejects `{numerator: 32, denominator: 4}`, accepts `{numerator: 33, denominator: 8, groups: [12, 11, 10]}`, rejects groups `[3, 3]` with numerator 7, rejects groups `[8]` (fewer than 2), rejects denominator 32
    - `tempoChangeSchema` rejects bpm `9.99` and `120.333`, accepts `120.33` and `400`
    - `noteSchema` rejects `startTick: 1.5`, `durationTicks: 0` and `velocity: 0`
    - a project whose first tempo change isn't at tick 0 is rejected
    - `keyChangeSchema` rejects `{tonic: 'D#', mode: 'major'}` and accepts `{tonic: 'D#', mode: 'minor'}`
    - a project containing `finger` on a note is rejected (strict objects)
    - `showcaseSchema` accepts `background: 'deepSea'` and `background: 'aurora'` (unknown IDs load), rejects `background: ''` and the old shape `{ kind: 'solid' }`
    - `trackSchema` accepts `handColors: { left: '#f4a259' }` and `{}`, rejects `{ left: 'orange' }`, `{ left: '#F4A259' }` (uppercase is normalized before storing, never stored) and `{ thumb: '#000000' }`
  - `factory.test.ts`: `createProject({}, sequentialIds('id'))` equals:
    ```ts
    {
      format: 'compasillo-project', schemaVersion: 1, title: 'Untitled', layout: 88,
      tempoChanges: [{ tick: 0, bpm: 120 }],
      meterChanges: [{ tick: 0, numerator: 4, denominator: 4 }],
      keyChanges: [{ tick: 0, tonic: 'C', mode: 'major' }],
      tracks: [{ id: 'id1', name: 'Piano', notes: [] }],
      showcase: { titleCard: false, noteNames: false, guideLines: true, handBars: false,
                  effect: 'none', background: 'midnight', fallSeconds: 3 },
    }
    ```
    Also, `projectSchemaV1.parse(createProject(...))` succeeds, and `createProject({ title: '   ' }, …)` yields `'Untitled'`. Defaults of 120 BPM, 4/4 and C major are plan calls; the new-project dialog overrides them.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/shared/project-schema.test.ts src/renderer/src/model/factory.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 3: Implement the constants, schema, types, IDs and factory.**
  Use `z.strictObject` everywhere, so unknown fields such as `finger` are rejected. `composer` and `arranger` are optional (`exactOptionalPropertyTypes`).

- [ ] **Step 4: Run the tests to verify they pass.**
  Run: same command as Step 2. Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/shared src/renderer/src/model src/renderer/src/state/ids.ts
  git commit -m "feat(model): project schema v1, types, ids and project factory"
  ```

---

### Task 2: Meter math

**Files:**
- Create: `src/renderer/src/model/time/meter.ts`, `src/renderer/src/model/time/meter.test.ts`

**Interfaces:**
- Consumes: `Meter`, `MeterChange` (Task 1).
- Produces:
  - `unitTicks(denominator: 2 | 4 | 8 | 16): number`: `PPQ * 4 / denominator`
  - `measureLengthTicks(meter: Meter): number`
  - `beatLengthsTicks(meter: Meter): number[]`
  - `isCompound(meter: Meter): boolean`
  - `measureStartsInRange(meters: readonly MeterChange[], fromTick: number, toTick: number): number[]` (from inclusive, to exclusive)
  - `isMeasureStart(meters: readonly MeterChange[], tick: number): boolean`
  - `nextMeasureStartAtOrAfter(meters: readonly MeterChange[], tick: number): number`
  - `positionAt(meters: readonly MeterChange[], tick: number): { measure: number; beat: number; tickInBeat: number; measureStartTick: number }`, 1-based measure and beat. Throws `RangeError` for `tick < 0`.
  - `tempoInBeatUnits(bpm: number, meter: Meter): { unitTicks: number; perMinute: number }`. The unit is the beat when all beats are equal length **and** that length is a plain or dotted note value (1920, 1440, 960, 720, 480, 360, 240 or 120 ticks). Otherwise it's the denominator's note, so equal beats of 5 eighths (5+5/8) show in eighths. `perMinute` is rounded to 2 decimals.
- All functions assume `meters` is sorted, with `meters[0].tick === 0`, as the schema guarantees.

- [ ] **Step 1: Write the failing tests.**
  - `beatLengthsTicks`:
    - `4/4` → `[480, 480, 480, 480]`
    - `6/8` → `[720, 720]`
    - `3+3+2/8` → `[720, 720, 480]`
    - `3+3+5/4` → `[1440, 1440, 2400]`
    - `7/8` → seven `240`s
    - `3/8` → `[240, 240, 240]` (not compound)
    - `12/16` → `[360, 360, 360, 360]`
    - `2/2` → `[960, 960]`
  - `measureLengthTicks`: `5/8` → `1200`. `33/8` with groups `[12, 11, 10]` → `7920`.
  - With `meters = [{tick: 0, 4/4}, {tick: 3840, 3/4}]`:
    - `measureStartsInRange(meters, 0, 6000)` → `[0, 1920, 3840, 5280]`
    - `positionAt(meters, 4000)` → `{ measure: 3, beat: 1, tickInBeat: 160, measureStartTick: 3840 }`
    - `nextMeasureStartAtOrAfter(meters, 3841)` → `5280`
    - `isMeasureStart(meters, 5280)` → `true`, and for `5281` → `false`
  - `tempoInBeatUnits`:
    - `(90, 6/8)` → `{ unitTicks: 720, perMinute: 60 }`
    - `(120, 3+3+2/8)` → `{ unitTicks: 240, perMinute: 240 }`
    - `(120, 4/4)` → `{ unitTicks: 480, perMinute: 120 }`
    - `(120, 5+5/8)` → `{ unitTicks: 240, perMinute: 240 }`
    - `(120, 3+3/4)` → `{ unitTicks: 1440, perMinute: 40 }`
  - `positionAt(meters, -1)` throws `RangeError`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/renderer/src/model/time/meter.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `meter.ts`.**
  Walk the meter changes segment by segment. Within a segment, measures are equal length, so measure indexes come from division, not looping tick by tick. A 248-numerator meter over thousands of measures must stay fast.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model/time
  git commit -m "feat(model): meter, measure and beat math"
  ```

---

### Task 3: Tempo math

**Files:**
- Create: `src/renderer/src/model/time/tempo.ts`, `src/renderer/src/model/time/tempo.test.ts`

**Interfaces:**
- Consumes: `TempoChange` (Task 1).
- Produces:
  - `tickToSeconds(tempos: readonly TempoChange[], tick: number): number`. Negative ticks extrapolate at the opening tempo, for the slice 6 lead-in.
  - `secondsToTick(tempos: readonly TempoChange[], seconds: number): number`, returning a fractional tick
  - `microsPerQuarter(bpm: number): number`: `Math.round(60_000_000 / bpm)`
  - `roundBpm(bpm: number): number`, to 2 decimals

- [ ] **Step 1: Write the failing tests.**
  With `tempos = [{0, 120}, {1920, 60}]`:
  - `tickToSeconds(tempos, 1920)` → `2`
  - `tickToSeconds(tempos, 2400)` → `3`
  - `secondsToTick(tempos, 3)` → `2400`
  - `tickToSeconds(tempos, -480)` → `-0.5`
  - `microsPerQuarter(120)` → `500000`, and `microsPerQuarter(120.33)` → `498629`
  - **Drift (Review Focus 2):** with `[{0, 120.33}, {700, 37.5}, {5000, 399.99}, {9001, 10}]`, for every `t` in `0..12000` step 7, `Math.round(secondsToTick(tempos, tickToSeconds(tempos, t)))` equals `t`, and the raw value is within `1e-6`.

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement `tempo.ts`.**
  Accumulate seconds per segment as `deltaTicks * 60 / (bpm * PPQ)`. Find the segment by binary search on `tick` (and on cumulative seconds for the reverse). Precompute nothing globally: callers pass the tempo array.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model/time
  git commit -m "feat(model): tick and seconds conversion across tempo changes"
  ```

---

### Task 4: Key signatures and note spelling

**Files:**
- Create: `src/renderer/src/model/keys.ts`, `src/renderer/src/model/keys.test.ts`

**Interfaces:**
- Consumes: `Key`, `TONICS` (Task 1).
- Produces:
  - `keySignature(key: Key): number`, from −7 (seven flats) to +7 (seven sharps)
  - `spellPitch(pitch: number, key: Key): string`: a letter plus an optional `♯` or `♭`, no octave
  - `displayTonic(tonic: string): string`: ASCII to ♯/♭, e.g. `'F#'` → `'F♯'`

**Spelling algorithm** (D27):
1. Build the key's seven diatonic names from its signature: sharps are added in the order F C G D A E B, flats in the order B E A D G C F. Notes in the key use these names (so `E♯` in F♯ major, `C♭` in G♭ major).
2. Every other pitch class uses the chromatic set for the key's direction: `C C♯ D D♯ E F F♯ G G♯ A A♯ B` when the signature is > 0, and `C D♭ D E♭ E F G♭ G A♭ A B♭ B` when it's < 0.
3. Signature 0 uses a fixed table (plan call, the "common choices" from D27):
   - C major: `C♯ E♭ F♯ A♭ B♭`
   - A minor: `C♯ E♭ F♯ G♯ B♭`
4. Minor keys (added after review, D27): the note a semitone below the tonic is the key's 7th raised by one (C♯ in D minor, E♯ in F♯ minor), unless that would need a double sharp (G♯, D♯, A♯ minor), in which case steps 1–3 apply.

No double sharps or flats can come out of this.

- [ ] **Step 1: Write the failing tests.**
  - `keySignature`: C major → 0, G major → 1, F major → −1, C♯ major → 7, C♭ major → −7, A minor → 0, E♭ minor → −6, A♯ minor → 7
  - `spellPitch`:
    - `(66, G major)` → `'F♯'`, `(65, G major)` → `'F'`
    - `(63, E♭ major)` → `'E♭'`
    - `(61, D major)` → `'C♯'`
    - `(61, F major)` → `'D♭'`
    - `(70, C major)` → `'B♭'`, `(68, C major)` → `'A♭'`
    - `(68, A minor)` → `'G♯'`
    - `(65, F♯ major)` → `'E♯'`
    - `(71, G♭ major)` → `'C♭'`
    - `(60, C♯ minor)` → `'B♯'` (the leading tone, step 4)
  - **Property:** for every tonic and mode in `TONICS` and every pitch 0–127, the result matches `/^[A-G][♯♭]?$/`.
  - `displayTonic('Bb')` → `'B♭'`

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement `keys.ts`.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model/keys.ts src/renderer/src/model/keys.test.ts
  git commit -m "feat(model): key signatures and note-name spelling"
  ```

---

### Task 5: Invariants, overlap detection and repair

**Files:**
- Create: `src/renderer/src/model/overlap.ts`, `src/renderer/src/model/validate.ts`
- Create: `src/renderer/src/model/overlap.test.ts`, `src/renderer/src/model/validate.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces, in `overlap.ts`:
  - `findOverlaps(notes: readonly Note[]): Array<{ earlierId: string; laterId: string }>`. Same pitch, and `earlier.startTick + earlier.durationTicks > later.startTick`. On equal starts, "earlier" is the shorter one, and on equal length, the later in array order.
  - `overlapsWith(existing: readonly Note[], candidates: readonly NewNote[] | readonly Note[]): { noteIds: string[]; candidateIndexes: number[] }`: which existing notes and which candidates collide. Candidates are checked against each other too. Existing notes whose IDs appear among the candidates (moved notes) are excluded from `existing`.
  - `repairOverlaps(project: Project): { project: Project; repairs: OverlapRepair[] }`, where `OverlapRepair = { trackId: string; noteId: string; kind: 'trimmed' | 'removed'; oldDurationTicks: number; newDurationTicks: number | null }`. The earlier note is trimmed to end at the later one's start, and becomes `removed` when that would leave 0 ticks.
- Produces, in `validate.ts`: `checkInvariants(project: Project): InvariantViolation[]`, where `InvariantViolation = { invariant: 'pitch-in-layout' | 'marker-on-measure-start' | 'unique-note-ids' | 'unique-track-ids'; detail: string }`. Overlaps aren't reported here.

- [ ] **Step 1: Write the failing tests.**
  - `findOverlaps`:
    - C4 `[0, 480)` and C4 `[240, 480)` → one pair
    - C4 `[0, 480)` and C4 `[480, 960)` → none (touching is fine)
    - C4 and D4 overlapping in time → none
  - `repairOverlaps`:
    - the first case → earlier note trimmed to 240, kind `'trimmed'`
    - equal starts with durations 480 and 240 → the 240 note is `'removed'`, and the 480 note survives
    - a note covering three later notes ends up trimmed to the first one's start
  - `overlapsWith`: moving note `a` onto note `b` reports `noteIds: ['b']`. Two new notes colliding with each other report both indexes.
  - `checkInvariants`:
    - pitch 20 in layout 88 → `pitch-in-layout`
    - a meter change at tick 1000 under 4/4 → `marker-on-measure-start`
    - the same rule for a key change
    - duplicate note IDs across two tracks → `unique-note-ids`
    - a valid factory project → `[]`

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement both modules.**
  Group notes by pitch and sort by start once: O(n log n), not pairwise.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model
  git commit -m "feat(model): invariants, overlap detection and repair"
  ```

---

### Task 6: Loading, saving and the migration framework

**Files:**
- Create: `src/renderer/src/model/persistence.ts`, `src/renderer/src/model/migrations.ts`, `src/renderer/src/model/persistence.test.ts`
- Create: `tests/fixtures/projects/basic-v1.cmps`, `overlapping-v1.cmps`, `wrong-format.json`, `newer-version.cmps`
- Create: `tests/model/persistence-fixtures.test.ts`
- Modify: `vitest.config.mts` (add `tests/model/**/*.test.ts` to `include`)

**Where the tests go:** `model/` can't read files: ESLint bans Node imports there, and its tsconfig has no Node types. So the tests split:
- `model/persistence.test.ts` holds everything that works on strings built in the test: hostile input, the migration framework, the round trip.
- `tests/model/persistence-fixtures.test.ts` reads the fixture files with `node:fs` and passes their text to `loadProject`. It's type-checked and linted through `tsconfig.tooling.json`, which already covers `tests/**`.

**Interfaces:**
- Consumes: Tasks 1, 5.
- Produces, in `migrations.ts`:
  - `type Migration = (raw: Record<string, unknown>) => Record<string, unknown>`, keyed by the version it upgrades *from*
  - `MIGRATIONS: ReadonlyMap<number, Migration>`, empty in v1
  - `migrate(raw: Record<string, unknown>, from: number, table: ReadonlyMap<number, Migration>, to: number): Record<string, unknown>`. Throws `MissingMigrationError` on a gap.
- Produces, in `persistence.ts`:
  - `loadProject(text: string, table?: ReadonlyMap<number, Migration>): LoadResult`
  - `serializeProject(project: Project): string`
  - `LoadResult = { ok: true; project: Project; repairs: OverlapRepair[]; needsSave: boolean } | { ok: false; error: { code: LoadErrorCode; details: string[] } }`
  - `LoadErrorCode = 'not-json' | 'wrong-format' | 'newer-version' | 'invalid' | 'broken-invariant'`
  - The UI maps codes to wording later (UI spec). `needsSave` is true when repairs happened or a migration ran.
- `serializeProject` writes 2-space JSON with LF and a trailing newline. It serializes `projectSchemaV1.parse(project)`, not the object it was given: Zod's output follows the schema's key order at every level (`format`, `schemaVersion` first), so the same project always gives the same bytes however it was built.

Load order: parse JSON (else `not-json`) → must be a plain object with `format === PROJECT_FORMAT_ID` (else `wrong-format`, even if it has a `.cmps` name) → `schemaVersion` an integer ≥ 1, and > current → `newer-version` → migrate → `projectSchemaV1.safeParse` (else `invalid`, details from Zod issues) → `checkInvariants` (else `broken-invariant`) → `repairOverlaps`. **`loadProject` never throws.**

- [ ] **Step 1: Create the fixtures.**
  - `basic-v1.cmps`: a factory project titled "Fixture", with tempo changes `[0: 96, 7680: 132.5]`, meters `[0: 4/4, 7680: 3+3+2/8]`, keys `[0: G major, 7680: E♭ major]`, and six notes across both hands including one unassigned. Write it with `serializeProject` (a one-off script or a test helper) and commit the text.
  - `overlapping-v1.cmps`: one track with C4 `[0, 960)` and C4 `[480, 960)`.
  - `wrong-format.json`: `{ "format": "something-else", "schemaVersion": 1 }`, written the way Prettier formats it, since CI runs `prettier --check .` and `.json` is a Prettier file type (`.cmps` is not).
  - `newer-version.cmps`: `basic-v1` with `schemaVersion: 2`.

- [ ] **Step 2: Write the failing tests.**
  - In `tests/model/persistence-fixtures.test.ts`:
    - `basic-v1` loads with `ok: true`, `repairs: []`, `needsSave: false`. `serializeProject(result.project)` equals the fixture text byte for byte.
    - `overlapping-v1` loads with one `'trimmed'` repair (to 480) and `needsSave: true`.
    - `wrong-format.json` → `wrong-format`. The same content with a `.cmps` name is irrelevant: only content counts.
    - `newer-version` → `newer-version`.
  - In `model/persistence.test.ts`, the "base project" is built in the test: `createProject` plus two notes, a meter change with groups, and a second track only where a case needs it.
    - `serializeProject` gives identical text for two copies of a project whose objects were built with keys in different orders.
  - **Hostile input (Review Focus 1):** each of these returns `ok: false` with the stated code and doesn't throw:
    - `''` → `not-json`
    - `'[]'` → `wrong-format`
    - `'null'` → `wrong-format`
    - the base project with `startTick: 1.5` → `invalid`
    - the base project with `durationTicks: -5` → `invalid`
    - the base project with `1e400` in a tick (JSON parses to `Infinity`) → `invalid`
    - the base project with groups `[3,3]` and numerator 7 → `invalid`
    - two tracks sharing a note ID → `broken-invariant`
    - pitch 10 in layout 88 → `broken-invariant`
  - **Migration framework:** with `table = new Map([[1, (r) => ({ ...r, schemaVersion: 2, extra: true })]])`, `migrate(raw, 1, table, 2)` adds `extra`. `migrate(raw, 1, new Map(), 2)` throws `MissingMigrationError`. Real schema changes later add a migration plus an old-version fixture (`CLAUDE.md`).
  - **Round trip:** `createProject` → `serializeProject` → `loadProject` returns a project deep-equal to the original.

- [ ] **Step 3: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 4: Implement `migrations.ts` and `persistence.ts`.**

- [ ] **Step 5: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 6: Commit.**
  ```bash
  git add src/renderer/src/model tests/fixtures tests/model vitest.config.mts
  git commit -m "feat(model): load, save and migration framework with fixtures"
  ```

---

### Task 7: Note, hand and clipboard commands

**Files:**
- Create: `src/renderer/src/model/commands/types.ts`, `notes.ts`, `hands.ts`, `clipboard.ts`, `src/renderer/src/model/immer.ts`
- Create: `src/renderer/src/model/commands/notes.test.ts`, `hands.test.ts`, `clipboard.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 5 (`overlapsWith`).
- Produces, in `commands/types.ts`:
  ```ts
  type CommandContext = { newId: IdGenerator }
  type CommandResult =
    | { ok: true; project: Project; patches: Patch[]; inversePatches: Patch[]; createdIds: string[] }
    | { ok: false; reason: 'overlap' | 'out-of-range'; noteIds: string[]; newNoteIndexes: number[] }
    | { ok: false; reason: 'invalid'; detail: string }
    | { ok: false; reason: 'not-measure-start'; tick: number }
    | { ok: false; reason: 'marker-collision'; markers: Array<{ type: 'meter' | 'key'; fromTick: number; toTick: number }> }
  type Command<A> = (project: Project, args: A, ctx: CommandContext) => CommandResult
  ```
  `model/immer.ts` calls `enablePatches()` once. Every command module imports it.
- Produces the commands (each a `Command<A>`):
  - `addNotes({ trackId, notes: NewNote[] })`: new IDs come from `ctx.newId` and are returned in `createdIds`
  - `deleteNotes({ noteIds })`
  - `moveNotes({ noteIds, deltaTick, deltaPitch })`
  - `resizeNotes({ noteIds, edge: 'start' | 'end', deltaTick })`
  - `setVelocity({ noteIds, velocity })`
  - `assignHand({ noteIds, hand: Hand })`
  - `splitByPitch({ noteIds, pitch })`: below `pitch` → `'left'`, otherwise `'right'`
  - `pasteNotes({ trackId, clipboard: ClipboardNote[], atTick })`
- Produces the helper `copyNotes(project: Project, noteIds: readonly string[]): ClipboardNote[]`, where `ClipboardNote = { offsetTick: number; pitch: number; durationTicks: number; velocity: number; hand: Hand }` and offsets are relative to the earliest selected start.
- Refusal rules, checked before any change, with nothing changed on refusal:
  - `startTick < 0`, `durationTicks < 1`, a velocity outside 1–127, or an unknown `trackId` → `invalid`
  - a pitch outside the layout → `out-of-range`, listing the offending note IDs or new-note indexes
  - any same-pitch overlap within the track → `overlap`, listing the existing notes hit and the moved note IDs or new-note indexes
- Unknown `noteIds` → `invalid`. An empty `noteIds` → `ok` with no patches.

- [ ] **Step 1: Write the failing tests.**
  Use `createProject({}, sequentialIds('t'))` plus `sequentialIds('n')` for notes.
  - `addNotes` then `deleteNotes` round trip.
  - `applyPatches(result.project, result.inversePatches)` equals the original, for every command.
  - **Boundary edits (Review Focus 3):**
    - moving by `deltaTick: -1` from tick 0 → `invalid`, with the project unchanged (same reference)
    - moving pitch 108 up by 1 in layout 88 → `out-of-range`
    - resizing a 30-tick note by `-30` at the `'end'` edge → `invalid`
    - resizing `'start'` by `+30` on a 30-tick note → `invalid`
  - **Overlap rejection:**
    - adding C4 `[240, 720)` next to an existing C4 `[0, 480)` → `{ ok: false, reason: 'overlap', noteIds: [existingId], newNoteIndexes: [0] }`
    - moving a group of 3 where one collides → refused as a whole, with no note moved
    - pasting onto a held note → refused
  - `splitByPitch({ pitch: 60 })` on pitches 59, 60, 72 → `left`, `right`, `right`.
  - `copyNotes` then `pasteNotes` at tick 1920 creates notes with fresh IDs at `1920 + offsetTick`, with pitches unchanged.

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement the commands.**
  Validate first with `overlapsWith` against the post-edit positions. Only then call `produceWithPatches`.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model
  git commit -m "feat(model): note, hand and clipboard edit commands with overlap rejection"
  ```

---

### Task 8: Marker and project commands

**Files:**
- Create: `src/renderer/src/model/commands/markers.ts`, `src/renderer/src/model/commands/project.ts`
- Create: `src/renderer/src/model/commands/markers.test.ts`, `src/renderer/src/model/commands/project.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 7 (`Command`, `CommandResult`).
- Produces (each a `Command<A>`; markers are identified by `tick`, which is unique per marker type):
  - `addTempoChange({ tick, bpm })`, `changeTempoChange({ tick, bpm })`, `removeTempoChange({ tick })`
  - `addMeterChange({ tick, meter })`, `changeMeterChange({ tick, meter })`, `removeMeterChange({ tick })`
  - `addKeyChange({ tick, key })`, `changeKeyChange({ tick, key })`, `removeKeyChange({ tick })`
  - `setLayout({ layout })`, `setMetadata({ title?, composer?, arranger? })`, `setShowcase(partial: Partial<ShowcaseSettings>)`
  - `setHandColor({ trackId, hand: 'left' | 'right' | 'unassigned', color: string | null })`: `null` removes the override (back to default); a color is lowercased, then must match `HEX_COLOR`, else `invalid`. Removing the last override removes `handColors` entirely.
- Rules:
  - The BPM is passed through `roundBpm`, and 10–400 is enforced.
  - Tempo ticks may be any integer ≥ 0.
  - Meter and key ticks must be measure starts under the meters *before* them → otherwise `not-measure-start`.
  - Adding at an occupied tick, removing a tick-0 marker, or changing a missing one → `invalid`.
  - **Re-barring:** after any meter add, change or remove, walk the later meter markers, then the key markers, in tick order. Each one not on a measure start moves to `nextMeasureStartAtOrAfter`, and later meter markers are judged against the meters as already moved. If, after all moves, two markers of the same type share a tick (a moved marker landing on one that stayed, or two moved markers landing on the same tick), the whole command is refused with `marker-collision`, listing every moved marker involved (D11: no marker is ever dropped): nothing changes and no patches are produced. Otherwise it all happens in the same patches.
  - `setLayout` refuses with `out-of-range` and every note ID outside the new range.
  - `setMetadata` refuses an empty or whitespace title with `invalid`. An empty composer or arranger removes the field.
  - `setShowcase` validates against `showcaseSchema`.

- [ ] **Step 1: Write the failing tests.**
  - **Re-bar (spec D11, Review Focus 4):** start with meters `[0: 4/4, 3840: 3/4]` and key `[0: C, 5280: D]`. `changeMeterChange({ tick: 0, meter: 3/4 })` gives meters `[0: 3/4, 4320: 3/4]` and keys `[0: C, 5760: D]`. Every note keeps its tick.
  - **Collision:** with meters `[0: 4/4, 1920: 3/4, 3360: 4/4]`, removing the marker at 1920 makes 3360 a non-measure start, so it moves to 3840. That one has no collision and succeeds.
  - **Refused collision:** meters `[0: 4/4, 1920: 2/4]`, keys `[0: C, 2880: G, 3840: D]` (2880 and 3840 are measure starts under 2/4). `changeMeterChange({ tick: 1920, meter: 4/4 })` would move G from 2880 to 3840, where D is, so it returns `{ ok: false, reason: 'marker-collision', markers: [{ type: 'key', fromTick: 2880, toTick: 3840 }] }` and the project is unchanged.
  - **Two moved markers converging:** meters `[0: 4/4, 1920: 1/4]`, keys `[0: C, 2400: G, 2880: D]` (both measure starts under 1/4). `changeMeterChange({ tick: 1920, meter: 4/4 })` would move both G and D to 3840, so it's refused with `markers: [{ type: 'key', fromTick: 2400, toTick: 3840 }, { type: 'key', fromTick: 2880, toTick: 3840 }]`.
  - `removeMeterChange({ tick: 0 })` → `invalid`.
  - `addMeterChange({ tick: 1000, … })` under 4/4 → `{ ok: false, reason: 'not-measure-start', tick: 1000 }`.
  - `addTempoChange({ tick: 1000, bpm: 90.456 })` stores `90.46` at tick 1000.
  - `setLayout({ layout: 61 })` with a note at pitch 30 → `out-of-range` naming that note. With all notes in range → ok.
  - `setMetadata({ title: '  ' })` → `invalid`.
  - `setHandColor({ hand: 'left', color: '#F4A259' })` stores `'#f4a259'`; `color: 'red'` → `invalid`; then `color: null` leaves the track with no `handColors` field.
  - Every successful command: applying its inverse patches restores the original.

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement `markers.ts` and `project.ts`.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model/commands
  git commit -m "feat(model): tempo, meter, key and project commands with re-barring"
  ```

---

### Task 9: Undo/redo history

**Files:**
- Create: `src/renderer/src/model/history.ts`, `src/renderer/src/model/history.test.ts`

**Interfaces:**
- Consumes: `CommandResult` (Task 7).
- Produces:
  ```ts
  type Selection = readonly string[]
  type HistoryEntry = { patches: Patch[]; inversePatches: Patch[]; selectionBefore: Selection; selectionAfter: Selection }
  type History = { past: readonly HistoryEntry[]; future: readonly HistoryEntry[] }
  emptyHistory(): History
  record(history: History, entry: HistoryEntry): History   // clears future; ignores entries with no patches
  undo(history: History, project: Project): { history: History; project: Project; selection: Selection } | null
  redo(history: History, project: Project): { history: History; project: Project; selection: Selection } | null
  canUndo(history: History): boolean
  canRedo(history: History): boolean
  ```
- Restored selections are filtered to note IDs that exist in the resulting project.

- [ ] **Step 1: Write the failing tests.**
  - add → record → undo: the project equals the original, and the selection equals `selectionBefore`. Redo: the project equals the post-add state, and the selection equals `selectionAfter`.
  - Recording after an undo clears `future`.
  - Recording an entry with `patches: []` returns the same `History` reference.
  - **Review Focus 5:** select `[a, b]`, delete `b` (`selectionAfter: [a]`), then undo. The selection is `[a, b]`, and `b` exists. Then build a case where the restored selection names a note that doesn't exist, and assert it's filtered out.
  - `undo(emptyHistory(), p)` → `null`.

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement `history.ts` with Immer's `applyPatches`.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model/history.ts src/renderer/src/model/history.test.ts
  git commit -m "feat(model): central undo/redo history with selection"
  ```

---

### Task 10: Grid values and snapping

**Files:**
- Create: `src/renderer/src/model/grid.ts`, `src/renderer/src/render/snapping.ts`, `src/renderer/src/render/snapping.test.ts`

**Interfaces:**
- Consumes: Task 2 (`measureStartsInRange`, `nextMeasureStartAtOrAfter`, `positionAt`).
- Produces, in `model/grid.ts`:
  - `GridId = 'whole' | 'half' | 'half-triplet' | 'quarter' | 'quarter-triplet' | 'eighth' | 'eighth-triplet' | '16th' | '16th-triplet' | '32nd' | '32nd-triplet' | '64th' | '64th-triplet'`
  - `GRID_TICKS: Record<GridId, number>` = whole 1920, half 960, half-triplet 640, quarter 480, quarter-triplet 320, eighth 240, eighth-triplet 160, 16th 120, 16th-triplet 80, 32nd 60, 32nd-triplet 40, 64th 30, 64th-triplet 20
  - `GridSetting = GridId | 'none'`, `DEFAULT_GRID: GridId = 'eighth'`
- Produces, in `render/snapping.ts`:
  - `snapStartTick(meters: readonly MeterChange[], tick: number, grid: GridSetting): number`
  - `snapDurationTicks(durationTicks: number, grid: GridId): number`, which never returns less than `GRID_TICKS[grid]`

**Snapping rule** (plan call). Grid points restart at each measure start, so meters whose measure length isn't a multiple of the grid stay aligned. The candidates are `measureStart + k × gridTicks` inside the measure, plus the next measure start. Pick the nearest; on a tie, the earlier one wins. Ticks below 0 snap to 0. With `'none'`: `Math.max(0, Math.round(tick))`. `'none'` means snap is off (`UI_SPEC.md` §6.3): the grid is still drawn, and the UI passes `'none'` here. With snap off, resized ends are free (the UI doesn't call `snapDurationTicks`), and new notes are one grid value of the last chosen `GridId` long.

- [ ] **Step 1: Write the failing tests.**
  - `GRID_TICKS` deep-equals the table above.
  - 4/4, eighth: `250` → `240`, `359` → `240`, `360` → `240` (tie goes earlier), `370` → `480`.
  - 5/16, quarter (measure 600): `590` → `600`, `520` → `480`, `1250` → `1200`.
  - 5/8, quarter (measure 1200): `1100` → `1200` (next measure start beats the last grid point at 960), `1000` → `960`, `500` → `480`.
  - `'none'`: `333.6` → `334`, and `-4` → `0`.
  - `snapDurationTicks(500, 'eighth')` → `480`, `(100, 'eighth')` → `240`, `(700, 'quarter-triplet')` → `640`.

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement `grid.ts` and `snapping.ts`.**

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add src/renderer/src/model/grid.ts src/renderer/src/render
  git commit -m "feat(render): grid values and measure-aligned snapping"
  ```

---

### Task 11: Screen transform and hit-testing

**Files:**
- Create: `src/renderer/src/render/pitch-axis.ts`, `src/renderer/src/render/transform.ts`, `src/renderer/src/render/hit-test.ts`
- Create: `src/renderer/src/render/pitch-axis.test.ts`, `src/renderer/src/render/transform.test.ts`, `src/renderer/src/render/hit-test.test.ts`

**Interfaces:**
- Consumes: `Note` (Task 1).
- Produces, in `pitch-axis.ts`:
  ```ts
  interface PitchAxis { low: number; high: number; extent: number; span(pitch: number): { start: number; end: number }; pitchAt(offset: number): number | null }
  uniformPitchAxis(range: { low: number; high: number }, lanePx: number): PitchAxis
  keyboardPitchAxis(range: { low: number; high: number }, whiteKeyPx: number): PitchAxis
  ```
  - Offsets grow from the low pitch upward.
  - Uniform: every pitch gets `lanePx`.
  - Keyboard: white keys get equal `whiteKeyPx`. A black key is `0.6 × whiteKeyPx` wide, centered on the boundary between its neighboring white keys. `pitchAt` checks black keys first.
  - Which view uses which axis is decided in the UI spec. Both exist so neither view's code assumes one.
- Produces, in `transform.ts`:
  ```ts
  type Orientation = 'falling' | 'roll'
  type TimeAxis = { kind: 'musical'; pxPerTick: number }   // D12; 'realtime' is a stretch addition
  interface ViewParams { orientation: Orientation; time: TimeAxis; pitch: PitchAxis; scrollTick: number; pitchScrollPx: number; viewport: { width: number; height: number } }
  type Rect = { x: number; y: number; width: number; height: number }
  noteRect(view: ViewParams, note: Pick<Note, 'startTick' | 'durationTicks' | 'pitch'>): Rect
  musicAt(view: ViewParams, x: number, y: number): { tick: number; pitch: number | null }
  visibleTickRange(view: ViewParams): { from: number; to: number }
  visiblePitchRange(view: ViewParams): { low: number; high: number }
  ```
  - **Falling:** pitch along x (`x = span.start − pitchScrollPx`). Time runs upward from the bottom edge: `y = height − (tick − scrollTick) × pxPerTick`. `scrollTick` is the tick at the bottom edge, where the keyboard meets the note area.
  - **Roll:** time along x (`x = (tick − scrollTick) × pxPerTick`). Pitch upward from the bottom edge: `y = height − (span.end − pitchScrollPx)`.
- Produces, in `hit-test.ts`:
  - `noteAt(view: ViewParams, notes: readonly Note[], x: number, y: number): string | null`. Prefers black-key pitches, then the later `startTick`.
  - `notesInRect(view: ViewParams, notes: readonly Note[], rect: Rect): string[]`, for any intersection.

- [ ] **Step 1: Write the failing tests.**
  Shared setup: `axis = uniformPitchAxis({ low: 60, high: 71 }, 10)`, `pxPerTick: 0.1`, `scrollTick: 0`, `pitchScrollPx: 0`, viewport `400×400`. Note: pitch 62, start 480, duration 480.
  - Falling `noteRect` → `{ x: 20, y: 304, width: 10, height: 48 }`. Roll → `{ x: 48, y: 370, width: 48, height: 10 }`.
  - Falling `musicAt(25, 330)` → `{ tick: 700, pitch: 62 }`. Roll `musicAt(60, 375)` → `{ tick: 600, pitch: 62 }`.
  - **Round trip in both orientations:** for any note, `musicAt` at the centre of its `noteRect` returns its pitch, with a tick inside `[start, start + duration)`.
  - Falling `visibleTickRange` → `{ from: 0, to: 4000 }`.
  - Keyboard axis `({ low: 60, high: 64 }, 12)`:
    - `span(60)` → `{0, 12}`, `span(61)` → `{8.4, 15.6}`, `span(62)` → `{12, 24}`, `span(63)` → `{20.4, 27.6}`, `span(64)` → `{24, 36}`
    - `pitchAt(10)` → `61`, `pitchAt(5)` → `60`, `pitchAt(16)` → `62`, `pitchAt(36)` → `null`
  - `noteAt` over overlapping black and white rects (keyboard axis) returns the black-key note.
  - `notesInRect` with a rect covering two of three notes returns exactly those two IDs.

- [ ] **Step 2: Run them to verify they fail.** Expected: FAIL.

- [ ] **Step 3: Implement the three modules.**
  The transform must contain no `if (orientation)` beyond swapping the axes in one place. Everything else is shared.

- [ ] **Step 4: Run the tests to verify they pass.** Expected: PASS.

- [ ] **Step 5: Run the full slice check.**
  Run: `pnpm typecheck && pnpm lint && pnpm test`
  Expected: all pass, including Slice 1's tests.

- [ ] **Step 6: Commit, then ask before pushing and opening the pull request.**
  ```bash
  git add src/renderer/src/render
  git commit -m "feat(render): orientation-agnostic transform, pitch axes and hit-testing"
  ```
  All slice 2 work is on the branch `slice-2/core-logic` (`CLAUDE.md`, "Branches and pull requests"). Expected: CI green on all three OSes on the pull request; the maintainer reviews and merges.

**Slice 2 done:** every `CLAUDE.md` unit-test category except MIDI round-trips (slice 7) passes: commands and undo/redo, transform and snapping, tick/seconds with tempo changes, and the migration framework. The `basic-v1` fixture loads, saves byte-identically, and reloads equal. Nothing in this slice is platform-specific.
