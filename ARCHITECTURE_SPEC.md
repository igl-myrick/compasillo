# Architecture Spec

Status: **approved** by the maintainer, 2026-11-27. This is the second of three counterpart files:

1. `CLAUDE.md`: the rules agents follow.
2. `ARCHITECTURE_SPEC.md` (this file): the decisions those rules come from, focused on the domain model, plus the slice plan.
3. [`UI_SPEC.md`](UI_SPEC.md): the design system and UI spec (approved 2026-11-28).

This file settles decisions before code exists. It describes **what** the model is and **why**, in tables and prose. It is not code: exact TypeScript and Zod are left to the builder, but every field, range and rule they must encode is here. Where a decision changes `CLAUDE.md`, it is listed in [§11](#11-proposed-claudemd-changes) and applied to `CLAUDE.md` separately. Where the domain depends on UI, this file states only the domain side and lists the rest in [§10](#10-handed-to-the-ui-spec).

Entries marked **(call)** were decided by the agent drafting this file, with the reason given, and can be overturned by the maintainer. Everything else was decided by the maintainer. Once the maintainer approves this file, the (call) entries are binding like the rest.

**Order of authority:** the §11 changes are applied to `CLAUDE.md` before slice 1 starts, so the two files never disagree during the build. If a conflict is found later, stop and ask, as `CLAUDE.md` says.

---

## 1. Intent

The app lets someone write a piano arrangement in a falling-notes view or a piano roll, then present it as a clean falling-notes performance, typically screen-recorded and posted as a video. **What viewers see during that performance is the product.** Editing exists to produce it.

- **Users:** hobbyists and beginners who avoid sheet music, and people coming from MuseScore.
- **Goals for the MVP:** write and edit an arrangement in either view; play it back in a dedicated, recordable presentation mode; save projects; import and export MIDI.
- **Non-goals for the MVP:** practice/training, MIDI keyboard input, built-in video export, notation, multiple instruments.
- **Anti-goals (a failure even if it technically works):**
  - Showcase playback that stutters, jitters or shows editor chrome in a recording.
  - Editing logic that only works in one orientation.
  - Any network use at runtime.
  - Losing or silently altering a user's music on save, reopen or round-trip, beyond the documented, intentional losses in [§6](#6-midi-mapping).

## 2. Glossary

These terms are used the same way in all three files, the code and the UI.

| Term | Meaning |
|---|---|
| **Editor** | The mode where arrangements are written, in either view. |
| **Showcase** | The read-only presentation mode: falling notes only, full window, built to be recorded. |
| **Practice** | The planned training mode (post-MVP, arrives with MIDI keyboard input). |
| **Playback** | Audio playing, in any mode. Never the name of a mode. |
| **Recording** | Reserved for capturing notes from a MIDI keyboard (post-MVP). Video capture is "video export". |
| **View** | One of the two Editor orientations: **falling-notes view** (time vertical) or **piano roll** (time horizontal). |
| **Track** | One player's part. A solo piece has one track; a duet has two (e.g. "Primo", "Secondo"). |
| **Hand** | `left`, `right` or unassigned, set per note. |
| **Active hand** | The hand new notes get in the Editor (left or right). Working state, not saved. |
| **Split by pitch** | An action that assigns hands to selected notes around a chosen pitch. Import uses it once at middle C. |
| **Edit command** | A function in `model/` that makes one kind of change to the arrangement. Every drag, button, menu item and shortcut that changes the music calls one. A code term; users never see it. |
| **Layout** | The keyboard range of a project: 61, 88 or 128 keys. |
| **Measure** | A bar. Users see "measure"; code may say `measure`, never `bar`. |
| **Meter** | A time signature. A **meter change** is a marker at a measure start. |
| **Beat groups** | An optional split of a meter's numerator into beats, e.g. 3+3+2/8. |
| **Tempo change** | A marker setting the tempo from a tick onward. |
| **Key change** | A marker at a measure start setting the key (tonic plus major/minor) used to spell note names. |
| **Grid** | The grid value, drawn as lines and used for snapping when snap is on. Shown in musical terms. **Snap** is a separate on/off toggle; the grid is always drawn. |
| **Tick** | The unit of musical time: 480 per quarter note (PPQ). |
| **Lead-in** | Silent time before the first note in Showcase, so notes fall in instead of appearing. |

## 3. Decisions

Each entry: **Decision**, then alternatives, why and consequences where useful.

### D1. A track is a player (schema B, single-track experience)

- **Decision:** The schema has a `tracks` array. Each track is one player and holds that player's notes; each note has a hand. The MVP creates and shows exactly one track. Duets (two tracks, "four hands") are a stretch goal that needs no schema change.
- **Alternatives:** No tracks, hand only (A): simplest, but adding parts later would change field meanings. Hand as track (C): duplicates information.
- **Consequences:** MIDI export writes one MIDI track per (track, hand) pair. Per-track soundfonts are a stretch goal and would be a new optional track field.

### D2. Layouts: 61, 88, 128 keys

- **Decision:** Each project has a layout, chosen at creation and picked automatically on import.

  | Layout | Range | Notes |
  |---|---|---|
  | 61 | C2–C7 (MIDI 36–96) | Common home keyboard. Range is a **(call)**: the standard 61-key span. |
  | 88 | A0–C8 (MIDI 21–108) | Default. |
  | 128 "Extended" | MIDI 0–127 | The full MIDI range, so any file fits. |

- **Alternatives:** 97 (Bösendorfer Imperial) or 120 keys for the large layout. 128 won because it guarantees an import never needs clipping.
- **Rules:**
  - Import picks the smallest layout that contains every note.
  - Every note's pitch must be inside the project's layout. The Editor cannot place notes outside it.
  - **(call)** The layout can be changed later through a command. Shrinking is refused if notes would fall outside the new range, and the user is told how many and where. Reason: silently deleting or moving notes would violate the anti-goals.

### D3. Velocity

- **Decision:** 1–127. New notes default to 80 **(call)**: a common moderate default. **Provisional:** to be tuned by ear once auditioning works in slice 4.

### D4. Meters

- **Decision:**
  - Meter changes sit only at measure starts. The first one is at tick 0 and is the "starting meter" chosen in the new-project dialog. It behaves like any other meter marker.
  - Denominators: 2, 4, 8, 16.
  - Numerator without beat groups: 1–31.
- **Why:** Per-measure changes support nearly any piece. Compound meters (6/8, 9/8, 12/8) use the same power-of-two denominators.

### D5. Beat groups

- **Decision:** A meter change is `{ tick, numerator, denominator, groups? }`.
  - `groups` is optional. When present: 2 to 8 whole numbers, each 1–31, and `numerator` must equal their sum. This is the only way to exceed 31 (e.g. `12+11+10/8` is numerator 33). Maximum total: 248, under MIDI's limit of 255.
  - All groups share the meter's denominator.
- **Beat rule:**
  - With groups, each group is one beat.
  - Without groups:
    - **Compound:** numerator 6, 9, 12, 15, … (a multiple of 3, greater than 3) over /8 or /16 means each beat is three units, i.e. a dotted note.
    - **Otherwise:** each unit is one beat.
- **Groups affect:** where beat lines are drawn and how strong they are, where "snap to beat" lands, and the beat count shown at the playhead.
- **Groups never affect:** measure length, note timing or playback.
- **Examples:** `4/4` → 4 quarter beats. `6/8` → 2 dotted-quarter beats. `3+3+2/8` → dotted quarter, dotted quarter, quarter. `3+3+5/4` → dotted half, dotted half, five quarters.
- **Where users set them:** groups are part of the meter editor, which opens in the new-project dialog, when adding a meter change, and when clicking an existing meter marker. Typing "3+3+2" in the numerator also works (MuseScore-style). See [§10](#10-handed-to-the-ui-spec).

### D6. Tempo

- **Decision:**
  - Tempo changes are instant jumps: the tempo holds until the next marker. Gradual changes (accelerando/ritardando as one object) are a stretch goal, and would add an optional shape field defaulting to "jump", so old files keep their meaning.
  - **Stored** as quarter notes per minute (MIDI's meaning), 10–400, to two decimal places. The first tempo change is at tick 0.
  - **Displayed** in the beat's note value when every beat in the meter is the same length (♩. = 60 in 6/8). Otherwise it's shown in the denominator's note value (♪ = 240 in 3+3+2/8).
  - The Editor **creates** tempo changes only at measure starts (via the downbeat tab). The model **stores** them at any tick, so imported mid-measure changes keep their exact timing.

### D7. Ticks, grid and tuplets

- **Decision:**
  - PPQ stays 480.
  - **Length cap:** no tick, including a note's end, may go past 2²⁸ − 1 (268,435,455 ticks; about 77 hours at 120 BPM). It's the longest gap a MIDI file can store between two events, so export never has to split one. Edits that would cross it are refused, and loading rejects files that do. Import handling is in §6.
  - **Grid values** (13). Every value is a whole number of ticks. A triplet fits three notes in the space of two:

    | Grid value | Ticks | Triplet | Ticks | Three of them fill |
    |---|---|---|---|---|
    | Whole | 1920 | (none) | | |
    | Half | 960 | Half triplet | 640 | a whole note |
    | Quarter | 480 | Quarter triplet | 320 | a half note |
    | Eighth | 240 | Eighth triplet | 160 | a quarter note |
    | 16th | 120 | 16th triplet | 80 | an eighth note |
    | 32nd | 60 | 32nd triplet | 40 | a 16th note |
    | 64th | 30 | 64th triplet | 20 | a 32nd note |

  - Whole-note triplets (1280) and duplets in compound meters are left out **(call)**: they're rare, and no grid covers them.
  - Default: eighth **(call)**, in simple and compound meters alike, within the "eighth or sixteenth" range the maintainer named.
  - **Snap off** (replaces "no grid", per `UI_SPEC.md` §6.3): the grid is still drawn, but placing, moving and resizing land on the exact tick. Resized ends are free too. Double-click still places a note at the new-note length (`UI_SPEC.md` §6.3). In code, the snapping input is `'none'` when snap is off.
  - The grid is UI state, remembered app-wide, not saved in the project **(call)**: it's a working preference, not part of the music.
  - Septuplets, 9-tuplets and similar don't land on whole ticks at 480 PPQ. They are rounded to the nearest tick (about 1 ms error, inaudible). They are not grid values in the MVP; no grid covers them.

### D8. Fingers are dropped

- **Decision:** The note has no `finger` field. Players choose their own fingering, and tutorials of this kind don't dictate it. If fingering is ever wanted, it's an additive optional field. This changes `CLAUDE.md`.

### D9. No sustain pedal in the model

- **Decision:** Notes last as long as they sound; the model has no pedal.
- **Import:** pedaling (CC64) is folded into note lengths. Each note held by the pedal is extended to the pedal release. Repeated notes under the pedal would then overlap, so each one is trimmed where the next one of the same pitch starts.
- **Export:** writes no pedal events.
- **Why:** Tutorials of this kind show hold length, not pedal marks. Without folding, imported pieces would turn choppy.

### D10. Same-pitch overlap is never stored

- **Decision:** Within a track (regardless of hand), two notes of the same pitch may not overlap. **Edits that would create an overlap are refused as a whole:** placing, moving, resizing or pasting changes nothing, the dragged notes return to where they were, and no undo step is created. Existing notes are never altered by an edit to other notes.
- **Conflict highlight:** while dragging, placing or previewing a paste, the notes that would collide are marked before the user lets go, so a refusal is never a mystery. How it looks is for the UI spec.
- **Alternatives:** Trimming the earlier note (never refuses, but quietly alters other notes). Stopping at the edge (resize stops at the neighbor, new notes shrink to fit). The maintainer chose rejection for predictability.
- **Why:** It matches what one MIDI channel can store, so export never has to repair anything. Across tracks (duets), overlap is allowed.
- **Not covered by this rule:** MIDI import and opening a damaged project file. Those can't refuse notes, so they trim instead (§4, §6).

### D11. Meter changes re-bar; notes keep their timing

- **Decision:** Notes and markers are stored in ticks. Adding, editing or removing a meter change re-bars everything after it, and every note keeps its tick. A later meter or key marker that no longer lands on a measure start moves to the next measure start, in the same undo step. Tempo markers stay at their ticks.
- **Collisions are refused:** if a moved marker would land on a tick that already holds a marker of the same type, the whole meter edit is refused, as with overlapping notes (D10): nothing changes, no undo step is created, and the markers involved are reported so the UI can show why. No marker is ever dropped silently.
- **Alternatives:** Shift later content so each measure keeps its contents (B): closer to intent, but it changes the timing of everything after, and needs rules for notes that no longer fit.
- **Consequences:** An "insert/delete measures" command is a stretch goal for restructuring.

### D12. Musical time axis

- **Decision:** In the MVP, the shared screen transform maps ticks linearly, in both views and in Showcase. Measures are equal-sized at a given zoom, and notes fall slower during slow sections.
- **Stretch:** A real-time (constant fall speed) axis as a Showcase toggle. The axis is a transform parameter from the start, so no view code assumes one or the other.

### D13. Undo

- **Decision (call):**
  - One user action is one undo step: a whole drag, or a whole multi-note delete.
  - The selection is saved with each step and restored on undo/redo. Selection changes alone never create steps.
  - History lasts for the session only and is not saved in the file.

### D14. Modes

- **Decision:** Three modes: **Editor**, **Showcase**, **Practice** (post-MVP).
  - Showcase is read-only: it never issues edit commands, so it can't dirty a project.
  - Opening a MIDI file straight into Showcase imports it in memory as an unsaved project.
- **Alternatives considered:** Editor / Playback / Training, and Editor / Stage / Practice. Rejected because "playback" and "recording" already have other meanings.

### D15. Video capture

- **Decision:** In the MVP, creators use their own screen recorder. Built-in video export is a stretch goal, at two levels:
  - **Medium:** real-time capture of the Showcase canvas with Chromium's built-in recorder, producing WebM.
  - **Large:** frame-by-frame offline render to MP4. This needs an encoder (a new dependency and a license review).

### D16. Hand assignment: active hand, reassign, split by pitch

- **Decision:** Three separate tools, each with one job:
  1. **Active hand:** new notes placed in the Editor get the active hand (left or right). It's switched by a toolbar control and a shortcut. A modifier-click places a single note in the other hand. It's Editor working state, not saved, and starts on right **(call)**.
  2. **Reassign:** the "assign hand" edit command sets selected existing notes to left, right or unassigned. It fixes import guesses and mistakes.
  3. **Split by pitch:** assigns hands to the selected notes around a chosen pitch (below it = left). MIDI import applies it once, at middle C (60), to notes with no hand information. Users can re-split afterward.
- **Alternatives:** A stored split point per track deciding the hand of new notes. Rejected: hands cross, so a pitch split guesses wrong whenever the left hand goes above it (or the right hand below), while the user placing a note knows which hand they mean.
- **Consequences:** No split point is stored in the project or settings. Tab and mouse buttons other than left-click are not used for hand switching, because Tab moves keyboard focus (accessibility) and right/middle click are unreliable or taken. The exact keys are for the UI spec.

### D17. Note IDs

- **Decision (call):** `crypto.randomUUID()`, which is built in, so no dependency. Commands receive an ID generator as an input, so they stay pure and tests are repeatable. IDs are regenerated on MIDI import.

### D18. Project metadata

- **Decision:** `title` is required and never empty. New projects start as "Untitled"; MIDI imports use the file name without its extension. `composer` and `arranger` are optional. None of it is shown to viewers unless the creator turns on the title card.

### D19. Showcase settings are per project

- **Decision:** These live in the project, because they are the creator's choice for that particular arrangement.

  | Setting | Values | Default |
  |---|---|---|
  | `titleCard` | on/off. Opens Showcase with a card showing the filled-in metadata. | off |
  | `noteNames` | on/off. Letter names on notes, no octave numbers, spelled from the key (D27). | off **(call)** |
  | `guideLines` | on/off. 1px lines at every B\|C and E\|F boundary, plus a line at every downbeat. | on **(call)**: it's the established look. |
  | `effect` | `none` / `keyGlow`. Effects are opt-in. | `none` |
  | `background` | A preset ID: `midnight`, `solid`, `dusk`, `deepSea` or `ember` (colors in `UI_SPEC.md` §3.2). Unknown IDs render as Midnight. | `midnight` |
  | `handBars` | on/off. The hand side-bar cue on notes (`UI_SPEC.md` §6.5). | off |
  | `fallSeconds` | 1–10. How long a note is visible before reaching the keyboard. | 3 |

- **Hand colors** are per project too, stored on each track (§4), and edited in the Look drawer (`UI_SPEC.md` §8.2).

- **Fall speed:** `fallSeconds` is converted into a fixed tick span (the ticks visible between the top edge and the keyboard) using the **opening tempo**. At 120 BPM, 3 s = 6 beats on screen. Because the axis is musical time (D12), falling speeds up or slows down after tempo changes. In the stretch real-time mode, the same setting means constant seconds on screen throughout, so no schema change is needed. **Provisional:** the range and default are to be tuned once Showcase can be watched with real examples.
- **Lead-in:** exactly one screen's worth of time, so the first frame is empty and the first notes start just above the top edge. Showcase starts that span of ticks before the first note. When the piece starts at or near tick 0, that time falls before the start of the piece and is silent pre-roll at the opening tempo. When the piece starts with rests, Showcase still starts at tick 0, keeping the intended silence. The title card, if on, comes before the lead-in.
- **Fixed Showcase behavior (call):**
  - **Ending:** the screen holds for 2 seconds after the last note ends, giving creators a clean tail to trim.
  - Transport controls hide while playing.
  - Native full screen is available.
  - Keys light up while sounding, colored by hand.

### D20. Effects

- **Decision:**
  - Effects are drawn on the canvas, as a layer inside the `Renderer`. React only shows the picker.
  - **Effects depend only on the playback time and the model, never on what happened in earlier frames.** Any randomness is seeded from the note ID. This keeps seeking and pausing correct, and makes frame-by-frame video export possible later.
  - Effects must hold the frame rate at 4K on a mid-range machine. They reduce density rather than drop frames.
- **MVP:** key glow (opt-in, off by default), plus the gradient backgrounds from D19. Effects get their own menu (UI spec).
- **Stretch:** sparks, ripple, smoke/mist (drawn at reduced resolution, so a likely reason to add WebGL someday), image backgrounds, custom gradient colors, and combining effects.

### D21. Start screen and settings

- **Decision:** The app opens to a start screen: New, Open, Import MIDI, and a list of recent files. From there, an arrangement opens in Editor or Showcase.
- **Settings (call):** stored by main as one JSON file in the app's user-data folder. It holds the recent-files list, the soundfont path, the grid preference (grid value and `snap`), `auditionNotes`, `showcaseAutoplay` and `handSideBars` (`UI_SPEC.md` §12). Missing or moved recent files are shown as unavailable and can be removed. The settings file is validated with Zod on read, and invalid content falls back to defaults.

### D22. Scaffolding dependencies

- **Decision:** Strict. Anything the electron-vite template adds beyond the locked stack is removed. Kept: what the stack can't run without (the React Vite plugin, `@types/*`, the Vitest and Playwright packages) plus `eslint-plugin-react-hooks`, which catches real hook bugs.
  - `electron-updater` is removed: it needs the network and is out of scope.
  - The `@electron-toolkit/*` helpers are removed and their few lines re-implemented.
  - The scaffolding slice lists the final approved set in `CLAUDE.md`.
- **Update delivery** is a post-MVP decision, made together with macOS signing. It is either an opt-in update check (which would need an exception to the no-network rule) or manual downloads from GitHub Releases.

### D23. Paste target (call)

- **Decision:** The Editor keeps an **insertion point** `(tick, pitch)`, set by clicking an empty spot (snapped to the grid). Paste places the clipboard's earliest note at the start of the earliest selected note, else at the insertion point's tick, else at the playhead. Pitches are never changed by paste, and a paste that would overlap a same-pitch note is refused as a whole (so pasting straight after a copy is refused; Duplicate covers that).
- **Lifecycle (maintainer chose this over two separate paste commands or a per-view preference):** the insertion point is cleared when playback starts, on seek, and on Escape. After that, the playhead is the paste target again, even if notes are still selected, until the user selects notes or clicks an empty spot. A paste at the playhead snaps to the grid when snap is on.
- **Selecting notes (maintainer, slice 5):** selecting notes yourself forgets the insertion point. A paste or an undo that selects notes only hides it, so paste, undo, paste lands in the same place. Cut moves it to where the notes were, so cut then paste puts them back.
- **Why:** The rule is the same in both views, as `CLAUDE.md` requires: editing logic must not assume an orientation. It covers both "paste where I clicked" and "paste at the playhead".
- **Consequences:** The insertion point is the cursor that step entry will need later; a selected note can serve as the starting point too, as in MuseScore.

### D24. Room left for post-MVP features (design for, don't build)

- **Practice, which arrives with MIDI keyboard input:**
  - The playback clock can be held at a tick and resumed by a controller other than play/pause. Wait-for-input needs this.
  - Muting and hiding per track and per hand go through the `AudioEngine` and `Renderer` interfaces. Hand isolation needs this.
  - Note-on/off input goes through a `NoteInput` interface that the on-screen keyboard can also use. Web MIDI is a later implementation of it.
- **Step entry:** the cost is low. Commands already work in ticks and pitches, and the insertion point (D23) is its cursor. Step entry adds its input handling and shortcuts, with no model change.

### D25. Where parsing happens

- **Decision (call):**
  - The Zod schema and constants live in `shared/`.
  - Main reads and writes bytes and validates IPC inputs.
  - Parsing and migration of project files run in the renderer's `model/`, which is where the model lives.

### D27. Key changes and note spelling

- **Decision:** Key changes are a third marker type, alongside tempo and meter, in the MVP.
  - Stored like meter changes: only at measure starts, the first at tick 0 (default C major), added through the downbeat tab and edited by clicking the marker. The starting key is chosen in the new-project dialog.
  - A key is stored as **tonic plus major/minor**, which is how users think. The number of sharps or flats is derived from it.
  - Keys affect **only note-name spelling**. They never change pitches or playback.
- **Spelling rules:**
  - Labels are absolute names, so naturals never appear. In G major, F-natural is labeled "F" and F-sharp "F♯".
  - Notes in the key are spelled the way the key spells them (E♭ major shows E♭, A♭, B♭). That includes white keys with an accidental: E♯ in F♯ major, C♭ in G♭ major.
  - Notes outside the key follow the key's direction: sharps in sharp keys, flats in flat keys. C major (and A minor) use a fixed table of common choices (for example F♯ and B♭).
  - **Leading tone:** in a minor key, the note a semitone below the tonic is named as the key's 7th, raised: C♯ in D minor, F♯ in G minor, E♯ in F♯ minor, B♯ in C♯ minor. Where that would need a double sharp (G♯, D♯ and A♯ minor), it keeps its plain letter instead.
  - **No double sharps or double flats**, ever. Where theory would write F𝄪, the label shows G. Labels exist to say which key to press.
- **MIDI:** import reads key-signature events, and export writes them.
- **Alternatives:** One key per project. Rejected because songs often change key (for example, a step up for the last chorus), and every label after the change would be wrong.
- **Stretch:** a per-note spelling override, as an optional note field added later without breaking old files.

### D26. macOS is supported, CI-tested and experimental

- **Decision:** macOS builds ship in the MVP, labeled experimental. The maintainer has no Mac, so CI is the only test path.
  - Unit tests and the Playwright smoke tests run on GitHub's macOS runners on every push.
  - Release notes say macOS isn't tested by hand.
  - Any Mac-specific bug report gets a CI test before it's fixed.
  - A volunteer Mac tester is needed before the label comes off.
- **Distribution:** direct download (DMG from GitHub Releases) only. **No Mac App Store**, because its terms are widely considered incompatible with GPL v3.
- **First launch:** builds are ad-hoc signed (Apple Silicon refuses to run fully unsigned apps) but not notarized. Users get a warning, and on current macOS versions they must allow the app under System Settings → Privacy & Security → "Open Anyway". The download page explains this step.
- **Mac-specific areas needing CI coverage:** the app menu, Cmd shortcuts, the `open-file` event, the file association, and the window-close-doesn't-quit convention.

---

## 4. Domain model (schema v1)

Fields marked ? are optional. All ticks are whole numbers from 0 to the length cap (D7) at 480 PPQ, and so is every note's end (`startTick + durationTicks`).

**Project**

| Field | Type / range | Notes |
|---|---|---|
| `format` | `"compasillo-project"` | Permanent identifier. |
| `schemaVersion` | `1` | |
| `title` | non-empty string | D18 |
| `composer`? | string | |
| `arranger`? | string | |
| `layout` | `61 \| 88 \| 128` | D2 |
| `tempoChanges` | TempoChange[], non-empty, first at tick 0, strictly increasing ticks | D6 |
| `meterChanges` | MeterChange[], non-empty, first at tick 0, each at a measure start | D4, D5 |
| `keyChanges` | KeyChange[], non-empty, first at tick 0, each at a measure start | D27 |
| `tracks` | Track[], exactly 1 in the MVP (schema allows more) | D1 |
| `showcase` | ShowcaseSettings | D19 |

**Track**

| Field | Type / range |
|---|---|
| `id` | string, unique |
| `name` | string (default "Piano") |
| `notes` | Note[] (order carries no meaning) |
| `handColors`? | `{ left?, right?, unassigned? }`, each `#rrggbb`. A missing color means the app default (`UI_SPEC.md` §3.1). Similar colors are not checked. |

**Note**

| Field | Type / range |
|---|---|
| `id` | string, unique within the project |
| `pitch` | 0–127, inside the project layout |
| `startTick` | integer ≥ 0 |
| `durationTicks` | integer ≥ 1 |
| `velocity` | 1–127 |
| `hand` | `'left' \| 'right' \| null` |

**TempoChange:** `{ tick, bpm }`. `bpm` is quarter notes per minute, 10–400, two decimal places.

**MeterChange:** `{ tick, numerator, denominator, groups? }`. Rules are in D4 and D5.

**KeyChange:** `{ tick, tonic, mode }`. `mode` is `major` or `minor`. `tonic` is one of the 15 conventional key names for that mode, from 7 flats to 7 sharps:
- **Major:** C♭, G♭, D♭, A♭, E♭, B♭, F, C, G, D, A, E, B, F♯, C♯
- **Minor:** A♭, E♭, B♭, F, C, G, D, A, E, B, F♯, C♯, G♯, D♯, A♯

Rules are in D27.

**ShowcaseSettings:** the fields in D19.

**Invariants a valid project always satisfies:**
1. Every pitch is inside the layout.
2. No two notes of the same pitch overlap within a track.
3. Every meter and key change is at a measure start, given the meters before it.
4. Note IDs are unique.

Loading rejects files that break invariants 1, 3 or 4 with a clear error. For invariant 2, loading repairs the overlap and tells the user **(call)**: the earlier note is trimmed to end where the later one starts, and a note that would be fully covered is removed. The notice lists what changed. **The project then opens as unsaved, so the original file is untouched until the user chooses to save.** Reason: the app itself never writes overlaps, so they come from hand-edited, third-party or damaged files, and refusing to open would lock the user out of their arrangement over a small flaw.

## 5. Time, commands and history

**Time math (pure functions in `model/`):**
- tick ↔ measure, beat and position within the beat (using meters and groups)
- tick ↔ seconds across tempo changes
- the measure-start list for a tick range
- compound and beat-length detection

**Commands.** Each takes the project plus arguments, and an ID generator where needed. Each produces Immer patches. Commands that would break D10 return a refusal (listing the conflicting notes, for the highlight) instead of patches.

- add notes, delete notes, move notes (by Δtick and Δpitch), resize notes, set velocity
- assign hand, split by pitch (D16)
- paste (D23)
- add, change and remove tempo changes
- add, change and remove meter changes (D11 re-barring included)
- add, change and remove key changes (D27)
- set layout (D2), set metadata, set Showcase settings

**History:** one central undo/redo stack built from patches. Each entry stores the selection before and after (D13).

**Transform (`render/`):** `(tick, pitch) ↔ screen` for both orientations, with zoom, scroll and time axis as parameters (D12). Also snapping to grid values, or to the exact tick when snap is off (D7), and hit-testing that returns note IDs.

## 6. MIDI mapping

**Import:**
1. Rescale ticks to 480 PPQ and round to whole ticks. Then apply the length cap (D7) **(call)**: notes that start past it and markers past it are dropped, and notes that cross it are cut short to end at it. The import summary lists any of this.
2. Fold pedaling into note lengths (D9).
3. Merge all instrument tracks into one piano track; drop drums (channel 10).
4. Trim same-pitch overlaps within the merged track: the earlier note ends where the later one starts. Import can't refuse notes, so D10's rejection doesn't apply here.
5. Assign hands:
   - from track names (left/right, LH/RH, case-insensitive). A track named "Unassigned", as written by our own export, imports with no hand, so unassigned notes survive a round-trip.
   - otherwise two note-bearing tracks → the one with the higher average pitch is right
   - otherwise split by pitch at middle C (60), per D16
   - Hands are assigned per part: one channel within one MIDI track, so a one-track file with a channel per hand still works.
   - A name counts only as a whole word, and one naming both hands gives neither. In a format 0 file the only name is the song's, so names are ignored.
   - If some parts are named by hand and others aren't, the others are split at middle C.
6. Keep tempo changes at their exact ticks. If the main tempo (in force for the most ticks) is outside 10–400 BPM, the whole piece is rescaled by a power of two, up to 16 times either way, so it sounds the same: tempos, note times and meter denominators change together. Any other tempo outside the range moves to the nearest limit. The import summary lists both.
7. Read key-signature events into key changes (C major if there are none). Key events that don't fall on measure starts move to the next measure start.
8. Convert meters the app doesn't allow to an allowed meter of the same measure length: a /1, /32 or smaller denominator is rescaled, and a numerator over 31 is split into beat groups of at most 31, as equal as possible (33 becomes 17+16). A meter with no exact match (3/32, 5/64) merges two or four measures into one, so 3/32 becomes 3/16. One that still doesn't fit is skipped, and the summary says so. Meter events that don't fall on measure starts move to the next measure start.
9. Pick the smallest layout that fits (D2). Title = file name.
10. Show a short import summary listing anything that was changed.

**Export:**
- One MIDI track per (track, hand), named "Right Hand", "Left Hand" and "Unassigned" (prefixed with the track name for duets). Each MIDI track gets its own channel, with program 0 (piano).
- Tempo, meter and key-signature events. The title is written as the sequence name.
- **Not exported (documented):** beat groups, composer, arranger, Showcase settings, note IDs.

**Round-trip equivalence:**
- Measured after the first import. With `M1 = import(file)` and `M2 = import(export(M1))`, `M1` must equal `M2`.
- Compared:
  - tempo changes, compared after converting to MIDI's integer microseconds per quarter
  - meter changes as (tick, numerator, denominator)
  - key changes as (tick, tonic, mode)
  - notes as an unordered set of (track index, pitch, startTick, durationTicks, velocity, hand)
- Ignored: IDs and everything in the "not exported" list.
- **Intentional losses** (fixtures should cover each): same-pitch overlap trimming, pedal folding, PPQ rounding on first import, merged instruments, and anything past the length cap.

## 7. Interfaces

**`AudioEngine`** (no spessasynth types leak through it):
- load a soundfont from bytes
- note on/off for auditioning
- set the project to play
- play from a tick, pause, seek
- the current position in ticks, read every frame
- notes outside the loaded soundfont's key range play whatever the soundfont provides, which may be silence **(call)**. The model and Editor don't change because of it. This mainly matters for the 128-key layout.
- **Soundfont key range (measured in slice 4).**
  - The bundled YDP Grand Piano file's piano preset maps samples to MIDI 20–109 (G♯0–C♯8): one key past each end of the 88-key range (21–108). Keys outside 20–109 are silent with it.
  - The engine reads the *loaded* soundfont's range from its preset zones when it loads (`SoundfontInfo.keyRange`), since user soundfonts differ.
  - **Warnings (maintainer decision, slice 4):** a short warning that notes outside the loaded soundfont's range may be silent, at two moments: choosing the 128-key Extended layout (built in slice 5) and importing a MIDI file with notes beyond the range (built in slice 7). Each uses the loaded soundfont's range. Wording is approved with those slices.
- mute per track and per hand (D24)
- hold and resume at a tick (D24)

**`Renderer`:**
- draws a frame from the project, view state and playback position
- layers for grid, notes, keyboard, guide lines and effects
- HiDPI and culling
- **Showcase requirements:** drawing that depends only on the position and the model (D20), and these frame-rate targets:

  | Machine | Must hold | Should hold |
  |---|---|---|
  | Windows laptop, Ryzen 7 7730U integrated graphics | 60 fps at 1080p | 60 fps at 4K-equivalent |
  | Linux desktop with a modern dedicated GPU | 60 fps at 1080p and 4K-equivalent | |

  - **4K-equivalent** means running on a 1080p monitor with Chromium's `--force-device-scale-factor=2`, which gives the canvas 3840×2160 physical pixels. That's the same drawing work as a 4K screen.
  - The test piece is a dense fixture with key glow and a gradient background on.
  - If Canvas 2D misses a "must", stop and ask before considering WebGL.

**`NoteInput`** (D24): an interface only. The on-screen keyboard is its first source.

## 8. Approaches to the build order

- **A. By layer:** model → files → renderer → audio → MIDI. Solid layers, but nothing usable until the end.
- **B. Thin end-to-end slices:** something runnable every slice, but the foundation gets built piecemeal.
- **C. Foundation first, then end-to-end slices (chosen).** Scaffolding and core logic come first, tested, with no UI. Every slice after that ends in something you can open and try.

## 9. Slice plan

**Dependency on the UI spec (call):** slices 1 and 2 have no UI and can start once this file is approved. Slices 3–7 start only after the UI spec is approved, because the Editor's input model is defined there: whether there are tool modes, and what a click on an empty spot does (place a note, set the insertion point, clear the selection, start a box select). No interim interaction model is invented.

Each slice adds one end-to-end smoke test. All slices finish with `pnpm typecheck`, `pnpm lint` and `pnpm test` passing. Anything platform-specific is covered in CI on that platform and flagged for manual macOS testing.

**In-app text needs the maintainer's approval.** A slice that adds or changes any text users can see or hear is done only when the maintainer has reviewed and approved that text. That covers screens, menus, buttons, tooltips, dialogs, banners, error messages, empty states, the start screen (including any tagline, which is added only once the maintainer has chosen and approved one), Credits, accessibility labels read by screen readers, and the installer. The slice summary lists every new or changed string, with where it appears, for review. Getting terms right matters in an app this terminology-heavy, and it has little enough text that reviewing all of it is feasible.

**The README stays current.** When a slice changes something the README describes (status, features, platforms, build commands), it updates the README in the same slice. README changes need the maintainer's approval like in-app text and are listed with it in the slice summary.

**Branches and pull requests.** Each slice is built on its own branch and reaches `main` through pull requests that pass CI on all three OSes and that the maintainer approves. A slice can span several pull requests, and it's done when its last one merges. Fixes and doc changes follow the same path. The rules are in `CLAUDE.md`.

**Chunks.** Each slice plan splits the slice into chunks with an approval stop after each; the rule is in `CLAUDE.md`.

### Slice 1: Scaffolding
- electron-vite React + TypeScript project with the six script names. `.npmrc` with `node-linker=hoisted` and `save-exact=true`. Node pinned via `engines` and `.nvmrc` to match Electron's bundled Node.
- `git init` with a public GitHub repository as the remote. macOS runners are free on public repos, so CI runs the full matrix on every push.
- Strict TypeScript for all three targets. ESLint flat config including the import-boundary rules. Prettier.
- Vitest with one placeholder test. Playwright launch smoke test.
- Window security settings and a strict CSP. A typed, empty preload API and IPC channel table in `shared/`.
- Constants in `shared/`: app name, `.cmps`, PPQ, format ID.
- `LICENSE` (GPL v3), a stub `THIRD_PARTY_NOTICES.md`, and an empty `resources/soundfonts/`.
- CI matrix on Windows, macOS and Linux (virtual display on Linux) running all checks and building unsigned installers. Pinned versions recorded in `CLAUDE.md`. Dependencies per D22.
- **Done:** CI green on all three OSes; a window opens.

### Slice 2: Core logic
- The schema (§4), loading and migration framework, time math, commands, history and transform (§5). No UI.
- **Done:** all required `CLAUDE.md` test categories pass. A fixture project builds, saves, reloads and compares equal.

### Slice 3: UI fundamentals
- Native menus, with platform shortcut modifiers. Entries for later slices are present but disabled.
- Start screen (D21), without recent files yet.
- New-project dialog: title, composer, arranger, layout, starting meter (meter editor including groups), starting tempo, starting key.
- `Renderer` with the Canvas 2D implementation, the `requestAnimationFrame` loop, HiDPI and culling. Draws the grid, measure numbers and keyboard.
- Editor screen with both views, a view toggle, zoom and scroll.
- **Smoke test:** launch → new project → Editor visible.
- **Done:** you can create a project and scroll and zoom around it in both views.

### Slice 4: Editing
- Place, select (click, shift-click, box, all), move (drag and arrows), resize, delete, velocity. Overlap rejection with the conflict highlight (D10). New notes take the active hand (D16).
- Cut, copy and paste (D23), duplicate. In-app clipboard.
- Grid selector and a snap toggle. Undo/redo. Central shortcut table that the menus read from.
- `AudioEngine` with the spessasynth implementation, the bundled soundfont, auditioning on place and select. The YDP Grand Piano file is bundled as SF3, converted with sf3convert (see `THIRD_PARTY_NOTICES.md`), with its license in `resources/soundfonts/` before this slice. Then the open item on soundfont key range in §7 is resolved.
- After slice 5 (maintainer feedback): Ctrl-click toggles, Shift-click selects a box and Ctrl + drag copies (`UI_SPEC.md` §6.2).
- Chunk 5 (maintainer feedback): even note lanes in the falling view, darker notes on black keys, and sticky new-note length. After review: the digit keys 1–7 set the new-note length and Shift+1–7 the grid.
- **Smoke test:** create notes.
- **Done:** you can write a short piece in either view, undo mistakes, and hear notes as you place them.

### Slice 5: Arrangement and files
- Hands (D16): active-hand control and modifier-click, reassign, split by pitch, colors plus a non-color cue.
- The Look drawer with hand colors and the color picker (`UI_SPEC.md` §8.2). Recent files show a placeholder icon; thumbnails come in slice 6.
- Tempo, meter and key markers through downbeat tabs, with editing of existing markers (D5, D6, D11, D27). Layout change (D2).
- Save and save as, unsaved-change tracking and a prompt on close, open with the `format` check, file association on all three OSes including macOS `open-file`.
- Settings file (D21), and recent files on the start screen.
- **Smoke test:** save → reopen.
- **Done:** an arrangement with hands, a tempo change, a meter change and a key change survives quitting, including reopening by double-click.

### Slice 6: Showcase
- Showcase screen (D14, D19): full window, native full screen, hiding transport (play, pause, seek, restart), fall speed, one-screen lead-in, ending hold, lit keys, title card, note names spelled from the key (D27), guide lines, opt-in key glow, gradient backgrounds. The Look drawer's Showcase section and Preview button. Start-screen thumbnails.
- The Editor play button with a playhead, Follow Playhead and Go to Measure.
- Engine scheduling and the position clock. Renderer performance requirements (§7).
- First, two steps the new drawing builds on (architecture review, December 2026):
  - The Editor and Showcase share one module for the canvas itself: its size, display scaling and draw loop. Each gives it its own frame to draw.
  - The transform says which way time runs on screen, before the playhead and guide lines are drawn. Until then, callers work it out by measuring made-up notes.
- **Done:** open an arrangement in Showcase and screen-record a clean video from start to finish.

### Slice 7: MIDI and release
- Import and export (§6), including opening a MIDI file straight into Showcase. MIDI fixtures and round-trip tests.
- User soundfont (app-wide setting, fallback plus notice).
- Credits screen. `THIRD_PARTY_NOTICES.md` completed.
- Installers: Windows NSIS, macOS DMG (ad-hoc signed, not notarized; see D26), Linux AppImage, deb and rpm.
- Menu bar review on each OS. On Windows in dark mode, a thin light line shows under the native menu bar. Windows draws it in the window frame, which the page can't paint over. Check Linux menu bars too, then decide whether the native menus stay as they are.
- Hand testing on Linux and macOS comes after the installers and before the release.
- **Smoke test:** export MIDI.
- **Done:** a shippable MVP.

### Stretch goals (post-MVP)
1. **MIDI keyboard input + Practice mode**: the first major post-MVP milestone.
2. Duets (two tracks) and per-track soundfonts.
3. Step entry.
4. Video export (medium, then large; D15).
5. Real-time axis in Showcase (D12).
6. Gradual tempo changes (D6).
7. Insert/delete measures (D11).
8. More effects: sparks, ripple, smoke/mist, image backgrounds, custom gradients, combinations (D20).
9. Update delivery and macOS signing (D22).
10. Per-note spelling override (D27).
11. An overview strip in the Editor that can be turned on or off, showing the whole arrangement at a glance (instead of a "zoom to fit" command).

## 10. Handed to the UI spec

All items below are covered by [`UI_SPEC.md`](UI_SPEC.md). The meter editor's Common list, once open there, was decided on 2026-12-03 (`UI_SPEC.md` §7.3).

- The look of every screen: start screen, Editor, Showcase, dialogs, Credits.
- How users move between the start screen, Editor and Showcase.
- The downbeat tab and how it offers "add tempo change" and "add meter change".
- The meter editor, including the beat-grouping control, the Common list of meters and "3+3+2" typing.
- Hand colors as theme tokens, and the non-color cue.
- Showcase: title card design, note-name styling, guide-line styling, key glow, the preset gradients, and how hidden transport controls reappear.
- Grid selector and the display of durations in musical terms.
- Insertion-point appearance.
- The conflict highlight for refused edits (D10).
- The active-hand control, its shortcut and the other-hand modifier (D16). Not Tab, not right/middle click.
- The key editor (picking tonic and major/minor) on the downbeat tab and in the new-project dialog.
- An effects menu, since effects are opt-in (D19, D20), and the fall-speed control.
- The Editor's input model: tool modes or modeless, and what clicking an empty spot does.
- The import summary and error messages.

## 11. Proposed CLAUDE.md changes

To apply after this spec is approved:
1. **Note fields:** remove `finger`, and the "finger number editing" scope item, per D8.
2. **Model:** a track is a player, the MVP has one track, layouts are 61/88/128, key changes exist as markers, and edits that would create same-pitch overlaps are refused.
3. **Hand assignment:** replace "a configurable split point applied to new and imported notes" with the active hand, reassign, and split by pitch (used once at middle C on import), per D16.
4. **Modes:** Editor / Showcase / Practice, with "playback" and "recording" reserved as in the glossary. Point to this spec's glossary.
5. **First-version scope:** add Showcase (D19, D20), key changes (D27), the start screen with recent files, and project metadata.
6. **Not in first version:** add duets, per-track soundfonts, step entry, video export, real-time axis, gradual tempo, insert/delete measures, further effects, per-note spelling override and update delivery.
7. **MIDI:** "Unassigned" export track, pedal folding on import, meter conversion on import, key-signature events both ways.
8. **Platforms:** macOS is experimental and a direct download only, never the Mac App Store (D26).
9. **Pinned versions and approved dev dependencies** (filled in during slice 1).

## 12. Left to the builder

- Exact TypeScript types, Zod code, file and function names within the `CLAUDE.md` layout.
- The settings file name and shape beyond D21.
- Effect visuals and tuning within D20's rules, and the frame-rate measurement method.
- Exact transport and seek behavior details not covered here, such as seek granularity.
- Which test fixtures to write beyond those required in §6 and `CLAUDE.md`.
