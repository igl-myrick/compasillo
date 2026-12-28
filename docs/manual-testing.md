# Manual testing on macOS and Linux

CI runs the unit and end-to-end tests on Windows, macOS and Linux, but some things can only be checked by a person at a real machine: real key presses that go through the native menus, desktop-environment quirks, trackpads, displays and audio. This list collects every item a slice flagged for hand testing.

## How to test

**Get an installer.** Open the newest green CI run for the pull request or `main` on GitHub, sign in (a free account is enough), and download `installers-Windows`, `installers-macOS` or `installers-Linux` under Artifacts. They're deleted after 30 days.

- **Windows 10 or 11:** unzip, then run `Compasillo Setup`. The app isn't signed, so if SmartScreen appears, choose More info → Run anyway.
- **macOS:** unzip, then open the `arm64` DMG on Apple Silicon, or the other one on Intel. Drag the app to Applications and open it. When macOS blocks it, go to System Settings → Privacy & Security → Open Anyway.
- **Fedora:** unzip, then `sudo dnf install ./*.rpm`
- **Ubuntu or Debian:** unzip, then `sudo apt install ./*.deb`
- **Any Linux, without installing:** `chmod +x *.AppImage`, then run it. It doesn't register `.cmps` files.

**Or build it yourself**, with Git, Node.js 24 and pnpm: `pnpm install`, then `pnpm dev` to run it or `pnpm package` for an installer in `dist/`. Each system builds only its own installers. On Linux, the `.rpm` also needs rpm's build tools (`rpm-build` on Fedora, `rpm` on Ubuntu).

**When you tick an item,** note the date, OS version, desktop (on Linux) and keyboard layout.

## macOS

No Mac has run the app by hand yet. macOS builds are ad-hoc signed and not notarized, so macOS blocks the first launch (see How to test).

### Slice 3: UI fundamentals
- [ ] Menus: the app menu, the Window menu, Cmd shortcuts in the menus, and Ctrl+Cmd+F for full screen.
- [ ] Typing in a text field (Space, E, 3) types the character and doesn't trigger a shortcut.
- [ ] Trackpad pinch and Cmd+scroll zoom the arrangement, not the whole page.
- [ ] Moving the window between a Retina and a non-Retina display keeps notes and text crisp.
- [ ] Shortcut labels on a non-US keyboard layout show that keyboard's characters.

