# Hugs kit

The shared look and behaviour of the line: hugs.octolab.net and the catalogs install, brew, go, skills and changelog. Plain CSS and plain scripts, no dependencies, no request to another origin.

| File | What it holds |
| --- | --- |
| `kit.css` | Tokens, type, the bar, controls, cards, the terminal, the record card, doors, the pane of the other reader, the palette, the foot. |
| `kit.js` | Theme, copy, tabs, the two readers, the palette, the filters of a catalog, the typed terminal. |
| `motion.css`, `motion.js` | What moves: page transitions, the reading hairline, headings that arrive word by word, cards that tilt, tickers, scroll scenes, numbers that count up. |
| `relief.js` | Pictures with volume: a picture and its depth map, one fragment shader, a light that follows the pointer. |
| `catalog.css` | The skeleton of a catalog and of a product page. |
| `instruments.js` | Product selection and local platform hints. The catalog builds each tab with its answer. |
| `changelog.css`, `changelog.js` | The changelog: the log, an announcement, and the instrument "Since your version". |
| `landing.css`, `landing.js` | The landing and the front door of a product. |
| [`art/`](art/README.md) | Glossy pictures in one hand: an object per catalog, the logo and the door, each with its depth map and its icon. `art/make/` holds the prompts and the scripts that made them. |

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

Two arms hug a stack of five, one layer in the tone of each catalog, in the order of the switcher. The arms take the colour of the text. It is the same on every site of the line; a catalog is told apart by its own drawing, not by a mark of its own. There is no face in it. In plain text the mark is written 👐. `mark()` in `hub/shell.mjs` draws it; the bar and the foot of every page show it.

The mark is the line drawing of the logo in `art/`: five cushions hugged from behind. On the first screen of the landing the logo is an object with volume, and its arms close round the stack now and then and while the pointer is on it.

Each catalog has a line drawing after its picture: a box, two mugs that clink, a crowned face, a stack of books, a megaphone. `glyph(hub)` in `hub/shell.mjs` draws it in the colour of the text around it; the switcher of the bar shows it next to the name. The icon of a tab is the glossy picture itself at 64×64: a catalog shows its own, every other site of the line shows the logo.

## Pictures with volume

`relief(name)` in `hub/shell.mjs` writes `<span class="relief" data-relief="name">` with the still picture `art/<name>.webp` inside. `relief.js` puts a `<canvas>` over the picture and takes over once it has drawn: the still picture stays without WebGL, without the scripts and under `prefers-reduced-motion`. The script is loaded only by a page that has such a picture.

- **Volume.** A picture leans to the pointer and with the scroll. Each point is shifted by its depth, so the near parts move over the far ones, and no edge is stretched.
- **Light.** The slope of the depth lights the surface, and a glint follows the pointer. On a dark page a thin light runs along the edge.
- **Parts that move.** A rig in `relief.js` names the layers of a picture and what moves: the arms of the logo close round the stack, the sparkles fly up from the mugs, the sound flies out of the megaphone. A press on the card or the link that holds a picture pushes it in.
- **Pace.** A picture is drawn only while it is on the screen. All pictures of a page share one WebGL context.
- **Never.** A picture does not carry a fact: a version, a command or a status is never part of it.

## What a page can rely on

- **The page works without the scripts.** The head marks `<html class="js">` and takes the mark back if `kit.js` does not load, fails, or has not started within four seconds. Only under that mark may anything wait to be shown: the headline of a first screen arrives word by word once it is seen, and stands whole when the mark is taken back. A control that needs a script carries `data-needs-js` and is not shown without it.
- **One shortcut.** `⌘K` or `Ctrl K` opens the palette. There are no single-key shortcuts.
- **Tabs.** `[data-tabs]` holds buttons with `data-tab`; panels with `data-panel` sit in the same `[data-tabs-scope]`. A panel that is not shown carries `data-off`. Tabs that rewrite one panel mark it `data-tabs-shared`. Without the scripts every panel is open and its hidden heading shows. Arrows, Home and End move between tabs; a `tab` event names the choice.
- **Two readers.** The switch People / Agents shows the files that sit next to the page (`index.md`, `index.json`, …) in place of the page, moves the focus and says so to a screen reader. `#agents` opens a page in that view.
- **Commands.** A command is `<div class="cmd"><code>…</code><button class="copy" data-copy>copy</button></div>`, each word in its own `<span>`. It wraps between words; a long address may also break after a slash, never inside a name; a word that still does not fit scrolls inside the block. In a line of a terminal a name with a hyphen is kept whole (`.nb`). On a narrow screen the command takes the whole width and the button goes under it. A command that comes from a plan says whose it is: `data-of` (the product) or `data-rec` (the record), `data-chan`, `data-way` and `data-role`. A command follows the theme; only a terminal stays dark in the light one.
- **Ways.** A plan with several ways shows each way as a group (`.way-group`, `.way-name`) with its own commands; a note (`.way-note`) says when a way records no update.
- **State is a word.** A status chip always carries its word (`live`, `building`, `in step`, `behind the latest`); colour only repeats it. A notice that is not a status (`behind the latest`, `channels disagree`) is `.chip.warn`.
- **Motion.** Everything that moves explains a process or a state. Under `prefers-reduced-motion` nothing runs: a scene shows its last picture and reads as a list, a ticker stands, a picture with volume is its still image.

## Motion

- **A scene.** `[data-scenes]` holds `.scenes-stage` and `<ol class="scenes-steps">`. The stage stays while the steps pass. Side by side, the step in the middle of the screen is the current one; on a narrow screen the stage stays on top and the current step is the one in the room under it. A scene that runs carries `.live`; its stage gets `data-step` and a class `at1`…`atN` for every step reached, and a `step` event names the step. Without the scripts, and under reduced motion, a scene does not run: the stage shows its last state, written in the styles as `.scenes:not(.live)`, and the steps read as a list. A part that a step has not brought yet is taken out of the keyboard's way as well as out of sight.
- **Words.** A heading with `.words` arrives word by word once, when it is seen.
- **Depth.** `.tilt` leans a card to the pointer, and a child with `.pop` lifts off it. `.float` lets a picture breathe; `.drift` and `.arrive` tie a picture to the scroll where the browser can.
- **A ticker.** `.ticker` with a `.ticker-track` runs its items in a loop and stops under the pointer and while something in it has the focus; `.ticker.back` runs the other way.
- **Numbers.** `[data-count]` counts up to its value once. The value is in the markup from the start.
- **Reading.** A hairline under the bar shows how far the page is read.
