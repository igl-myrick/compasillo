# MIDI fixtures

Small MIDI files for the import and round-trip tests. They don't ship with the app.

## Für Elise

`fur_Elise_WoO59.mid`: Ludwig van Beethoven, _Für Elise_ (WoO 59), typeset by Stelios Samelis for the Mutopia Project (Mutopia-2015/08/18-931). Unmodified.

- **Source:** https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931
- **License:** public domain, as stated on that page.

## The rest

All other files were made for this project with `src/renderer/src/midi/testing/build-midi.ts`, and are covered by the project's own license.

| File                        | What it covers                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `named-hands.mid`           | Tracks named for each hand and "Unassigned", E♭ major, a tempo change in mid-measure |
| `format-0-two-channels.mid` | One track with a channel per hand, and a song name that contains "Left"              |
| `pedal.mid`                 | Notes held by the pedal, a repeated note under it, and a pedal change                |
| `overlaps.mid`              | The same pitch overlapping across tracks                                             |
| `ppq-96.mid`                | A resolution other than 480, with triplets                                           |
| `drums-and-strings.mid`     | Several instruments, and drums on channel 10                                         |
| `odd-meters.mid`            | 5/1, 3/32, 33/8, 255/8, and a meter and key in mid-measure                           |
| `tempo-limits.mid`          | 120 BPM with one measure at 480                                                      |
| `fast-main-tempo.mid`       | 480 BPM throughout                                                                   |
| `past-cap.mid`              | Notes across and past the longest length an arrangement can have                     |
