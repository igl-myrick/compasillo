# CLAUDE.md

Guidance for coding agents working in this repository. Read this whole file before making changes. If something here conflicts with a request, stop and ask the maintainer.

## Project overview

**Compasillo** is a cross-platform desktop app (Windows, macOS, Linux) for creating piano arrangements directly inside a piano trainer UI. Existing trainers (Synthesia, Linthesia, Neothesia, etc.) can only play MIDI files made elsewhere, and existing MIDI editors are dated and awkward. This app combines both: users write and edit arrangements in a falling-notes view or a piano roll, hear them through a soundfont, and export standard MIDI files.

Target users include beginners who avoid sheet music and people coming from notation software like MuseScore. Editing must feel approachable to both.

The app is fully offline. It must never require network access at runtime.

### Companion files

This file holds the rules. The decisions behind them, the full domain model and the slice plan are in [`ARCHITECTURE_SPEC.md`](ARCHITECTURE_SPEC.md) (approved). How every screen looks and behaves, the design tokens and the shortcut list are in [`UI_SPEC.md`](UI_SPEC.md) (approved), with mockups in `docs/ui-mockups/`. Use the glossary in `ARCHITECTURE_SPEC.md` §2 for terms (mode names, track, hand, layout, grid, measure). If this file and the spec disagree, stop and ask.

### Naming

"Compasillo" (Spanish for common time, 4/4; pronounced *com-pa-SEE-yo*) is the project name. Treat it as a single source of truth anyway: the display name, app ID, and executable/package names are defined once (in `package.json` / electron-builder config and a single constant in `shared/`) and referenced from there. Never hard-code the app name in UI strings, window titles, file paths, IPC channel names, or storage keys.

## Project status

Greenfield. The repository starts empty and is scaffolded with electron-vite (React + TypeScript template). Once scaffolding is complete, record the resolved dependency versions in the "Pinned versions" table below.

## Supported platforms

- **Windows:** 10 and 11, x64. ARM64 may be added later.
- **macOS:** the minimum required by the pinned Electron version (expected to be macOS 13 Ventura or later). Apple Silicon (arm64) and Intel (x64). **Experimental:** ad-hoc signed (Apple Silicon refuses fully unsigned apps) and not notarized until the maintainer decides otherwise. Distributed only as a direct download (DMG from GitHub Releases), **never through the Mac App Store** (its terms are widely considered incompatible with GPL v3). See `ARCHITECTURE_SPEC.md` D26.
- **Linux:** x64, shipped as AppImage, .deb, and .rpm. Tested on Ubuntu LTS (CI) and Fedora (manual).

The maintainer has no macOS device. macOS builds and tests run only in CI (GitHub Actions macOS runners). Any platform-specific code (menus, shortcuts, file dialogs, paths, audio quirks) must be covered by tests that run in CI on that platform, and must be flagged in your summary so it can get manual testing by someone with that OS. Never assume macOS behavior has been checked by hand.

Platform-specific branches use `process.platform` in main or values exposed through the preload API; the renderer never guesses the OS from the user agent.

## Locked tech stack

This stack is fixed. **Do not add, remove, upgrade, downgrade, or replace any dependency, tool, or framework without explicit approval from the maintainer in the conversation.** This includes dev dependencies, type packages, and "small" utilities. If you believe a change is needed, explain why and wait for a yes.

| Area | Choice |
|---|---|
| Desktop runtime | Electron |
| Build tooling | electron-vite (Vite under the hood) |
| Packaging | electron-builder (Windows, macOS, Linux) |
| Language | TypeScript, strict mode |
| UI | React 19 |
| State | Zustand + Immer |
| Styling | CSS Modules + CSS custom properties for theming |
| Note rendering | Canvas 2D, behind a `Renderer` interface |
| Audio | spessasynth_lib (Apache-2.0), behind an `AudioEngine` interface |
| MIDI import/export | @tonejs/midi (MIT), isolated in the `midi/` module |
| Project file validation | Zod |
| Package manager | pnpm (`node-linker=hoisted` in `.npmrc` for electron-builder) |
| Lint / format | ESLint (flat config, typescript-eslint) + Prettier |
| Unit tests | Vitest |
| End-to-end tests | Playwright (Electron support) |
| CI | GitHub Actions, matrix on Windows, macOS, Linux |

### Pinned versions

pnpm is configured to save exact versions (`save-exact=true` in `.npmrc`) and `pnpm-lock.yaml` is committed. Fill this in after scaffolding:

