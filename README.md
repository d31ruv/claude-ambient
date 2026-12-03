# Ambient Scenes for Claude Code

Animated backgrounds for the **Claude Code** terminal: matrix rain, cherry-blossom petals, snowfall, twinkling stars and rising embers drift through the empty space behind your session. You can also describe a vibe in plain words and Claude designs a scene for you.

It is a small **official-API mod** (one TypeScript file, no dependencies). It is not a fork or a wrapper, so you keep using the real `claude` with all your settings, hooks and plugins.

![Matrix rain falling behind a Claude Code session](docs/matrix.png)

```
/scene                                    open the menu: scenes, edit, new scene, settings
/scene sakura                             switch to a scene
/scene neon cyberpunk thunderstorm        describe a vibe, Claude designs it
/scene edit sakura slower, in pale blue   change a scene in words
/scene rename neon-thunderstorm storm     rename one of yours
/scene keys piano                         keystroke effect: ripple, sparkle, piano, float
/scene keys pink hearts bursting          describe a keystroke effect, Claude designs it
/scene overlay 40                         black overlay: off, 20, 40, 60 or 80%
/scene pause off                          keep animating while you type
/scene off                                turn it off
```

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install ambient-scenes --marketplace d31ruv/claude-ambient
```

Answer `y` to add the marketplace and press Enter to install it for your user. From a shell instead:

```
claude plugin install ambient-scenes --marketplace d31ruv/claude-ambient
```

### Requirements

- Claude Code **2.1.332 or newer**. It draws on the mod `Underlay` layer, which is early access and may change between releases.
- The **fullscreen** renderer: `/tui fullscreen`. Classic mode has no background layer.
- **Reduce motion off** in `/config`. Claude Code hides background animation when reduced motion is on.
- Any terminal. Everything is text characters, so macOS Terminal, iTerm2, Ghostty, kitty, WezTerm and others all work. No GPU or image support is needed.

## Scenes

| Scene | Motion |
|---|---|
| `matrix` | Phosphor-green katakana code rain with bright heads and fading trails |
| `sakura` | Pink cherry-blossom petals swaying down in a light breeze |
| `snow` | Quiet snowfall, drifting slightly against the wind |
| `stars` | A night sky of points fading in and out |
| `embers` | Warm sparks rising and swaying from below |

New installs start on `embers`, the calmest scene. Your pick is remembered from then on.

| | |
|---|---|
| ![sakura](docs/sakura.png) | ![snow](docs/snow.png) |
| `sakura` | `snow` |
| ![stars](docs/stars.png) | ![embers](docs/embers.png) |
| `stars` | `embers` |

### Make your own

```
/scene fireflies over a summer pond
/scene slow ash falling on a burnt city
/scene ocean bubbles in teal and white
```

Claude turns your words into a small recipe: the characters, a palette and one of five motions (`rain`, `fall`, `rise`, `drift`, `twinkle`), plus density, speed, sway and wind. The recipe is saved, switched on and added to the picker. Up to 40 of your scenes are kept across sessions. `/scene delete <name>` removes one.

![A scene designed from "neon cyberpunk thunderstorm"](docs/neon-thunderstorm.png)

### Change or rename a scene

```
/scene edit fireflies slower and a little warmer
/scene rename fireflies pond-lights
```

`/scene edit <name> <change>` reworks a scene from your words and keeps everything you did not mention. Editing a built-in scene saves your version as a new scene, so the originals stay as they are. `/scene rename <old> <new>` renames one of your own scenes.

### Keystroke effects

Something plays every time you type a key in the prompt:

| Effect | What it does |
|---|---|
| `ripple` | Rings spread out from where you type |
| `sparkle` | A small burst of sparks per key |
| `piano` | A full-height bar for every key, each key on its own column like a piano roll |
| `float` | The character you type drifts up and fades |

Pick one in the menu under **Settings > Keystroke effect**, or with `/scene keys piano` (and `/scene keys off`). Effects work with any scene, and with the background scene off too. They keep playing while **Pause while typing** holds the scene still, since they only redraw a few cells.

Make your own the same way as a scene: type a vibe in the menu's **Effect** field, or `/scene keys pink hearts bursting`. Claude picks a shape (rings, a burst, full-height bars or a floating character), the characters, colours, size and how long it lasts; as with scenes, it is data and never code. Your effects appear in the setting's cycle, and the menu offers **Delete effect** (press twice) while one of yours is selected.

Effects follow your cursor's column in the prompt. Claude Code does not tell mods where the prompt box sits on screen, so ripples, sparks and floating characters start a little above the lower part of the window rather than exactly on the cursor; piano bars run the full height, so they are not affected.

### Tone it down with a black overlay

The menu's **Black overlay** setting cycles Off, 20, 40, 60 and 80% each time you press Enter on it. `/scene overlay 40` (or `off`) does the same from the prompt. It dims the animation as if a dark sheet lay over it: terminal cells cannot be partly transparent, so the overlay is applied to the animation's own colours and your terminal background, wallpaper and text are never covered. The setting is remembered.

### Choose the designer model

Scenes are designed with **Sonnet** by default. The menu's **Designer model** setting cycles Haiku (faster and cheaper), Sonnet and Opus (takes more care); `/scene model haiku|sonnet|opus` does the same from the prompt. The choice is remembered.

Each design or edit is one short model call, which counts toward your session's usage like any other request.

## The menu

`/scene` on its own opens one menu with everything in it, so you never need to remember a command:

- **Scenes**: every scene, yours included. Arrow through them to preview each live; Enter makes it your active scene (marked ●). Moving on to the rest of the menu returns the background to the active scene.
- **Active scene**: **Edit** takes a change in words (a built-in is saved as your own copy), **Rename** gives one of your scenes a new name, and **Delete** removes one of yours after a second press.
- **New**: type a vibe for a scene, or for a keystroke effect, and press Enter; Claude designs it.
- **Settings**: **Keystroke effect** (Off, Ripple, Sparkle, Piano, Float and yours), **Black overlay** (Off, 20, 40, 60, 80%), **Pause while typing** (On or Off), **Designer model** (Haiku, Sonnet, Opus) and **Advanced**, which shows the performance limits.

Esc closes the menu. Everything is remembered for the next session, and every action also has a `/scene ...` command.

![The scene menu, with the current scene still animating behind it](docs/picker.png)

## How it works

Claude Code's fullscreen layout has an **underlay**: a layer drawn under the whole window that shows only in cells the interface leaves blank. Text, borders, the prompt box and the cursor always stay on top, and the layer hides itself while a dialog or permission prompt is open. This mod paints that layer with a cell raster about 9 times a second, and by default pauses while you type in the prompt so the animation never competes with your keystrokes (the menu's **Pause while typing** setting, or `/scene pause off`, keeps it moving).

Default limits keep every scene light, whatever a design asks for: about 9 frames a second, density at most 0.5, speed at most 0.7, at most 120 particles, rain in at most a third of the columns with trails of up to 20 rows, and no more than 8% of the window (never over 1200 cells) painted in any frame.

You can change them in the menu under **Settings > Advanced**: frame rate (6, 9, 12, 15 fps), density limit (0.3, 0.5, 0.75, 1), speed limit (0.5, 0.7, 0.85, 1) and painted cells (4, 8, 12, 16% of the window), plus **Reset to defaults**. `/scene perf` shows the current limits and `/scene perf reset` restores them.

> **Warning:** raising any limit above its default makes Terminal redraw more of the window every second, which can make typing, scrolling and other apps lag, most in Terminal.app, on battery, or with several Claude windows animating at once. Keep **Pause while typing** on, and reset to the defaults if input feels slow.

Safety:

- Generated scenes are **data, never code**. The model's reply is parsed as JSON and clamped to known fields. No generated code ever runs.
- Characters are filtered to single-width symbols, with emoji and wide CJK characters removed, so a design can never break the terminal grid.
- No network calls apart from the optional design request. No files, no processes, no telemetry.

## Uninstall

```
/plugin uninstall ambient-scenes
```

## License

MIT © d31ruv
