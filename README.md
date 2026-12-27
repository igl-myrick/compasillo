# Compasillo

A desktop app for writing piano arrangements right inside a falling-notes piano view.

Existing piano trainers can only play MIDI files made somewhere else, and most MIDI editors are dated and awkward. Compasillo puts the two together. You write and edit an arrangement in a falling-notes view or a piano roll, hear it as you go, and present it as a clean falling-notes performance ready to screen-record. It's meant for beginners who avoid sheet music and for people coming from notation software like MuseScore.

_Compasillo_ (com-pa-SEE-yo) is Spanish for common time, 4/4.

> **Status:** early development. You can write an arrangement in either view with hands, tempo, meter and key changes, play it back, save and reopen it, and present it in Showcase for screen recording. MIDI import and export aren't there yet.

## Planned for the first version

- Write and edit notes in a falling-notes view or a piano roll, with snapping to musical values, undo and keyboard shortcuts.
- Left-hand and right-hand notes, colored by hand.
- Tempo, meter and key changes.
- **Showcase** mode: a full-window falling-notes presentation, built to be screen-recorded, with an optional title card, note names, key glow and background presets.
- Save and open projects (`.cmps`), and import and export MIDI.
- A bundled piano soundfont, or load your own `.sf2` / `.sf3`.
- Fully offline: no accounts, no telemetry, no network use.

Later: MIDI keyboard input with a practice mode, duets, step entry and built-in video export.

## Platforms

- **Windows** 10 and 11 (x64)
- **Linux** x64: AppImage, .deb and .rpm
- **macOS** (Apple Silicon and Intel): experimental. Builds are tested in CI only, and are not notarized. Downloads only, never through the Mac App Store.

## Building from source

You need Node.js 24 and pnpm.

```sh
pnpm install
pnpm dev          # run the app with hot reload
pnpm test         # unit tests
pnpm test:e2e     # end-to-end tests (run `pnpm build` first)
pnpm package      # build installers for your OS into dist/
```

`pnpm typecheck`, `pnpm lint` and `pnpm format` are also available.

## Project documents

- [`ARCHITECTURE_SPEC.md`](ARCHITECTURE_SPEC.md): decisions, the data model and the build plan.
- [`UI_SPEC.md`](UI_SPEC.md): how every screen looks and behaves.
- [`CLAUDE.md`](CLAUDE.md): rules for coding agents working on this repository.

## License

Compasillo is licensed under the [GNU General Public License v3.0](LICENSE). Bundled assets, such as the default soundfont, keep their own licenses; see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