### Slice 4: Editing
- [ ] Cmd+Z, Cmd+Shift+Z and Cmd+A pressed as keys undo, redo and select all notes. (CI clicks the menu items instead of pressing the keys.)
- [ ] Cmd+C, Cmd+X, Cmd+V and Cmd+D pressed as keys copy, cut, paste and duplicate notes. Inside a text field they act on the text instead.
- [ ] Cmd+3 toggles triplet grid values exactly once per press (it shouldn't also fire a second time through the menu).
- [ ] Option-drag on a note flips snapping for that drag.
- [ ] The selection strip sits next to the selected notes without covering them, in both views.
- [ ] Audio: the first note placed after launch is heard (audio starts on the first click or key press), notes stop after their length, and Playback → Preview Note Audio turns previews off and on.
- [ ] Audio in the packaged app (`pnpm package`, then open the DMG's app): previews sound, which shows the audio worklet and its WebAssembly decoder load from inside the app bundle.

### Slice 5: Arrangement and files
- [ ] Cmd+S, Cmd+Shift+S and Cmd+O pressed as keys save, save as and open. (CI clicks the menu items instead of pressing the keys.)
- [ ] The native Open and Save dialogs: the "All files" choice lets you pick a project with another extension, and the Save dialog suggests the title as the file name.
- [ ] With unsaved changes, Cmd+Q asks Save / Don't Save / Cancel. Cancel keeps the app open with the arrangement; Don't Save quits.
- [ ] With unsaved changes, closing the window with its red button asks the same (Cmd+W closes the arrangement instead, and asks too). Don't Save closes the window and the app keeps running in the dock; clicking the dock icon opens a new window on the start screen.
- [ ] The title bar reads "{title} — Compasillo". With unsaved changes the close button shows the edited dot; it clears after saving.
- [ ] After saving or opening a file, the title bar shows the file's icon, and Cmd-clicking the title shows its folder path.
- [ ] After installing from the DMG (`pnpm package`), `.cmps` files show the app's document icon and the app is in Finder's Open With menu.
- [ ] Double-clicking a `.cmps` file in Finder opens it: with the app not running, with it running, and with it running but its window closed (the app is still in the dock).
- [ ] Double-clicking a file while an arrangement has unsaved changes asks Save / Don't Save / Cancel first, and Cancel keeps the arrangement.
- [ ] File › Open Recent lists recent files by title and opens the one picked, also with the window closed. A title with an ampersand, such as "Salt & Pepper", shows one "&".
- [ ] Settings… in the app menu (Cmd+,) opens the Settings dialog. Changing the grid, snap or Preview note audio is still in effect after quitting and starting the app again.
- [ ] Option+double-click places a note in the hand that isn't active. E, R and T change the active hand, and Shift+E, Shift+R, Shift+T and Shift+Y set the hand of the selected notes.
- [ ] Change labels ("♩=120, 4/4, C"), the tab popup and the tempo and key editors draw ♩, ♩. (6/8), ♯ and ♭ as clear music symbols, never as boxes or a fallback font, in both views on a Retina display.
- [ ] Hovering a measure's add tab with the trackpad opens the tab popup, and it stays open while you move onto it. Esc closes it, and so does a click outside.
- [ ] Edit › Add Tempo / Meter / Key Change… opens the tab popup at the measure of the selected note, or of the empty spot you clicked, or else at the first measure on screen.
- [ ] In the tempo editor, typing a number and pressing Enter applies it; ↑/↓ step by 1 and Shift+↑/↓ by 10, and the selected notes don't move.
- [ ] + Meter change opens the meter dialog over the editor; Esc closes it and keeps the arrangement unchanged.
- [ ] In the Look drawer, dragging in a color picker's square and hue strip with the trackpad follows the pointer, also past the edges, and recolors the notes live. One Undo takes the whole drag back.
- [ ] Holding an arrow key in the color picker's square changes the color step by step, and one Undo takes it all back.
- [ ] In the Project drawer, typing a new title and pressing Cmd+S without leaving the field saves the new title.

### Click and copy-drag
- [ ] Cmd-click adds and removes notes, Shift-click selects a box of notes, and Cmd+Shift-click adds one.
- [ ] Cmd+drag on a note copies it, with the copy cursor, and Option held as well flips snapping. Letting go of Cmd before the mouse button still copies.
- [ ] Ctrl-click, macOS's right-click, doesn't toggle or copy notes.

### Files and window fixes
- [ ] With the window closed and the app still in the dock, File › New opens a window with the New dialog, File › Open… opens one with the Open dialog, and Settings… one with the Settings dialog. Save, Save As and the close item are grayed out; Open Recent still works.
- [ ] With a new, unsaved arrangement: Cmd+Q, Save, then Cancel in the Save dialog keeps the app open. Closing the window afterwards with Don't Save leaves the app in the dock.
- [ ] Saving a project opened through a symbolic link keeps the link (`ls -l`), and saving any project keeps its permissions.

## Linux

Tested by CI on Ubuntu LTS. Check by hand on Fedora and on any desktop you use (GNOME, KDE, …), and note which.

### Slice 3: UI fundamentals
- [ ] Typing in a text field (Space, E, 3) types the character and doesn't trigger a shortcut.
- [ ] Touchpad pinch and Ctrl+scroll zoom the arrangement, not the whole page.
- [ ] Moving the window between displays with different scaling keeps notes and text crisp.
- [ ] Shortcut labels on a non-US keyboard layout show that keyboard's characters.

### Slice 4: Editing
- [ ] Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y and Ctrl+A undo, redo and select all notes.
- [ ] Ctrl+C, Ctrl+X, Ctrl+V and Ctrl+D copy, cut, paste and duplicate notes, each exactly once per press. Inside a text field they act on the text instead.
- [ ] Alt-drag on a note flips snapping for that drag. Many desktops use Alt-drag to move windows; note whether yours does, and whether the app still gets the drag.
- [ ] The selection strip sits next to the selected notes without covering them, in both views.
- [ ] Audio: the first note placed after launch is heard (audio starts on the first click or key press), notes stop after their length, and Playback → Preview Note Audio turns previews off and on. Note the sound system (PipeWire, PulseAudio).
- [ ] Audio in the packaged app (AppImage, .deb and .rpm from `pnpm package`): previews sound, which shows the audio worklet and its WebAssembly decoder load from inside the packaged app.

### Slice 5: Arrangement and files
- [ ] The native Open and Save dialogs appear (GTK or the KDE portal, depending on the desktop). The "All files" choice lets you pick a project with another extension.
- [ ] Save As… onto a file that already exists asks before replacing it.
- [ ] Saving with a name typed without `.cmps` still saves a file that Open… reads back. Note whether your dialog added the extension.
- [ ] With unsaved changes, closing the window and File › Exit ask Save / Don't Save / Cancel. Cancel keeps the arrangement open; Don't Save closes the app.
- [ ] The window title reads "{title} — Compasillo" in the title bar and the taskbar or dock.
- [ ] After installing the .deb or .rpm (`pnpm package`), `.cmps` files open with the app from the file manager (double-click and "Open With"), with the app not running and with it running. The AppImage doesn't register file types, so skip it here.
- [ ] Double-clicking a file while an arrangement has unsaved changes asks Save / Don't Save / Cancel first, and Cancel keeps the arrangement.
- [ ] File › Open Recent shows a title with an ampersand, such as "Salt & Pepper", with one "&" and no underlined letter.
- [ ] Alt+double-click places a note in the hand that isn't active. Note whether your desktop takes Alt+click for moving windows, and whether the app still gets the double-click.
- [ ] Change labels ("♩=120, 4/4, C"), the tab popup and the tempo and key editors draw ♩, ♩. (6/8), ♯ and ♭ as clear music symbols, never as boxes or a fallback font, in both views.
- [ ] Hovering a measure's add tab with the touchpad or mouse opens the tab popup, and it stays open while you move onto it. Esc closes it, and so does a click outside.
- [ ] Edit › Add Tempo / Meter / Key Change… opens the tab popup at the measure of the selected note, or of the empty spot you clicked, or else at the first measure on screen.
- [ ] In the tempo editor, typing a number and pressing Enter applies it; ↑/↓ step by 1 and Shift+↑/↓ by 10, and the selected notes don't move.
- [ ] + Meter change opens the meter dialog over the editor; Esc closes it and keeps the arrangement unchanged.
- [ ] In the Look drawer, dragging in a color picker's square and hue strip with the touchpad follows the pointer, also past the edges, and recolors the notes live. One Undo takes the whole drag back.
- [ ] Holding an arrow key in the color picker's square changes the color step by step, and one Undo takes it all back.
- [ ] In the Project drawer, typing a new title and pressing Ctrl+S without leaving the field saves the new title.

### Click and copy-drag
- [ ] Ctrl+drag on a note copies it, with the copy cursor. Ctrl+Alt+drag flips snapping for the copy; note whether your desktop takes that drag.

### Files and window fixes
- [ ] Saving a project opened through a symbolic link keeps the link (`ls -l`), and saving any project keeps its permissions. Saving to a USB stick or network folder works.

## Windows

CI covers Windows, but not an installed app.

### Slice 5: Arrangement and files
- [ ] After installing with the NSIS installer (`pnpm package`), `.cmps` files show the app's icon, and double-clicking one opens it, with the app not running and with it running (the running window comes to the front).

## Any OS: other keyboard layouts

- [ ] Ctrl+3 (Cmd+3 on macOS) toggles triplets on an AZERTY keyboard, where the key in that position types `"`.
- [ ] Ctrl+Z, Ctrl+Y and Ctrl+A work with a Cyrillic layout active.

## Done

- Windows: Ctrl+C, Ctrl+X, Ctrl+V and Ctrl+D (slice 4), checked by the maintainer on 2026-12-04.

## Review fixes

On macOS and Linux:

- [ ] View → Full Screen (Ctrl+Cmd+F on macOS, F11 on Linux) enters and leaves full screen, on the start screen and in the Editor.
- [ ] After clicking Falling, Roll, L or R with the mouse, the arrow keys move the selected notes.
- [ ] With notes selected and Split… or the color picker open, Cmd+arrow (Ctrl+arrow on Linux) leaves the notes where they are.

## Slice 6: Playback in the Editor

On macOS and Linux:

- [ ] Space plays and pauses, Home goes back to the start (Fn+Left on a Mac laptop), and Cmd+G (Ctrl+G on Linux) opens Go to Measure.
- [ ] The playhead meets each note as it sounds, also with Bluetooth headphones.
- [ ] Pausing in a busy passage stops the notes cleanly: no extra notes and no click. The same goes for pausing right after the window comes back from being minimized.
- [ ] Playback carries on evenly while the window is minimized or covered, and after it comes back.
- [ ] Unplugging or switching the audio device while playing doesn't stop the playhead, and sound comes back in step with it.

## Slice 6: Showcase

On macOS and Linux:

- [ ] In Showcase, the Full screen button and Ctrl+Cmd+F (F11 on Linux) enter and leave full screen. Esc leaves full screen first, then Showcase.
- [ ] macOS: clicking Full screen and then ‹ Editor straight away ends in the Editor, not in full screen.
- [ ] Linux: the menu bar is hidden in full screen, its shortcuts still work there (Ctrl+S, F11), and it's back after leaving full screen.
- [ ] The display stays awake while Showcase plays, and can sleep again once it's paused.
- [ ] The controls and the mouse cursor hide while playing, and moving the mouse brings them back for about 2 seconds.
- [ ] After clicking a button, switching to another app and back, Space still plays and pauses.
- [ ] Note names (Look drawer, in a key with flats and one with sharps) are sharp and readable, with ♯ and ♭ as clear music symbols, also on a Retina or scaled display. Guide lines are thin and even.
- [ ] The title card and note names are in the app's own font from the first frame, right after starting the app.
- [ ] Key glow and the background gradients look smooth, without visible bands or boxes.
- [ ] In the Look drawer, dragging Fall speed with the mouse or trackpad updates the text under it, and one Undo takes the whole drag back. With the slider focused, the arrow keys move it and not the selected notes.
- [ ] On the start screen, each recent file shows a small picture of its opening, sharp on a Retina or scaled display. It changes after the file's opening notes, hand colors or background are changed and saved.
- [ ] Showcase ▶ on a recent file opens it straight in Showcase. ‹ Start and Esc go back to the start screen without asking to save.
- [ ] A real piece, screen-recorded from the title card to the end, is a clean video: no controls, no mouse cursor, nothing skipped, and sound in step with the picture.

## Drag-select and the playable keyboard

On macOS and Linux:

- [ ] While dragging a box over empty space, scrolling with the wheel or trackpad stretches the box from where it started, in both views. Notes scrolled out of view stay selected.
- [ ] Holding Cmd (Ctrl on Linux) and scrolling during the drag zooms, and the box still starts at the same place in the music.
- [ ] Pressing keys on the on-screen keyboard plays them until release, in both views, and dragging across the keys plays each one in turn.
- [ ] The first key pressed after starting the app sounds, once the piano has loaded, if it's still held.
- [ ] Switching to another app with a key held (Cmd+Tab, Alt+Tab on Linux) stops the note.
- [ ] Keys sound over the music while it plays, and no note of the arrangement is cut short.

## Slice 7: MIDI import

On macOS and Linux:

- [ ] Import MIDI… on the start screen and in the File menu (Cmd+I, Ctrl+I on Linux) shows a native dialog that offers .mid and .midi files. "All files" lets you pick any other file, and one that isn't MIDI shows a message.
- [ ] macOS: with the window closed and the app still in the dock, File › Import MIDI… opens a window with the Import dialog.
- [ ] The ▾ beside Import MIDI… works by keyboard: Tab to it, Down opens it, Esc closes it, Enter picks Import into Showcase.
- [ ] Import into Showcase opens the piece there. ‹ Start asks to save, and ‹ Editor goes on to the Editor with the import summary at the top.
- [ ] A file whose name has an accent or non-Latin letters imports with the right title.

## Slice 7: MIDI export

On macOS and Linux:

- [ ] Export MIDI… in the File menu (Cmd+E, Ctrl+E on Linux) shows a native dialog that starts in the project's folder, or in Documents for an unsaved arrangement, and suggests the title as the file name. It's grayed out until the arrangement has notes.
- [ ] Typing a name without `.mid` still exports a file that Import MIDI… reads. Note whether your dialog added the extension.
- [ ] Exporting onto a file that already exists asks before replacing it.
- [ ] Exporting doesn't clear the unsaved mark, and doesn't change the title bar.
- [ ] The exported file opens in another program, such as MuseScore, with the two hands apart and the right key, meter and tempo.

## Showcase frame rate

Run by hand, since CI machines have no real GPU. It plays a dense piece (40 notes a second) full screen for 20 seconds at the display's own size, then at 4K-equivalent, and fails if more than 1% of the frames at the display's own size take over 20 ms:

```sh
pnpm build
pnpm exec playwright test -c playwright.perf.config.ts
```

| Date | Machine | Canvas | Median | 95% | 99% | Over 20 ms |
|---|---|---|---|---|---|---|
| 2026-12-24 | Windows 11 laptop, Ryzen 7 7730U | 1920×1080 | 16.7 ms | 16.8 ms | 16.9 ms | 0% |
| 2026-12-24 | Windows 11 laptop, Ryzen 7 7730U | 3840×2160 | 16.7 ms | 16.8 ms | 16.9 ms | 0% |
| 2026-12-26 | Windows 11 laptop, Ryzen 7 7730U | 1920×1080 | 16.7 ms | 16.8 ms | 16.8 ms | 0% |
| 2026-12-26 | Windows 11 laptop, Ryzen 7 7730U | 3840×2160 | 16.7 ms | 16.8 ms | 16.8 ms | 0% |
| 2026-12-26, slice finished | Windows 11 laptop, Ryzen 7 7730U | 1920×1080 | 16.7 ms | 16.8 ms | 16.8 ms | 0% |
| 2026-12-26, slice finished | Windows 11 laptop, Ryzen 7 7730U | 3840×2160 | 16.7 ms | 16.8 ms | 16.9 ms | 0% |

The 2026-12-24 runs are from before the Showcase looks were drawn. Since 2026-12-26 the piece is drawn with all of them: a gradient background, guide lines, note names, hand side bars and key glow. The title card is on too, but it's over before the measuring starts.

- [ ] Run it on a Linux desktop with a dedicated GPU.
