# Ambient Scenes for Claude Code

Animated backgrounds for the **Claude Code** terminal: matrix rain, cherry-blossom petals, snowfall, twinkling stars and rising embers drift through the empty space behind your session. You can also describe a vibe in plain words and Claude designs a scene for you.

It is a small **official-API mod** (one TypeScript file, no dependencies). It is not a fork or a wrapper, so you keep using the real `claude` with all your settings, hooks and plugins.

![Matrix rain falling behind a Claude Code session](docs/matrix.png)

```
/scene                                    open the scene picker
/scene sakura                             switch to a scene
/scene neon cyberpunk thunderstorm        describe a vibe, Claude designs it
/scene edit sakura slower, in pale blue   change a scene in words
/scene rename neon-thunderstorm storm     rename one of yours
/scene overlay black 30                   tone it down (black or white, 0 to 45%)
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

### Tone it down with an overlay

The picker has an **Overlay** row (Off, Black, White) and an **Opacity** row with `-` and `+`, in 5% steps from 0 to 45%. The same works as a command:

```
/scene overlay black 30
/scene overlay white 0.2
/scene overlay off
```

Black dims the animation and white softens it toward pale, as if a sheet of that colour lay over it. Terminal cells cannot be partly transparent, so the overlay is applied to the animation's own colours: your terminal background, wallpaper and text are never covered. Opacity stops below 50% so the scene always stays visible. Your setting is remembered.

### Choose the designer model

Scenes are designed with **Sonnet** by default. `/scene model haiku` is faster and cheaper, `/scene model opus` takes more care, and `/scene model` on its own shows the current one. The choice is remembered.

Each design or edit is one short model call, which counts toward your session's usage like any other request.

## The picker

`/scene` on its own opens a list of every scene. Use the arrows to move (each scene previews as you go), Enter to choose, and Esc to cancel and go back to the scene you had. Your choice is remembered for the next session.

![The scene picker, with the current scene still animating behind it](docs/picker.png)

## How it works

Claude Code's fullscreen layout has an **underlay**: a layer drawn under the whole window that shows only in cells the interface leaves blank. Text, borders, the prompt box and the cursor always stay on top, and the layer hides itself while a dialog or permission prompt is open. This mod paints that layer with a cell raster about 9 times a second, and pauses while you type in the prompt so the animation never competes with your keystrokes.

Built-in limits keep every scene light, whatever a design asks for: about 9 frames a second, density at most 0.5, speed at most 0.7, at most 120 particles, rain in at most a third of the columns with trails of up to 20 rows, and no more than 8% of the window (never over 1200 cells) painted in any frame.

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
