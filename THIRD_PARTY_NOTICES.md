# Third-party notices

Compasillo is licensed under the GNU General Public License v3.0 or later. See [`LICENSE`](LICENSE).

## Bundled assets

### Manrope

- **What:** the Manrope variable font (`Manrope-VariableFont_wght.ttf`), weights 400–800, used for all interface text.
- **Copyright:** Copyright 2018 The Manrope Project Authors (https://github.com/googlefonts/manrope)
- **License:** SIL Open Font License, Version 1.1. The full text is in [`src/renderer/src/assets/fonts/OFL.txt`](src/renderer/src/assets/fonts/OFL.txt), and ships with the app as `licenses/Manrope-OFL.txt`.
- **Location:** `src/renderer/src/assets/fonts/`. It ships as its own file, never embedded in the code.
- **Changes:** none. The font is unmodified.

### YDP Grand Piano soundfont

- **What:** the Yamaha Disklavier Pro grand piano soundfont, release 2016-08-04 (`YDP-GrandPiano-20160804.sf3`), the default piano sound.
- **Copyright or credit:** produced by roberto@zenvoid.org for the FreePats project (https://freepats.zenvoid.org/), built from the Zenph Studios Yamaha Disklavier Pro Piano Multisamples for OLPC. The full notice is in [`resources/soundfonts/YDP-GrandPiano-20160804.txt`](resources/soundfonts/YDP-GrandPiano-20160804.txt), and ships with the app next to the soundfont.
- **License:** Creative Commons Attribution 3.0 (CC BY 3.0), http://creativecommons.org/licenses/by/3.0/. The full text is in [`resources/licenses/CC-BY-3.0.txt`](resources/licenses/CC-BY-3.0.txt), and ships with the app as `licenses/CC-BY-3.0.txt`.
- **Location:** `resources/soundfonts/`. It ships as its own data file under `soundfonts/` next to the app (electron-builder `extraResources`), loaded at runtime, never embedded in the code.
- **Changes:** converted from SF2 to SF3 (Ogg Vorbis compressed samples) by the Compasillo maintainer with sf3convert 20201011-1build2, using `sf3convert -z`, to fit GitHub's file size limit. No other changes.

## Test files

These are in the source code only. They don't ship with the app.

### Für Elise (MIDI)

- **What:** Ludwig van Beethoven, _Für Elise_ (WoO 59), as a MIDI file, typeset by Stelios Samelis for the Mutopia Project (https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931).
- **License:** public domain.
- **Location:** `tests/fixtures/midi/fur_Elise_WoO59.mid`
- **Changes:** none.

## Dependencies

These are built into the app. Their full license texts are in the app under Help › Credits & Licenses.

| Package          | Version | License    | Copyright or author                                                      | Source                                        |
| ---------------- | ------- | ---------- | ------------------------------------------------------------------------ | --------------------------------------------- |
| electron         | 44.7.2  | MIT        | Copyright (c) Electron contributors; Copyright (c) 2013-2020 GitHub Inc. | https://github.com/electron/electron          |
| react            | 19.3.0  | MIT        | Copyright (c) Meta Platforms, Inc. and affiliates.                       | https://react.dev                             |
| react-dom        | 19.3.0  | MIT        | Copyright (c) Meta Platforms, Inc. and affiliates.                       | https://react.dev                             |
| scheduler        | 0.28.0  | MIT        | Copyright (c) Meta Platforms, Inc. and affiliates.                       | https://react.dev                             |
| zustand          | 5.1.0   | MIT        | Copyright (c) 2019 Paul Henschel                                         | https://github.com/pmndrs/zustand             |
| immer            | 11.2.14 | MIT        | Copyright (c) 2017 Michel Weststrate                                     | https://github.com/immerjs/immer              |
| zod              | 4.6.7   | MIT        | Copyright (c) 2025 Colin McDonnell                                       | https://zod.dev                               |
| spessasynth_lib  | 4.4.12  | Apache-2.0 | spessasus                                                                | https://github.com/spessasus/spessasynth_lib  |
| spessasynth_core | 4.4.15  | Apache-2.0 | spessasus                                                                | https://github.com/spessasus/spessasynth_core |
| stb-vorbis       | 0.0.8   | Apache-2.0 | spessasus                                                                | https://github.com/spessasus/stb-vorbis       |
| fflate           | 0.8.3   | MIT        | Copyright (c) 2026 Arjun Barrett                                         | https://github.com/101arrowz/fflate           |
| midi-file        | 1.2.4   | MIT        | Copyright © 2016 Carter Thaxton                                          | https://github.com/carter-thaxton/midi-file   |

- Electron includes Chromium and other open source software. Their licenses are in `LICENSES.chromium.html`, installed with the app.
- spessasynth_lib is changed in one place: its audio processor reads samples from the loaded file instead of copying them, so large soundfonts take less memory. The change is made at build time by [`synth-processor.ts`](synth-processor.ts).
- stb-vorbis includes stb_vorbis by Sean Barrett (public domain or MIT), https://github.com/nothings/stb
