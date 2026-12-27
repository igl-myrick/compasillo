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
- **License:** Creative Commons Attribution 3.0 (CC BY 3.0), http://creativecommons.org/licenses/by/3.0/
- **Location:** `resources/soundfonts/`. It ships as its own data file under `soundfonts/` next to the app (electron-builder `extraResources`), loaded at runtime, never embedded in the code.
- **Changes:** converted from SF2 to SF3 (Ogg Vorbis compressed samples) by the Compasillo maintainer with sf3convert 20201011-1build2, using `sf3convert -z`, to fit GitHub's file size limit. No other changes. The in-app About/Credits entry comes with the credits screen.

## Test files

These are in the source code only. They don't ship with the app.

### Für Elise (MIDI)

- **What:** Ludwig van Beethoven, _Für Elise_ (WoO 59), as a MIDI file, typeset by Stelios Samelis for the Mutopia Project (https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931).
- **License:** public domain.
- **Location:** `tests/fixtures/midi/fur_Elise_WoO59.mid`
- **Changes:** none.

## Dependencies

Filled in with the license of each runtime dependency before the first release (slice 7).
