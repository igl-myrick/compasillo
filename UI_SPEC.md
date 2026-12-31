# UI_SPEC.md

The design system and UI spec for Compasillo: how every screen looks and behaves. It is the third companion file, after [`CLAUDE.md`](CLAUDE.md) (rules) and [`ARCHITECTURE_SPEC.md`](ARCHITECTURE_SPEC.md) (decisions, model, slices). It covers everything `ARCHITECTURE_SPEC.md` §10 hands to the UI spec. Terms follow the glossary in `ARCHITECTURE_SPEC.md` §2. If this file and either companion disagree, stop and ask the maintainer.

Status: **approved** by the maintainer, 2026-11-28. Items marked **(call)** were filled in by the drafting agent and approved with the rest; they can still be overturned. The §13 changes have been applied to the companion files and the slice 1 and 2 plans.

Mockups of the chosen designs are in [`docs/ui-mockups/`](docs/ui-mockups/index.html). They are plain HTML files that open offline in any browser. They're shown in system fonts; the app bundles Manrope. Where a mockup and this text disagree, this text wins.

---

## 1. Intent

**What it should feel like:** like the falling-notes piano videos people know, but cleaner, dark and modern. One calm, dark visual language across the Editor and Showcase, so what you write is what your video looks like.

**Who it serves:** beginners who avoid sheet music, and people coming from notation software like MuseScore. Editing must be discoverable by the first group and fast for the second.

**Goals**
- The canvas gets the most room. Chrome is slim, and less-used options live in drawers that slide over the canvas instead of shrinking it.
- Modeless editing: no tool switching. Every common action is one gesture or one key.
- Showcase frames are clean enough to screen-record as-is.
- One set of design tokens drives both the CSS chrome and the canvas.

**Non-goals (MVP)**
- A light theme. Dark only, but tokens are named so light can be added later (§3).
- Anything listed under "Not in the first version" in `CLAUDE.md`.

**Anti-goals** (failures even if everything technically works)
- Helper text that repeats what a control already says. UI copy is terse (§11).
- Silent changes to the user's music. Refused edits are shown, never quietly "fixed" (§6.5).
- React re-rendering per frame, or the canvas querying CSS per frame.

**Constraints:** everything in `CLAUDE.md` applies: offline, bundled assets with licenses, no new dependencies without approval, orientation-independent editing logic, platform-conventional shortcuts and native menus.

---

## 2. Approaches considered

Two choices about how this spec and its tokens are built. The maintainer picked both.

**Where the mockups live**
- **A · HTML mockups in the repo (chosen).** Cleaned-up mockups of the chosen designs in `docs/ui-mockups/`, linked from here, plus text sketches in this file. Offline, versioned with the spec, interactive where it matters.
- B · PNG screenshots in the repo. Easiest to skim on GitHub, but frozen and easily stale.
- C · Both. Most complete, but two copies to keep in sync.

**Token source**
- **A · A TypeScript token module as the single source (chosen).** One module in `renderer/src/` defines every token. At startup it writes them as CSS custom properties on `:root` for the chrome; the canvas reads the same values directly from the module. Per-project hand colors override the hand tokens at runtime (and rewrite their custom properties). The canvas never calls `getComputedStyle` in the draw loop.
- B · CSS as the source, with the canvas reading values through `getComputedStyle` and caching them. Closer to `CLAUDE.md`'s wording, but values are defined in CSS and reparsed in JS, and the cache needs invalidation.

Both satisfy `CLAUDE.md` ("CSS Modules + CSS custom properties for theming"): the chrome is styled only through custom properties either way.

---

## 3. Design tokens

All values live in the token module (§2). Names are grouped by role, not by color, so a light theme can later supply a second value set. Canvas sizes that scale with zoom are given as formulas.

### 3.1 Color

| Token | Value | Use |
|---|---|---|
| `bg.gradientTop` / `bg.gradientBottom` | `#0b1020` → `#16204a` | Editor canvas background, and the Midnight Showcase background |
| `surface.1` | `#121933` | Top bar, bottom bar, rail, drawers, popovers |
| `surface.2` | `#1a2346` | Raised controls, hovered rows, selected segments |
| `surface.inset` | `#0b1020` | Text fields, readouts |
| `border.1` | `#263055` | Dividers, panel borders |
| `border.2` | `#2c3766` | Control borders, popover borders |
| `text.primary` | `#dfe5ff` | Main text |
| `text.muted` | `#8a93b8` | Secondary text, captions, inactive segments |
| `text.faint` | `#5d668c` | Measure numbers |
| `accent` | `#45d3c4` | Primary buttons, focus rings, active rail icon, add tabs, toggles |
| `accent.ink` | `#06201d` | Text on `accent` |
| `accent.focus` | `rgba(69,211,196,.25)` | Focus ring around text fields |
| `danger` | `#ff5d6c` | Conflicts and destructive actions only |
| `danger.gap` | `#0a0f1e` | The dark line inside a conflict outline, so it shows on notes of any color |
| `hand.right` | `#45d3c4` | Right-hand notes (default; per-project override) |
| `hand.left` | `#f4a259` | Left-hand notes (default; per-project override) |
| `hand.unassigned` | `#7a849f` | Unassigned notes (default; per-project override) |
| `hand.*.ink` | derived | Text and side bars on a note: the hand color darkened to about 22% lightness, same hue (defaults: right `#0a3a35`, left `#4a2606`) **(call: derived, so custom colors get matching ink)** |
| `hand.*.black` | derived | Fill of notes on black keys: the hand color at HSL lightness − 0.14, same hue and saturation **(call: derived, so custom colors get a matching shade; tuned by eye)** |
| `grid.downbeat` | `rgba(200,210,255,.22)` | Downbeat lines |
| `grid.downbeatChanged` | `rgba(200,210,255,.32)` | Downbeat lines that carry a change label |
| `grid.beat` | `rgba(160,180,255,.07)` | Beat and subdivision lines; also Showcase guide lines |
| `grid.blackKeyLane` | `rgba(0,0,0,.18)` | Shading of black-key columns/rows |
| `label.change` | `rgba(223,229,255,.55)` | Inline change labels |
| `select.outline` | `#ffffff` | Selection outline, box-select border |
| `select.box` | `rgba(255,255,255,.06)` | Box-select fill |
| `note.hover` | `rgba(255,255,255,.14)` | Brightening of a hovered note |
| `scrim` | `rgba(5,8,18,.7)` | Dimming behind a dialog |
| `playhead` | `#ffffff` | Playhead handle, and its line while dragged |
| `playhead.quiet` | `rgba(255,255,255,.32)` | Playhead line at rest |
| `insertion` | `text.primary` | Insertion-point outline (dashed) |
| `key.white` / `key.black` / `key.frame` | `#e8ebf3` / `#0f1426` / `#2a3360` | On-screen keyboard |
| `key.whiteHeld` / `key.blackHeld` | `#bcc2d2` / `#3d4560` | A key held with the mouse on the on-screen keyboard |

