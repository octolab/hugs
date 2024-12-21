# The pictures of the kit

Six pictures, one hand. Each catalog has an object and the front door has one. A picture only decorates: a page says the same in words, and every `<img>` here has an empty `alt`.

| File | Where it is used |
| --- | --- |
| `install.webp`, `brew.webp`, `go.webp`, `skills.webp`, `changelog.webp` | The hero of a catalog and its card on the landing. |
| `door.webp` | The front door on the landing: it lies under the scene `door` and stays when the scene does not run. |

## How they were made

The pictures were generated with the OpenAI Images API, model `gpt-image-2.6-sunburst`, quality `high`, on a transparent background, at 1024×1024. They were then scaled and saved as WebP with `cwebp -q 84 -alpha_q 90 -resize 720 0`. No name, logo or text was asked for, and none is in a picture.

Every prompt is a subject followed by one shared description of the hand:

> One single object, centred, floating, with generous empty space around it. Premium 3D product render: soft matte ceramic and frosted glass, gently rounded edges, studio lighting with a soft key light from the upper left and a thin coloured rim light, subtle inner glow. Minimal, calm, precise. Fully transparent background. No text, no letters, no numbers, no logos, no people, no faces, no hands.

| Picture | Subject |
| --- | --- |
| `install` | A pill-shaped capsule of frosted glass lying horizontally, with one short glowing emerald green bar of light inside it like the cursor of a command line, and a small chevron of emerald light floating just in front of the capsule. The capsule rests on a thin matte ceramic cradle. |
| `brew` | A small beer tap handle and spout as an abstract sculptural object, in warm amber glass with a glowing amber core, a single drop of light about to fall. |
| `go` | A rounded milestone marker post of matte ceramic standing on a small round base, with a glowing azure blue ring of light around its top and a short curved ribbon of frosted glass leading up to it like a path that ends exactly at the marker. |
| `skills` | A neat stack of three thick cards of frosted glass, slightly fanned, floating one above another. The top card glows soft violet from inside and a single tiny violet spark of light hovers just above it. A thin matte ceramic bookmark ribbon runs through the stack. |
| `changelog` | A small spool of matte ceramic from which a wide tape of frosted glass unrolls in one elegant curve. Along the tape, at even intervals, sit small glowing coral red beads of light, like dates on a timeline; the newest bead near the spool is the brightest. |
| `door` | A single free-standing door of frosted glass in a slim matte ceramic frame, standing on a small rounded ceramic step, slightly ajar. Warm white light spills out through the opening onto the step. The door has one small round handle. Thin rim lights in emerald, amber, azure and violet touch the four edges of the frame. |

## A new picture

Keep the hand: the same description after the subject, a transparent background, no text. Check a new picture on the dark and on the light theme before it goes in, and keep it under 40 KB.