| Package | Version |
|---|---|
| electron | 44.7.2 |
| electron-vite | 6.0.0 |
| electron-builder | 26.15.3 |
| react / react-dom | 19.3.0 |
| typescript | 5.9.3 |
| zustand | 5.1.0 |
| immer | 11.2.14 |
| spessasynth_lib | 4.4.12 |
| @tonejs/midi | 2.0.28 |
| zod | 4.6.7 |

Node 24 (`.nvmrc`), matching the Node bundled in Electron 44. pnpm 12.25.1 (`packageManager`).

Beyond the table above, the only approved packages are what the stack cannot run without (`@vitejs/plugin-react`, the needed `@types/*`, the Vitest and Playwright packages, ESLint, typescript-eslint, Prettier) plus `eslint-plugin-react-hooks`. Anything else the electron-vite template adds is removed, including `electron-updater` and `@electron-toolkit/*` (`ARCHITECTURE_SPEC.md` D22). The approved development packages:

| Package | Version |
|---|---|
| vite (electron-vite's peer dependency) | 8.3.4 |
| @vitejs/plugin-react | 6.1.2 |
| @types/node | 24.19.2 |
| @types/react / @types/react-dom | 19.3.0 |
| vitest | 5.1.2 |
| @playwright/test | 1.65.2 |
| eslint | 9.39.5 |
| typescript-eslint | 8.74.0 |
| eslint-plugin-react-hooks | 7.1.1 |
| prettier | 3.9.10 |

## Commands

Scripts are defined during scaffolding and must keep these names:

- `pnpm dev` runs the app with HMR.
- `pnpm build` builds main, preload, and renderer.
- `pnpm typecheck` runs `tsc` for all three targets.
- `pnpm lint` runs ESLint; `pnpm format` runs Prettier.
- `pnpm test` runs Vitest; `pnpm test:e2e` runs Playwright against a built app.
- `pnpm package` builds installers with electron-builder.

Before considering any task done, run `pnpm typecheck`, `pnpm lint`, and `pnpm test`, and fix failures you introduced.

## Repository layout

```
src/
  main/            Electron main process: app lifecycle, windows, menus,
                   native dialogs, all filesystem access, IPC handlers
  preload/         contextBridge API exposed to the renderer (typed, narrow)
  shared/          Code used by more than one process: IPC channel types,
                   project file Zod schemas, constants (e.g. PPQ)
  renderer/
    index.html
    src/
      app/         React root and top-level layout
      components/  Reusable React UI components
      features/    Feature folders (editor, showcase, settings, ...)
      model/       Project model types, edit commands, undo/redo,
                   schema migrations. Pure TypeScript: no React, no DOM,
                   no audio, no MIDI library.
      render/      Renderer interface, coordinate transform,
                   Canvas 2D implementation
      audio/       AudioEngine interface + spessasynth implementation
      midi/        MIDI import/export (the only place @tonejs/midi is used)
      state/       Zustand stores
resources/
  soundfonts/      Bundled default soundfont + its LICENSE file
tests/
  e2e/             Playwright tests
```

### Import boundaries

These are enforced with ESLint `no-restricted-imports` rules; do not disable them.

- Only `renderer/src/audio/` may import `spessasynth_lib`.
- Only `renderer/src/midi/` may import `@tonejs/midi`.
- `renderer/src/model/` imports nothing from React, the DOM, `audio/`, `midi/`, or `render/`.
- The renderer never imports Node or Electron modules; it talks to main only through the preload API.

## Architecture

### Electron process model and security

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on all windows. Never weaken these.
- All filesystem access (opening/saving projects, importing/exporting MIDI, loading soundfonts) happens in the main process, usually via native dialogs. File bytes reach the renderer through typed IPC exposed in `preload/`.
- Each IPC channel has a typed request/response definition in `shared/`. Validate inputs in main handlers.
- Set a strict Content Security Policy for the renderer. No remote scripts, styles, fonts, or other assets. Everything is bundled.

### Project model (source of truth)

The app's own project format is the source of truth. MIDI is only an import/export format.

- Project files are versioned JSON with the extension **`.cmps`**. The extension is defined once as a constant in `shared/` and registered as a file association in the electron-builder config, so double-clicking a project file opens the app (handle this on every platform, including files passed at launch and, on macOS, the `open-file` event).
- Every project file starts with two top-level fields: `"format": "compasillo-project"` and `schemaVersion`. **Files are identified by content, not extension.** On open, reject anything without the correct `format` value with a clear error, and accept a valid project regardless of its extension. If the extension or app name ever changes, `.cmps` files must remain openable forever, and the `format` value stays `"compasillo-project"` permanently (it is an identifier, not a display name, so it is exempt from the "never hard-code the app name" rule).
- **All musical time is stored in ticks** at a fixed resolution of **480 PPQ** (defined once in `shared/`). Never store note positions or durations in seconds. Seconds are derived from the tempo map only at the edges (playback and display).
- The model includes tempo changes, meter (time-signature) changes, key changes, tracks, and notes. The full schema is in `ARCHITECTURE_SPEC.md` §4.
- A **track is one player's part**. The first version creates exactly one track; the schema allows more for future duets.
- A note has `{ id, pitch, startTick, durationTicks, velocity, hand }`, where `hand` is `'left' | 'right' | null`. There is no `finger` field.
- Each project has a **layout** of 61, 88 or 128 keys. Every note's pitch must be inside it.
- Within a track, two notes of the same pitch never overlap.
- Note IDs are stable and unique; never use array indices as identity.
- Loading a project: parse with the Zod schema, then run migrations up to the current `schemaVersion`. Each schema change adds a migration function and a test with a fixture of the old version. Never change the meaning of an existing field in place.

### Editing: commands and undo

- The project model is changed **only** through edit commands (add, delete, move, resize, change velocity, assign hand, etc.) in `model/`.
- Commands operate on ticks and pitches, never pixels, and know nothing about which view issued them.
- Undo/redo is implemented once, centrally, using Immer patches from commands. Do not implement per-feature undo.
- Commands are pure and unit-tested. "Edit command" is a code term: every drag, button, menu item and shortcut that changes the music calls one.
- An edit that would create a same-pitch overlap is **refused as a whole**: nothing changes and no undo step is created. The editor highlights the conflicting notes before the user lets go. Only MIDI import and the repair of damaged project files trim overlaps instead.

### Modes

The app has three modes. Use these names everywhere (code, UI, docs):

- **Editor:** writing and editing, in either view.
- **Showcase:** read-only, full-window falling-notes presentation, built to be screen-recorded. It never issues edit commands.
- **Practice:** training. Post-MVP, arriving with MIDI keyboard input.

"Playback" means audio playing, in any mode, and is never a mode name. "Recording" is reserved for capturing notes from a MIDI keyboard.

### Views: one editor, two orientations

Users can edit in either view and switch freely:

- **Falling-notes view:** time runs vertically, notes fall toward an on-screen keyboard at the bottom.
- **Piano roll:** time runs horizontally (traditional MIDI editor style).

Both views render the same model through a shared coordinate transform in `render/` that maps `(tick, pitch) ↔ screen coordinates`, with orientation, zoom, and scroll as parameters. Hit-testing, snapping, selection, and dragging are written once against `(tick, pitch)` and work in both views. **Do not write editing logic that assumes an orientation.** Adding or changing a view should mostly be rendering work.

### Rendering

- Notes, grid lines, and the keyboard are drawn with Canvas 2D through the `Renderer` interface so a WebGL implementation could be added later.
- The draw loop runs on `requestAnimationFrame` and reads state directly (Zustand `getState()`/`subscribe()` and the audio engine clock). **React must never re-render per frame.** React owns the UI around the canvas (toolbars, panels, dialogs), not the notes.
- Draw only what is visible (cull by tick range and pitch range).
- Handle device pixel ratio so drawing is crisp on HiDPI displays.

### State (Zustand)

- The project model lives in its own store and is mutated only via edit commands.
- UI state (selected tool, zoom, active view, selection, snap setting) lives in separate stores.
- Components select narrow slices; avoid selecting whole objects that change often.
- **Playback position is not reactive Zustand state.** It is read from the `AudioEngine` clock each frame. Anything in React that shows time (e.g. a position readout) updates on its own throttled schedule.

### Audio

- All playback goes through the `AudioEngine` interface in `audio/` (load soundfont, note on/off, schedule playback of a tick range, play/pause/seek, current position). UI, editor, and render code never touch Web Audio or spessasynth directly.
- The current implementation uses spessasynth_lib in an AudioWorklet. Its processor file must be bundled and loaded locally, never from a CDN.
- The engine converts ticks to seconds using the tempo map; the model stays in ticks.
- The interface must remain implementable by a future native backend (e.g. FluidSynth in the main process). Don't leak spessasynth types through it.
- Auditioning a note when it is placed or selected is expected behavior and goes through the same interface.

### Soundfonts

- The default soundfont is **YDP Grand Piano** from the FreePats project (piano-only, 5 velocity layers), licensed **CC BY 3.0**. It is bundled in `resources/soundfonts/` and shipped via electron-builder `extraResources`. The maintainer adds the file and its license; agents do not download it.
- It must always ship as a **separate data file** loaded at runtime, the same way a user-chosen soundfont is loaded. Never embed it in the JavaScript bundle, inline it as base64, or merge it with code. This keeps it a separate work alongside the GPL v3 code (an "aggregate" under GPL v3 section 5) rather than part of the program.
- CC BY 3.0 attribution is required: credit the authors and source as given on the FreePats page, link the license, and say whether changes were made. This goes in `THIRD_PARTY_NOTICES.md`, in the license file next to the soundfont, and in an in-app About/Credits screen.
- If it is converted to SF3 to reduce size, record the conversion (tool and settings) in `THIRD_PARTY_NOTICES.md` and in the in-app credits, since CC BY requires noting that changes were made.
- Users may load their own `.sf2` / `.sf3` files through a native dialog in main. The chosen path is saved in settings; if the file is missing at startup, fall back to the default and tell the user.
- The bundled and user soundfonts go through the same loading path.

### MIDI import/export

- `midi/` converts between the project model and Standard MIDI Files. Nothing else reads or writes MIDI.
- Export: left-hand, right-hand and unassigned notes go on separate tracks named "Left Hand", "Right Hand" and "Unassigned". Include tempo, time-signature and key-signature events.
- Import: convert to ticks at 480 PPQ (rescaling from the file's PPQ), preserve tempo, time-signature and key-signature maps, fold sustain pedal into note lengths, convert meters the app doesn't allow to an equivalent allowed meter, and make a best effort at hand assignment from track names/structure (a track named "Unassigned" imports with no hand). The full rules are in `ARCHITECTURE_SPEC.md` §6.
- Round-trip tests (import → export → import) must produce an equivalent model. Keep MIDI fixture files in the test folder.

## Scope

### In the first version

- Falling-notes view with an on-screen keyboard and playback.
- Piano-roll view.
- Note editing in both views: add, select, move, resize, delete, with snapping and undo/redo.
- Hand assignment: an **active hand** that new notes get (with a modifier-click for the other hand), a command to reassign selected notes to left, right, or none, and **split by pitch** for selected notes (applied once at middle C, MIDI 60, to imported notes without hand information). Notes are colored by hand in both views. Default hand colors are design tokens; each project can override them per track, edited only in the Look drawer. The non-color cue is the hand side bar: an accessibility setting in the Editor and a per-project toggle in Showcase (`UI_SPEC.md` §6.5, §8.2).
- Tempo, meter and key changes as markers at measure starts. Keys only affect note-name spelling.
- Project metadata: a required title, optional composer and arranger.
- A start screen with New, Open, Import MIDI and recent files.
- **Showcase** mode with a per-project title card, note names, guide lines, fall speed, opt-in key glow and gradient backgrounds.
- Saving/loading project files; MIDI import and export.
- Bundled soundfont plus user-loaded soundfonts.
- An About/Credits screen listing the app license (GPL v3) and all third-party attributions, including the soundfont.

### Not in the first version (do not build unless asked)

- Recording from a USB MIDI keyboard (Web MIDI input). Keep the architecture open to it, but don't implement it.
- Practice mode (wait-for-input, hand isolation, scoring).
- Duets (more than one track) and per-track soundfonts.
- Step entry (MuseScore-style keyboard note input).
- Built-in video export.
- A real-time (constant fall speed) axis in Showcase.
- Gradual tempo changes; insert/delete measures.
- Effects beyond key glow, image backgrounds, custom gradients.
- Per-note spelling overrides.
- Fingering. The model has no `finger` field; adding one later is an additive optional field.
- Sheet music / notation rendering.
- A native audio backend.
- Cloud sync, accounts, telemetry, auto-update, or any network feature. How updates reach users is a post-MVP decision (`ARCHITECTURE_SPEC.md` D22).

## UX principles

- Approachable for beginners, familiar to MuseScore users.
- Snapping defaults to musical values (whole, half, quarter, eighth, sixteenth, triplets), not raw ticks. Show durations in musical terms.
- Keyboard-driven editing is a first-class path: every common editing action has a shortcut, and shortcuts are listed in one central place.
- The app's own editing shortcuts (hands, grid, snap) are **position-based**, matched on `KeyboardEvent.code` so they stay in the same physical place on every keyboard layout. Standard commands (undo, copy, save, …) are **letter-based**, per each OS's convention. Labels show the user's own keyboard's characters (`UI_SPEC.md` §10.2).
- Use platform-conventional shortcuts (Cmd on macOS, Ctrl elsewhere) and native menus.
- Destructive actions are undoable rather than confirmed with dialogs where possible.

## Coding conventions

- TypeScript strict mode; no `any` (use `unknown` and narrow). No `@ts-ignore`; `@ts-expect-error` only with a comment explaining why.
- Function components and hooks only.
- Named exports; no default exports except where a tool requires them.
- Keep domain logic (model, commands, transforms, MIDI conversion, tick/time math) as pure functions that are easy to unit-test.
- Comments explain *why*, not *what*.
- Don't introduce new patterns, folder conventions, or abstractions without asking. Follow what exists.

## Testing

- Vitest unit tests are required for: edit commands and undo/redo, the coordinate transform and snapping, tick/seconds conversion with tempo changes, schema migrations, and MIDI round-trips.
- Playwright end-to-end tests cover a small set of smoke paths: launch, create notes, save, reopen, export MIDI.
- Bug fixes come with a test that fails before the fix.

## Licensing

This project is licensed under **GPL v3**.

- Every new dependency must have a GPL v3-compatible license (e.g. MIT, BSD, ISC, Apache-2.0, MPL-2.0, LGPL, GPL-2.0-or-later, GPL-3.0). **GPL-2.0-only is not compatible.** State the license when proposing a dependency (which still requires approval).
- Code may be adapted from other open source projects only if its license is GPL v3-compatible, with attribution preserved and noted in `THIRD_PARTY_NOTICES.md`. Ask before doing this.
- No soundfont, sample, font, image, or other asset may be added without its license file alongside it and an entry in `THIRD_PARTY_NOTICES.md`. Its license must permit redistribution. Never download assets from the web without the maintainer's approval.
- Non-code assets keep their own licenses (e.g. the default soundfont is CC BY 3.0) and ship as separate files next to the GPL v3 code, never compiled or embedded into it. Assets with NonCommercial (NC) or NoDerivatives (ND) terms are not allowed.

## Branches and pull requests

- `main` changes only through pull requests. Never commit or push directly to `main`.
- Do all work on a branch named `<kind>/<short-name>`, where kind is `slice-N`, `fix`, `docs`, `chore` or `ci`. For example: `slice-2/core-logic`, `fix/csp-meta`, `docs/branch-rule`.
- Ask the maintainer before every push and before opening a pull request.
- A pull request's description says what changed and how it was tested. It also lists the in-app text and README changes that need approval (`ARCHITECTURE_SPEC.md` §9), and anything flagged for manual macOS testing.
- A pull request merges only when CI passes on Windows, macOS and Linux **and** the maintainer has approved it. Only the maintainer merges. Agents never merge their own pull requests.
- Pull requests are merged with a merge commit, so the task-by-task commits stay in history.

### Slices are built in chunks

The slice plan splits each slice into a handful of chunks (usually 3–5), each ending in something the maintainer can try. After each chunk the agent runs `pnpm typecheck`, `pnpm lint` and `pnpm test`, asks before pushing the slice branch, and stops with a report: what changed, how to try it, CI status, new or changed in-app text, and anything flagged for manual macOS testing. CI runs only on pull requests, so after the first chunk the agent asks to open the slice's pull request as a draft; each later chunk's push then runs CI on all three OSes. The next chunk starts only after the maintainer approves. The draft is marked ready for review after the last chunk, and the slice still merges as that one pull request.

## Working agreements for agents

- Ask before: changing the stack or any dependency, changing the project file schema, changing IPC contracts, changing Electron security settings, or making large structural refactors.
- All in-app text users see or hear (menus, labels, tooltips, messages, accessibility labels, installer text) needs the maintainer's approval before a slice is done. Start from the wording in `UI_SPEC.md` where it exists (it's reviewed too), and list every new or changed string in your summary for review (`ARCHITECTURE_SPEC.md` §9).
- When a slice changes something `README.md` describes (status, features, platforms, build commands), update the README in the same slice. README changes need the same approval and go in the same list.
- Prefer small, focused changes. Don't reformat or refactor unrelated code.
- If a task is ambiguous, ask a question rather than guessing.
- When a decision here turns out to be wrong or incomplete, propose an update to this file rather than silently working around it.