Teal is both the accent and the default right-hand color. That's why selection, playhead and insertion point are white or neutral, never teal: they must not read as "right hand".

### 3.2 Showcase backgrounds

| Preset | Value |
|---|---|
| **Midnight (default)** | linear, top to bottom, `#0b1020` → `#16204a` |
| Solid | `#10162e` |
| Dusk | `#120c22` → `#2a1846` |
| Deep sea | `#061417` → `#0c2f33` |
| Ember | `#140d0b` → `#2d1a14` |

### 3.3 Type

- **Font:** Manrope (SIL OFL 1.1), bundled as font files with its license (§13). Weights 400, 500, 600, 700, 800. Fallback `system-ui, sans-serif`.
- **Scale (call):** 11 (labels, measure numbers), 12.5 (controls, body), 13 (popover titles), 15 (dialog titles), 18 (section headings), 24 (start-screen actions), 32+ (title card, scales with window).
- Numbers that change (position readout, tempo, velocity) use tabular figures.
- **Music symbols ♩ ♪ ♯ ♭ (and ♩. for dotted) are drawn as vector paths**, in both the chrome (inline SVG) and the canvas (Path2D), not as font glyphs. Manrope has no music glyphs, and system fallbacks vary per OS.

### 3.4 Shape, spacing, motion (call)

