# Hugs kit

The shared look and behaviour of the line: hugs.octolab.net and the catalogs install, brew, go, skills and changelog. Plain CSS and plain scripts, no dependencies, no request to another origin.

| File | What it holds |
| --- | --- |
| `kit.css` | Tokens, type, the bar, controls, cards, the terminal, the record card, doors, the pane of the other reader, the palette, the foot. |
| `kit.js` | Theme, copy, tabs, the two readers, the palette, the filters of a catalog, the typed terminal. |
| `motion.css`, `motion.js` | What moves: page transitions, the reading hairline, headings that arrive word by word, cards that tilt, tickers, scroll scenes, numbers that count up. |
| `scene.js` | Scenes drawn with light: plain solids, one fragment shader, a soft shadow, words pinned to the solids. |
| `catalog.css` | The skeleton of a catalog and of a product page. |
| `instruments.js` | The instrument of each catalog: the one question only that channel answers. |
| `changelog.css`, `changelog.js` | The changelog: the log, an announcement, and the instrument "Since your version". |
| `landing.css`, `landing.js` | The landing and the front door of a product. |
| [`art/`](art/README.md) | Six pictures in one hand: an object per catalog and the door. |

## One hue per site

A page names its site in `<html data-hub="hugs|install|brew|go|skills|changelog">`. The site gives one hue; every colour is derived from it by one formula in OKLCH, for a dark and for a light theme. Hugs itself is neutral: its signature is the line of the five hues of the catalogs, in the order of the switcher.

| Site | Hue |
| --- | --- |
| install | 155 |
| brew | 75 |
| go | 222 |
| skills | 300 |
| changelog | 25 |

A block that speaks for one catalog inside another page sets `style="--hue: …"` and the class `hued`.

## The mark

Two mittens hold a block on their thumbs. The hands take the colour of the text; the block is a release. On Hugs the block is a stack of five stripes, one per catalog in the order of the switcher; in a catalog it takes the hue of that catalog. There is no face, no circle and no yellow in it. In plain text the mark is written 👐. The icon of a tab is the same mark with thicker hands and a larger block (`mark({ small: true })` in `hub/shell.mjs`). On the first screen of the landing the mark is an object: the same two hands hold the same stack, close when the page opens, open to a pointer that comes near and let go as the page scrolls on.

## Scenes drawn with light

`scene.js` draws a scene into a `<canvas>` inside `<div class="sc" data-sc="name">`; the box that holds it carries `.sc-host` or is a `.scenes-stage`, and a still picture (an inline SVG or an image) lies under the canvas. Without WebGL2, without scripts, or after the context is lost, the still picture stays. A scene is registered with `kit.scene(name, define)`: `define` gets the data of the block (`data-sc-data`), the state (step, mode, scroll, pointer, theme) and a few helpers, and returns the function that lists the solids of one frame.

- **Solids.** A block, a pillar, a ball, a tube, a ring, an arc, a gate, a gem and an island. A solid may melt into the solids listed just before it; groups never melt together.
- **Materials follow the status.** What is live is solid and may shine; what is being built is a frame around a ghost; what is a dream is frosted glass. Glass gives no light and is never brighter than glass.
- **Light.** One low key light with a soft shadow, the light of the sky, a cool light from behind, and up to six lights that solids carry. The ground is darker than what stands on it.
- **Words.** A label is an element of the page (`[data-l]` in `.sc-labels`); the scene pins it to a point, and labels move apart instead of sitting on one another.
- **Pace.** A scene is drawn while it is on the screen and someone is there. Left alone it slows down and then rests until the pointer, the scroll, a step or a tab comes back. The time of a frame is taken now and then: slow frames are drawn smaller, and when the smallest canvas is still slow the scene stops moving and is drawn once per change. Under `prefers-reduced-motion` a scene is one still frame of its last state. A phone (a coarse pointer or a narrow box) gets a smaller canvas.
- **Never.** The camera does not move by itself, the scroll is not captured, and a command, a version or a status chip does not move.

## What a page can rely on

- **The page works without the scripts.** The head marks `<html class="js">` and takes the mark back if `kit.js` does not load, fails, or has not started within four seconds. Only under that mark may anything wait to be shown: the headline of a first screen arrives word by word once it is seen, and stands whole when the mark is taken back. A control that needs a script carries `data-needs-js` and is not shown without it.
- **One shortcut.** `⌘K` or `Ctrl K` opens the palette. There are no single-key shortcuts.
- **Tabs.** `[data-tabs]` holds buttons with `data-tab`; panels with `data-panel` sit in the same `[data-tabs-scope]`. A panel that is not shown carries `data-off`. Tabs that rewrite one panel mark it `data-tabs-shared`. Without the scripts every panel is open and its hidden heading shows. Arrows, Home and End move between tabs; a `tab` event names the choice.
- **Two readers.** The switch People / Agents shows the files that sit next to the page (`index.md`, `index.json`, …) in place of the page, moves the focus and says so to a screen reader. `#agents` opens a page in that view.
- **Commands.** A command is `<div class="cmd"><code>…</code><button class="copy" data-copy>copy</button></div>`, each word in its own `<span>`. It wraps between words; a long address may also break after a slash, never inside a name; a word that still does not fit scrolls inside the block. In a line of a terminal a name with a hyphen is kept whole (`.nb`). On a narrow screen the command takes the whole width and the button goes under it. A command that comes from a plan says whose it is: `data-of` (the product) or `data-rec` (the record), `data-chan`, `data-way` and `data-role`. A command follows the theme; only a terminal stays dark in the light one.
- **Ways.** A plan with several ways shows each way as a group (`.way-group`, `.way-name`) with its own commands; a note (`.way-note`) says when a way records no update.
- **State is a word.** A status chip always carries its word (`live`, `building`, `in step`, `behind the latest`); colour only repeats it. A notice that is not a status (`behind the latest`, `channels disagree`) is `.chip.warn`.
- **Motion.** Everything that moves explains a process or a state. Under `prefers-reduced-motion` nothing runs: a scene shows its last picture and reads as a list, a ticker stands, the mark is one still frame.

## Motion

- **A scene.** `[data-scenes]` holds `.scenes-stage` and `<ol class="scenes-steps">`. The stage stays while the steps pass. Side by side, the step in the middle of the screen is the current one; on a narrow screen the stage stays on top and the current step is the one in the room under it. A scene that runs carries `.live`; its stage gets `data-step` and a class `at1`…`atN` for every step reached, and a `step` event names the step. Without the scripts, and under reduced motion, a scene does not run: the stage shows its last state, written in the styles as `.scenes:not(.live)`, and the steps read as a list. A part that a step has not brought yet is taken out of the keyboard's way as well as out of sight.
- **Words.** A heading with `.words` arrives word by word once, when it is seen.
- **Depth.** `.tilt` leans a card to the pointer, and a child with `.pop` lifts off it. `.float` lets a picture breathe; `.drift` and `.arrive` tie a picture to the scroll where the browser can.
- **A ticker.** `.ticker` with a `.ticker-track` runs its items in a loop and stops under the pointer and while something in it has the focus; `.ticker.back` runs the other way.
- **Numbers.** `[data-count]` counts up to its value once. The value is in the markup from the start.
- **Reading.** A hairline under the bar shows how far the page is read.