- Spacing on a 4px base: 4, 6, 8, 10, 12, 14, 16, 24.
- Chrome radii: 4 (small chips), 6 (buttons, fields), 8 (panels), 10 (popovers, dialogs).
- **Note corner radius:** `round(0.12 × white-key width)`, clamped to 2–6px. In both views and Showcase. (Maintainer chose "4px at mockup scale", between rounded and square.)
- Notes have a subtle left-to-right sheen: white at 18% fading to 0 at mid-width.
- Popovers and dialogs: `0 14px 36px rgba(0,0,0,.6)` shadow. Drawers: `-18px 0 40px rgba(0,0,0,.45)`.
- Motion: 120 ms for hovers and popovers, 180 ms for drawers, 400–600 ms fades in Showcase. Honor `prefers-reduced-motion` by cutting chrome animations to instant (Showcase fades stay, since they're content).

---

## 4. Screens and navigation

| Screen | Reached from | Leaves to |
|---|---|---|
| Start screen | App launch; Close Arrangement (Ctrl+W); ‹ Start in Editor | Editor (New, Open, Import, a recent file); Showcase (a recent file's Showcase ▶; opening a MIDI file straight into Showcase, D14) |
| Editor | Start screen; ‹ Editor in Showcase | Showcase (top-bar button, View › Showcase ▸ Start from Beginning F5 or Start from Current Location Shift+F5, Look drawer's Preview); Start screen |
| Showcase | Editor; Start screen | Wherever it was opened from (the back button reads "‹ Editor" or "‹ Start") **(call)** |

**Opening a MIDI file straight into Showcase (call):** the start screen's Import MIDI… button has a small ▾ with "Import into Showcase". The import lives in memory as an unsaved project (D14). From that Showcase, "‹ Editor" opens it in the Editor; "‹ Start" (Esc) leaves it, and since it was never saved this asks Save / Don't Save / Cancel like any new arrangement.

Leaving an arrangement with unsaved changes (‹ Start, Close, Quit, opening another file) asks **Save / Don't Save / Cancel** in a native dialog. This is the one confirm the app needs, since unsaved work can't be undone.

Dialogs: New arrangement, Meter editor, Settings, Credits & Licenses, Go to Measure, plus native file and message dialogs. Drawers (Editor): Project, Look, Shortcuts. Popovers: tab popup, tempo editor, key editor, split by pitch, color picker.

---

## 5. Start screen

Mockup: [`start-and-new-project.html`](docs/ui-mockups/start-and-new-project.html).

```
                     ◆ Compasillo

   [ + New arrangement ] [ Open… ] [ Import MIDI… ]

   Recent
   ▢ River Flows in You   ~/Music/river.cmps    2 days ago  [Showcase ▶] ×
   ▢ Etude in C           ~/Music/etude.cmps    last week   [Showcase ▶] ×
   ▢ Old idea (missing)   ~/Desktop/old.cmps                [Remove]

   Settings · Credits · v0.1.0
```

- Centered wordmark. The wordmark styling is a **placeholder** for the maintainer to replace. The name comes from the single name constant.
- No tagline. One may be added later, only once the maintainer has chosen and approved it (`ARCHITECTURE_SPEC.md` §9).
- Three large actions. Recent list rows: thumbnail, title, path, date, and **Showcase ▶**. Clicking the row opens the Editor.
- Each row ends in a quiet **×**, "Remove from recent files". It only takes the file off the list; opening the file again brings it back.
- Missing files (D21) are dimmed and show **Remove** instead of Showcase and the ×.
- Footer: Settings · Credits · version.
- The thumbnail is a small render of the arrangement's opening in falling-notes style **(call: generated when a file is saved or opened, and stored in the app's cache folder, not in the project file)**.
- A file with no thumbnail yet shows a plain placeholder icon.

### 5.1 New-arrangement dialog

```
 New arrangement
 Title      [ Untitled              ]
 Composer   [                       ]   Arranger [            ]
 Keyboard   ( 61  C2–C7 | 88  A0–C8 | 128  Extended )
 Meter      ( 4/4 | 3/4 | 12/8 | More… )
 Key        [ C ▾ ] ( Major | Minor )
 Tempo      ♩ = [ 120 ]
                                      [Cancel] [Create]
```

- Title is required and defaults to "Untitled". Composer and arranger are optional.
- Keyboard defaults to 88.
- Meter quick picks are **4/4, 3/4, 12/8**. **More…** opens the meter editor (§7.3), where every other meter and beat grouping lives.
- Key: tonic dropdown listing the same 13 keys as the key editor (§7.4), each with its sharps/flats count, plus Major | Minor **(call: dropdown here instead of the key grid, to keep the dialog compact)**. No helper text under it.
- Tempo defaults to ♩ = 120.

---

## 6. Editor

Mockups: [`editor.html`](docs/ui-mockups/editor.html), [`editor-states.html`](docs/ui-mockups/editor-states.html).

### 6.1 Layout (B1)

```
┌ ‹ Start  River Flows in You •        (Falling | Roll)   [Showcase ▶] ┐
│                                                                  │≡ │
│                       canvas (falling notes                      │◐ │
│                        or piano roll)                            │⌘ │
│                                                                  │  │
│▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁ on-screen keyboard ▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁│  │
└ ⏮ ▶  12 · 3 · 1  ♩=88 │ ♪ Eighth ▾ 🧲 │ (L|R) │ ↶ ↷ │ − zoom + ┘──┘
```

- **Top bar (slim):** ‹ Start, title with an unsaved dot, Falling | Roll switch, Showcase button.
- **Bottom bar, next to the keyboard:** transport (back to start, play/pause), position readout (measure · beat · subdivision), current tempo, Grid selector with the snap button, new-note length, active hand L | R, undo/redo, zoom. The readout's third number is the sixteenth within the beat.
- **Right icon rail (40px):** Project, Look, Shortcuts. Each opens a **drawer that slides over the canvas** (about 330px). Clicking the icon again or Esc closes it. Only one drawer at a time.
- **Selection strip:** floats just above (falling) or beside (roll) the selection, without covering it: velocity, hand L | R | –, Split…. It hides while dragging and during playback.
- In piano roll the keyboard is on the left and the bars are the same.

### 6.2 Input model (modeless)

| Gesture | Result |
|---|---|
| Double-click empty | Place a note at the new-note length, in the active hand |
| Alt + double-click empty (Option on macOS) | Place it in the other hand |
| Click empty | Set the insertion point (snapped), clear the selection. It is forgotten when you select notes yourself (click, Ctrl-click, Shift-click, box, Select All, "Select them") or copy them by dragging, and only hidden while notes are selected by a paste or undo |
| Ctrl-click or Shift-click empty | Nothing, so a missed click keeps the selection. Double-clicking with either key held does nothing extra |
| Drag on empty | Box select (Ctrl + drag or Shift + drag adds). The box starts at a place in the music, so scrolling or zooming while dragging stretches it from there, and notes scrolled out of view stay selected. The view doesn't scroll by itself at the edges **(call: maintainer)** |
| Press a key on the on-screen keyboard | Plays it until release, in both views. Dragging to another key plays that one instead, and leaving the keyboard stops the sound. It never changes the arrangement. While Split is open, it sets the split pitch instead (§6.6) |
| Click a note | Select only that note |
| Ctrl-click a note (Cmd on macOS, here and below) | Add it to or remove it from the selection, when the button is released |
| Shift-click a note | Select everything the box around the starting note and this one touches, by box select's rule. The starting note is the last one clicked, and it stays the same for further Shift-clicks. It counts only while it is selected; otherwise a lone selected note is the start, and with neither only the clicked note is selected |
| Ctrl + Shift-click a note | Add that box to the selection |
| Double-click a note | Select it |
| Drag a note's body | Move the selection |
| Ctrl + drag a note | Copy: the originals stay and the copies follow the pointer, with the copy cursor. A selected note copies the whole selection, an unselected one only itself. Copies keep hand, length and velocity and snap like a move. On release they become the selection, in one undo step. A copy that would overlap any same-pitch note, its original included, is refused as a whole and shown like other conflicts (§6.5). Dropped back where it started, it does nothing |
| Drag a note's end edge | Resize. Only the end edge resizes: the top in falling view, the right edge in piano roll. The grab zone is in screen pixels and straddles the edge: about 6px past the end and 2px inside, the inside part never more than a quarter of the note's length, so even very short notes keep almost all of their length for moving. When another note on the same key starts exactly where this one ends, the seam gets a 3px strip on each side for resizing the earlier note; the rest of the later note moves it as usual. Nothing is drawn for the zone; the resize cursor is the only cue. A double-click inside the zone grabs the edge instead of placing a note |
| Alt held while dragging | Flip snap for this drag only. **Linux:** some desktops use Alt-drag to move windows; flag both Alt gestures for manual Linux testing (E/R and the menu remain the fallback for hands) |

- **Empty-state hint:** "Double-click to place your first note." centered on the canvas whenever the arrangement has no notes. It disappears when a note exists and returns if all notes are deleted.
- **Auditioning** on place and select follows the Preview Note Audio setting. The on-screen keyboard plays whether the setting is on or off, and during playback **(call: maintainer)**.

### 6.3 Grid and snap

- **The grid is always drawn**, following the meter and beat groups. The Grid selector sets its value: the 13 grid values of D7 (whole, half, quarter, eighth, sixteenth, 32nd, 64th, and the triplet of each except whole). There is no "no grid": D7's "no grid" becomes "snap off" (below); in the slice 2 code that is `GridSetting = 'none'`, with the last `GridId` still drawn.
- When zoomed out so far that lines at the grid value would be closer than about 6px, the finer lines fade out. Beat and downbeat lines always stay.
- **Snap** is a separate toggle, on by default. With snap on, placing, moving and resizing land on grid lines (a moved note's start snaps to a line). With snap off, starts and resized ends land on the exact tick and the grid stays as a guide **(call: resize is free too, unlike D7's "no grid" duration snapping, since the maintainer wants notes placeable off the grid)**. Double-click still places a note at the new-note length.
- **New-note length:** a quarter to start, and separate from the grid. The digit keys 1–7 and Triplet (Ctrl+3) set it, like MuseScore's duration keys, and resizing a note sets it to that note's length. Picking a grid value doesn't change it. The bottom bar shows it as 'New notes: {length in musical terms}'. It lasts for the session **(call: maintainer, chunk 5 review: each key sets one thing; the digits follow MuseScore so step entry can reuse them)**.
- Arrow keys move by one grid value whether snap is on or off.
- The grid value and snap state are saved as the D21 grid preference.
- The Grid selector shows a vector note symbol plus the name ("♪ Eighth", "♪³ Eighth triplet").

**Durations in musical terms:** the selection strip shows a selected note's length as musical values ("dotted quarter", "1 measure + eighth"). A length that matches no combination of grid values shows the nearest with "~" ("~ eighth"). With several notes of different lengths: "mixed".

### 6.4 Markers in the grid

Mockup: [`markers.html`](docs/ui-mockups/markers.html).

- No marker lane in either view. Measure numbers are small and `text.faint` at the start of each downbeat line.
- **Add tab:** an `accent` tab sits on the left end of every downbeat line (the top end in piano roll), at about 45% opacity until hovered. It is 28×4px, centered across the line, with a 3px step under its far end on the earlier-time side (below in falling notes, left in piano roll) whose inner side is a 45° diagonal. On a line at the note area's edge (measure 1 at the start) the body rests just inside the edge and only the step is hidden behind the keyboard, and the tab can still be hovered 8px into the area. Hovering opens the tab popup (§7.1). The popup may cover notes while open.
- **Change labels:** on downbeat lines that carry a change, the text is set into a gap in the line, starting 6px past the add tab (near the line's start, where notes cross it less often than mid-line). Format, in this order, comma-separated: tempo, meter, key, e.g. "♩=88, 3/4, C♯m" (minor as "m"). Labels and all grid lines are drawn **behind notes** at reduced opacity, so notes crossing them stay fully visible and the label still reads around them. A click on a note goes to the note; otherwise a click on the label opens the tab popup.
- **Mid-measure tempo (imported, D6):** a hollow notch at the exact tick, at the left edge (top in roll). Hover shows "♩=92, mid-measure". Click opens the tempo editor.
- Measure 1's tempo, meter and key can be edited but not removed.
- Keyboard path: Edit › Add Tempo / Meter / Key Change… opens the tab popup at the measure of the earliest selected note, else of the insertion point, else the first measure on screen.

### 6.5 Small states

| State | Appearance |
|---|---|
| Hover note | Brightens by a 14% white overlay |
| Hover end edge | The resize cursor only; nothing is drawn (zone in §6.2) |
| Selected | 2px white outline inside the note. The fill keeps its hand color |
| Box select | Dashed white rectangle, white fill at 6%. Notes highlight as soon as the box touches them |
| Insertion point (D23) | Dashed `insertion` outline at (tick, pitch), as long as a new note. Not drawn while any note is selected, so only one place looks current. No line across the grid: that is the playhead's **(call: maintainer, slice 5)** |
| Playhead | A quiet 1px line across the grid (`playhead.quiet`). In the falling view it isn't drawn while the playhead is at the keyboard, whose edge shows the same thing **(call: maintainer, slice 6)**. With the pointer near its left end (top in roll) a small white cap appears. Dragging the cap seeks, snapped when snap is on, and the line turns solid white, 1.5px, meanwhile |
| **Conflict (D10)** | While a drag, place, resize or paste preview would overlap a same-pitch note: the note(s) being moved turn `danger` red at 60% opacity; each note they'd hit keeps its color. Both get the conflict outline: 2px `danger` with a 2px `danger.gap` line just inside it (thinner on small notes), so it shows on red notes too **(call: maintainer, slice 5)**. A short message by the pointer ("Would overlap another D4") and the not-allowed cursor. A dashed outline marks where the moved notes return if released. Releasing changes nothing and creates no undo step |
| Hand side bars (accessibility) | When on: a dark (`hand.*.ink`) 3px bar inside the note's left side for left hand, right side for right hand, none for unassigned. Hidden if the note is narrower than about 10px |
| Held key | A white key turns slightly darker (`key.whiteHeld`) and a black key slightly lighter (`key.blackHeld`), with no hand color **(call: maintainer)** |
| Note on a black key | Filled with `hand.*.black` instead of the hand color |

**Refused edits without a drag (call):** a double-click that places a note, paste (D23 places immediately, no preview), Duplicate, and arrow-key moves either apply at once or are refused at once. When refused, nothing changes and the notes they would hit flash the conflict outline for about 1 s, with the same short message near the selection. This keeps the "refusals are never a mystery" rule for these edits.

**Duplicate (call):** copies the selection and places the copies right after the selection's last end tick, same pitches and hands; the copies become the selection.

Notes are **not** shaded by velocity; shading would compete with hand colors.

During playback the view follows the playhead when View › Follow Playhead is on (default on) **(call: falling view keeps the playhead at the keyboard edge; piano roll pages when the playhead nears the right edge)**. Scrolling by hand stops the view following until the next play.

**Playback in the Editor (calls):**
- It stops at the end of the last note. Play at or past that point starts from the beginning. With no notes, Play is disabled.
- Playing from the middle of a held note restarts that note.
- Editing while playing is allowed. Note previews are silent, and hovering a tab doesn't open its popup.
- If the soundfont is missing or audio fails, playback still runs, silently.
- Space presses a button that was focused with the keyboard. Otherwise it plays or pauses.

### 6.6 Selection strip

- **Velocity:** number field 1–127 showing the shared value or "mixed". Typing sets all selected notes; ▲▼ (and arrow keys in the field) nudge them all by the same amount, clamped.
- **Hand:** L | R | – buttons (Shift+E / Shift+R / Shift+Y).
- **Split…:** opens the split-by-pitch popover: "Split at C4" with ▲▼, or click a key on the on-screen keyboard to set it. A line marks the split pitch and selected notes recolor live as a preview. Below the pitch → left. Apply is one undo step.

### 6.7 Zoom and scroll

- **Time axis:** zoom with the bottom-bar − / + buttons, Ctrl+= / Ctrl+−, or Ctrl + mouse wheel (centered on the pointer). Scroll with the wheel (falling view) or Shift + wheel / horizontal wheel (piano roll). Zooming out stops where notes are still readable, about 27 measures of 4/4 in the falling view at the default window size, so there is no "zoom to fit" command **(call: maintainer)**.
- **Key axis, falling view:** always fits every key of the layout to the canvas width, like Showcase. No key-axis zoom or scroll. Notes fall in 12 even lanes per octave, like the back of a real piano's keys. White key fronts on the keyboard keep their full width, and black keys sit on their lanes (7⁄12 of a white key wide). The same holds in Showcase.
- **Key axis, piano roll:** a fixed comfortable key height **(call: about 14px at 100% UI scale)**, scrolling vertically with the wheel. On open, it centers on the arrangement's pitch range (middle C when empty). If the whole layout fits at that height, there's no scrolling.
- **Showcase:** always fits every key to the window width.
- Note radius and note-name size come from the white-key width (falling view, Showcase) or key height (piano roll).

---

## 7. Popovers and dialogs in the Editor

Mockups: [`marker-editors.html`](docs/ui-mockups/marker-editors.html), [`meter-editor.html`](docs/ui-mockups/meter-editor.html).

Popovers anchor to the line or control they belong to. Enter applies, Esc cancels, and clicking outside cancels **(call)**.

### 7.1 Tab popup

Title "Measure N". Changes already on this line are listed first, highlighted, each with edit ✎ and remove ✕ (no ✕ on measure 1). Types not on this line show as "+ Tempo change", "+ Meter change", "+ Key change", with no current value. Remove is one undo step, no confirmation.

### 7.2 Tempo editor

```
 Tempo · measure 9            ✕
        ♩ = [ 88 ] ▲▼
           [ Tap ]
 Remove           [Cancel] [Apply]
```

- The number is selected on open: type and press Enter. ▲▼ and arrow keys step by 1, Shift by 10. Two decimals allowed.
- **Tap** sets the tempo from the average interval of the last few taps (call: last 4 taps, reset after 2 s without a tap).
- The 10–400 range is not shown. Outside it, Apply is disabled and the reason appears in its place.
- **Units follow D6:** the field shows and edits tempo in the beat's note value when all beats are equal (♩ = 88 in 3/4, ♩. = 60 in 6/8, 𝅗𝅥 = 60 in 2/2), otherwise in the denominator's value (♪ = 240 in 3+3+2/8). The note symbol before "=" changes accordingly. The value is converted to quarter notes per minute on Apply (stored per §4, rounded to two decimals); the 10–400 check applies to the stored value, and the error states the limits in the displayed unit. The same display rule is used for change labels ("♩.=60") and the bottom-bar tempo readout.
- A mid-measure notch opens the same editor titled with its position ("measure 5, beat 2½").

### 7.3 Meter editor

A dialog, 360px wide, opened from More… in the new-arrangement dialog and from the tab popup.

```
 Meter · measure 9                         ✕
 ( Number | Group )        Common
    ┌────┐                 [ 4/4 ] [12/8 ]
    │ 7  │                 [ 3/4 ] [ 9/8 ]
    ├────┤                 [ 2/4 ] [ 6/8 ]
    2  4  8  16            [ 2/2 ] [ 5/8 ]
    = 7 · one digit per group
 Remove                       [Cancel] [Apply]
```

- Left: a Number | Group switch and a stacked signature. The top box holds the numerator; the bottom row (2, 4, 8, 16) picks the note value.
  - **Number:** 1–31.
  - **Group:** digits only, each digit becomes a group and plus signs appear automatically ("223" → 2+2+3). If the user types "+" or a space, only explicit separators count, so multi-digit groups are possible ("12+11+10"). Backspace removes a digit and its plus. Groups 1–31 each, 2–8 groups, total ≤ 248 (D5). The hint under it shows the total.
  - Invalid input disables Apply with the reason in its place.
- Right: **Common**, plain "4/4"-style labels, 2 per row. Clicking one sets the meter and clears any grouping.
- Remove only appears when editing an existing change (never on measure 1).
- The Common list is **4/4, 3/4, 2/4, 2/2** in the left column and **12/8, 9/8, 6/8, 5/8** in the right, row by row as drawn above (maintainer, 2026-12-03). 7/8 was left out so the list fills an even grid. The list can still be revised as a content decision.

### 7.4 Key editor

```
 Key · measure 9                 ✕
 ( Major | Minor )
 [C –] [G 1♯] [D 2♯] [A 3♯]
 [E 4♯] [B 5♯] [F♯ 6♯] [G♭ 6♭]
 [D♭ 5♭] [A♭ 4♭] [E♭ 3♭] [B♭ 2♭]
 [F 1♭]
 Remove              [Cancel] [Apply]
```

- 13 keys in circle-of-fifths order, each with its sharps/flats count. F♯ and G♭ are both offered because they spell differently. 7-sharp and 7-flat keys are not offered (same sounds as D♭ and B). **(call)** If the current key is one of them (only possible through import), it appears as a 14th, selected button so it can be kept; once another key is applied it's gone from the list.
- Minor relabels the grid with the relative minors: A, E, B, F♯, C♯, G♯, D♯, E♭, B♭, F, C, G, D.
- No preview line and no helper text.

### 7.5 Other dialogs

- **Go to Measure** (Ctrl+G): one number field; Enter moves the playhead and view. A number outside the scrollable measures disables Go, with the range in its place.
- **Unsaved changes:** native Save / Don't Save / Cancel (§4).

---

## 8. Drawers

### 8.1 Project

- **Title** (required), **Composer**, **Arranger**. Each field edit is one undo step, committed on blur or Enter. Clearing the title shows "Title required" and keeps the previous title.
- **Keyboard:** 61 | 88 | 128. If shrinking would leave notes outside the range, that option is unavailable and a line beneath says why, with a button: "12 notes are outside 61 keys (measures 4–9). [Select them]". Select them selects those notes (D2: refuse and say where).
- Starting tempo, meter and key are not here; they are measure 1's markers.

### 8.2 Look

Mockup: [`look-drawer.html`](docs/ui-mockups/look-drawer.html). Colors can be changed only here.

- **Hand colors:** Left, Right, Unassigned swatches, and "Reset to defaults". A swatch opens the color picker:
  - A saturation/brightness square and a hue strip (drag either; arrow keys nudge).
  - 18 presets that read well on dark backgrounds.
  - A hex field and a "Default" button for that hand.
  - Built in the app (no OS color dialog, no new dependency).
  - Changes show live. They're saved in the project, one undo step per committed color.
  - No warning for similar or identical colors.
- **Showcase** (every D19 setting):
  - Background: the five presets as swatches (§3.2).
  - Toggles: Title card, Note names, Guide lines, Hand side bars.
  - Effect: None | Key glow (the effects menu D20 asks for; future effects join this control).
  - Fall speed: a Fast–Slow slider over `fallSeconds` 1–10, with the readout "Notes take 3 s to fall".
  - These settings only affect Showcase; the Editor always uses Midnight. Hand colors affect both.
- **Preview in Showcase ▶** at the bottom.

### 8.3 Shortcuts

A read-only list of every shortcut, grouped (Hands, Grid, Editing, Playback, View, File), generated from the central shortcut table (§10). Also opened by Help › Keyboard Shortcuts and Ctrl+/.

---

## 9. Showcase

Mockup: [`showcase.html`](docs/ui-mockups/showcase.html). Full window; native full screen through the button or F11.

- **Opening:** Showcase waits on its first frame with the controls showing, unless "Auto-play when Showcase opens" is on (§12). It starts from the beginning, or from the Editor's playhead with Start from Current Location, which skips the title card and lead-in. Restart, Home and the scrubber still reach the beginning. Leaving puts the Editor's playhead back where it was, and leaves full screen if Showcase entered it.
- A file whose overlaps were repaired on loading opens in the Editor instead, so its notice is seen **(call)**.
- **Title card** (when on): centered on the background, with the keyboard already visible below. Title in Manrope 800; a short `accent` rule (about 44px at 1080p, scaling with window); composer; "arranged by …". Only filled-in fields appear. It holds **3 s, then fades out over 0.6 s (call)**, then the one-screen lead-in starts (D19).
- **Notes:** same shape, radius and sheen as the Editor, in the project's hand colors. **Guide lines** (when on): `grid.beat` color, 1px, at B|C and E|F boundaries and every downbeat (D19). The pitch lines fade in as the title card fades out. Change labels, add tabs, measure numbers and the playhead are never drawn.
- **Note names** (when on): inside each note near its leading edge (the end that reaches the keys first), Manrope 700, in the hand's ink color, sized from the key width. ♯/♭ drawn as vectors. Hidden on notes too short to fit the name **(call: when the note is shorter than 1.6 × the text height)**.
- **Hand side bars** (when on): as in §6.5.
- **Key glow** (when on): a soft radial bloom in the hand color rising from each pressed key. Pressed keys are tinted in the hand color whether glow is on or off.
- **Controls:** hidden while playing. Moving the mouse shows a floating bottom bar (restart, play/pause, current time, scrubber, total time), **‹ Editor** (or ‹ Start) top-left and **Full screen** top-right. They fade after 2 s without movement, playing or not, and as soon as playback resumes; keyboard focus on a control keeps them up. Dragging the scrubber pauses the sound while the picture follows, then carries on if it was playing. The cursor hides with them. Space, Home and Esc work with nothing showing (Esc leaves full screen first, then Showcase).
- **Ending:** after the last note, 2 s of empty screen with unlit keys, then playback stops and the controls appear.
- Opening Showcase never dirties the project (D14).
- An arrangement imported straight into Showcase shows both **‹ Start** and **‹ Editor**, until it has been opened in the Editor. Esc is ‹ Start.

---

## 10. Menus and shortcuts

Ctrl means Cmd on macOS. Keys in *italics* are **position-based** (§10.2).

### 10.1 Native menus

- **App menu (macOS only):** About, Settings… (Cmd+,), Hide, Quit.
- **File:** New (Ctrl+N), Open… (Ctrl+O), Open Recent ▸, Import MIDI… (Ctrl+I), Export MIDI… (Ctrl+E), Save (Ctrl+S), Save As… (Ctrl+Shift+S), Close Arrangement (Ctrl+W). On Windows/Linux also Settings… (Ctrl+,) and Exit.
- **Edit:** Undo (Ctrl+Z), Redo (Ctrl+Shift+Z; also Ctrl+Y on Windows/Linux), Cut, Copy, Paste, Duplicate (Ctrl+D), Delete (Del/Backspace), Select All (Ctrl+A), Deselect (Esc), Add Tempo / Meter / Key Change…
- **Notes:**
  - Active Hand ▸ Left *E*, Right *R*, Flip *T*
  - Set Hand ▸ Left *Shift+E*, Right *Shift+R*, Flip *Shift+T* (unassigned stays unassigned), Unassigned *Shift+Y*
  - Split by Pitch…
  - Note Length ▸ 64th *1*, 32nd *2*, Sixteenth *3*, Eighth *4*, Quarter *5*, Half *6*, Whole *7*, Triplet *Ctrl+3* (unavailable on Whole, and when the length is not one grid value or its triplet; then no length is checked)
  - Grid ▸ 64th *Shift+1*, 32nd *Shift+2*, Sixteenth *Shift+3*, Eighth *Shift+4*, Quarter *Shift+5*, Half *Shift+6*, Whole *Shift+7*, Triplet *Ctrl+Shift+3* (unavailable on Whole)
  - Snap to Grid *G*
- **View:** Falling Notes / Piano Roll (switch: Ctrl+Shift+F), Zoom In (Ctrl+=), Zoom Out (Ctrl+−), Follow Playhead, Project…, Look…, Showcase ▸ Start from Beginning (F5), Start from Current Location (Shift+F5), Full Screen (F11; Ctrl+Cmd+F on macOS).
- **Playback:** Play/Pause (Space), Back to Start (Home), Go to Measure… (Ctrl+G), Preview Note Audio.
- **Help:** Keyboard Shortcuts (Ctrl+/), Credits & Licenses; About on Windows/Linux.

On the start screen, items that need an open arrangement are disabled. Showcase has no menu bar in full screen.

**Arrow keys** move the selection in the direction the arrow points on screen: in falling view ↑/↓ move in time and ←/→ in pitch; in piano roll the reverse. One grid value or one semitone per press; Ctrl+arrow moves an octave or a measure. The view decides only which axis an arrow means; the command receives Δtick and Δpitch (orientation-independent, per `CLAUDE.md`).

The note-length keys 1–7 match MuseScore's duration keys, and Ctrl+3 matches its triplet key, so step entry (post-MVP) can reuse them. The grid uses the same keys with Shift.

### 10.2 Position-based vs letter-based keys

- **Position-based** (matched on `KeyboardEvent.code`): Compasillo's own editing keys: E, R, T, G, Shift+E/R/T/Y, the digits 1–7 and Shift+1–7, and the two Triplets (Ctrl+3 and Ctrl+Shift+3; Cmd on macOS: the modifier plus the physical 3 key). They stay in the same physical place on every layout (on AZERTY the digits work without Shift).
- **Letter-based** (matched on the character, per each OS's convention): standard commands such as Ctrl+Z, C, V, S, O and everything in the File and Edit menus.
- **Labels** in tooltips, menus and the Shortcuts drawer show the character on the user's own keyboard for position-based keys, through Chromium's keyboard-layout map, falling back to US labels when unavailable. Labels refresh when the window regains focus.
- Native menu items for position-based keys display the shortcut without registering it (Electron's `registerAccelerator: false`); the renderer handles the key. **Platform-specific: flag for manual testing on macOS and Linux.**
- One central shortcut table (`CLAUDE.md`) defines every binding, its kind (position or letter), and its menu item; menus, handlers and the Shortcuts drawer read from it.
- Every button's tooltip includes its shortcut: "Left hand (E)".

---

## 11. Copy and messages

**Rules:** short, plain, sentence case. No helper text that repeats a control's label or options. Limits appear only when broken, as the reason an action is disabled. The app name is never written literally; it comes from the single name constant (shown here as [app]).

**Review:** all in-app text needs the maintainer's approval before a slice is done (`ARCHITECTURE_SPEC.md` §9). That includes the wording in this file, which is a starting point.

**Import banner** (slim, top of Editor, after a MIDI import; ✕ dismisses): "Imported 1,204 notes", or "Imported 1,204 notes with warnings". **View summary** opens the list below it, and shows only when the list has something in it.

**Import summary**, warnings first. These are warnings, for music that was lost or may sound different:
- "3 notes overlapped another note of the same pitch and were trimmed or removed."
- "Measure 5: tempo 480 BPM changed to 400 BPM."
- "Measure 9: meter 255/8 isn't supported and was left out."
- "2 meter or key changes were moved to the next measure start."
- "42 drum notes were left out."
- "4 notes past the length limit were cut short or left out."
- "Some notes are outside the soundfont's range and may be silent."

These are listed without a warning, since nothing was lost:
- "The pedal was folded into note lengths."
- "Tempo changed from 480 to 240, with note lengths halved to match."
- "Measure 9: meter 5/1 converted to 10/2."
- "Hands were split at middle C."
- "The higher part was set as the right hand."

**Repaired on open** (same banner style): "There was a problem while loading (overlapping notes), and some notes were trimmed. Save to overwrite."

**Missing soundfont** (banner at startup): "Your soundfont wasn't found. Using the built-in piano. [Choose…]"

**Can't open** (native dialog, one line plus OK):
- "This file isn't a [app] project."
- "This MIDI file couldn't be read."
- "This MIDI file has no notes to import."
- "This soundfont couldn't be loaded."
- "This soundfont is too large. It must be under 2 GB."
- "This computer doesn't have enough memory for this soundfont." (over a quarter of its memory)
- "This project was made with a newer version of [app]."
- "This file couldn't be opened." plus the system reason, for I/O errors.

---

## 12. Settings and Credits

**Settings** (dialog; File › Settings… or the macOS app menu, and the start-screen footer):
- **Sound:** soundfont name, Choose…, Use built-in.
- **Editing:** Preview note audio (on/off, default on).
- **Showcase:** Auto-play when Showcase opens (off by default).
- **Accessibility:** Hand side bars (off by default). Applies in the Editor; Showcase uses its own per-project toggle, since a video's viewers can't change the creator's settings.
- Grid value and snap are remembered automatically (D21) and have no control here.

**Credits & Licenses** (dialog; Help menu and start-screen footer):
- App name, version, "Licensed under GPL v3" with the full license text expandable.
- One row per third-party item: name, license, author. Each expands to its full license text, bundled with the app so it works offline. Includes Manrope (OFL) and the YDP Grand Piano soundfont with its CC BY 3.0 attribution, source, license link and whether it was changed.

---

## 13. Proposed changes to the companion files

Approved with this spec and applied on 2026-11-28 (item 10's font files are still for the maintainer to add, and item 11 lands in the slice 1 `.gitignore`).

**`ARCHITECTURE_SPEC.md`**
No project file has shipped and no code exists yet, so changes 1–3 go **straight into schema v1** with no migration **(call)**; the slice 2 plan (`docs/superpowers/plans/2026-11-27-slice-2-core-logic.md`) is updated to match before it runs.

1. **D19 background:** `background` becomes a preset ID: `'midnight' | 'solid' | 'dusk' | 'deepSea' | 'ember'`, default **`'midnight'`**. "Solid" is the flat preset (`#10162e`). Replaces the slice 2 plan's `{kind:'solid'} | {kind:'gradient', preset}`. Unknown IDs render as Midnight.
2. **D19 / §4 new Showcase field:** `handBars: boolean`, default `false` (side-bar hand cue in Showcase).
3. **§4 hand colors:** per-project colors stored per track, per hand: optional `handColors: { left?, right?, unassigned? }` as `#rrggbb`. Missing means the app default. No validation of similarity.
4. **D7, glossary, slice 3:** "no grid" becomes "snap off"; the grid is always drawn. Glossary **Grid**: "The grid value, drawn as lines and used for snapping when snap is on." Slice 3: "Grid selector and a snap toggle." With snap off, resize is free as well (§6.3). The slice 2 `GridSetting = GridId | 'none'` can stay as the snapping input; the UI passes `'none'` when snap is off.
5. **D21 settings:** the settings file also holds `snap` (with the grid preference), `auditionNotes` and `handSideBars`.
6. **§10:** mark each item as covered by `UI_SPEC.md`, with the Common meter list as an open item.

**`CLAUDE.md`**
7. Companion files: replace "A design system / UI spec follows separately" with a link to `UI_SPEC.md`.
8. Scope / UX: hand colors are per-project and editable in the Look drawer; the non-color cue is the hand side bar, an accessibility setting.
9. Keyboard: Compasillo's own editing shortcuts are position-based, standard commands letter-based (§10.2).

**Assets and repo**
10. **Manrope** font files (OFL 1.1) bundled under `resources/fonts/` (or the renderer's asset folder) with `OFL.txt` alongside and a `THIRD_PARTY_NOTICES.md` entry. The maintainer adds the files; agents don't download them.
11. Add `.superpowers/` to `.gitignore`.

---

## 14. Left to the builder

- Exact component structure, CSS Module names and file names within the `CLAUDE.md` layout.
- Pixel-level spacing within the tokens in §3.
- Exact easing curves, and hover/press shading beyond §3 and §6.5.
- The keyboard-layout-map plumbing and its fallback details (§10.2).
- How the start-screen thumbnail is rendered and cached.
- Tooltip timing and placement.
- Focus order and focus-ring placement, within: every control reachable by keyboard, visible `accent` focus ring.

## 15. Open items

- Wordmark styling on the start screen (placeholder).
- Whether the start screen gets a tagline, and its wording.