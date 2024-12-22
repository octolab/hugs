# The pictures of the kit

Glossy objects in one hand: a picture per catalog, the logo of Hugs and the front door. A picture only decorates: a page says the same in words, and every `<img>` here has an empty `alt`.

| File | What it shows | Where it is used |
| --- | --- | --- |
| `install.webp` | A shipping box. | The first screen of the catalog, its card on the landing, its seat round the door. |
| `brew.webp` | Two mugs that clink. | The same three places. |
| `go.webp` | A prince: a path of your own name. | The same three places. |
| `skills.webp` | A stack of three books. | The same three places. |
| `changelog.webp` | A megaphone. | The same three places, and the first screen of the changelog on its own host. |
| `logo.webp` | Five cushions, one in the tone of each catalog, hugged by two arms. | The still picture of the first screen of the landing. |
| `logo-cushions.webp`, `logo-arms.webp` | The same logo in two layers. | The moving logo: the arms close round the stack. |
| `door.webp` | A door ajar, light behind it. | The front door on the landing. |
| `<name>.depth.webp` | The depth of the picture of that name. | `relief.js` gives the picture volume with it. |
| `<name>.icon.png`, `hugs.icon.png` | The picture at 64×64. | The icon of a tab: a catalog shows its own, every other site of the line shows the logo. |

The line drawings of the same objects (the mark in the bar and the small drawing next to the name of a catalog) are inline SVG in `hub/shell.mjs`.

## A depth map

`<name>.depth.webp` is 256×256 and lossless. It holds two heights of the picture, where white is the point nearest to the reader and dark grey is the farthest part of the object.

- **Red** is the height a point of the picture is shifted by as the picture leans. It goes on beyond the outline of the picture, holds for two texels and then falls to nothing. An outline is then never a cliff: a cliff makes the shader stretch the last, half-transparent pixels of the picture over a wall that the picture has no colour for, and the outline frays.
- **Green** is the height the light reads. It fades at the outline, so the edge of an object catches the light.
- **Alpha** marks a part that moves by itself: it is opaque on the body and about one third opaque on the small parts that fly off it (the sparkles over the mugs, the sound of the megaphone).

`relief.js` reads all three: it shifts each point by the red height, lights it by the slope of the green one, and throws the marked parts out from a point of the body.

## How they were made

The pictures were generated with the OpenAI Images API, model `gpt-image-2.6-sunburst`, quality `high`, on a transparent background, at 1024×1024. No name, logo or text was asked for, and none is in a picture. [`make/`](make) holds everything that made them:

| File | What it is |
| --- | --- |
| `make/prompts.json` | A job per file: its subject, the pictures it is drawn after, and one of four shared descriptions of the hand (`style`). |
| `make/ref/` | The flat tile each object of a catalog and the logo were drawn after. |
| `make/gen.mjs` | Sends the named jobs to the API and writes the answers to `make/gen/`, which is not kept in git. |
| `make/assets.mjs` | Turns `make/gen/` into the files of this folder. It needs `ffmpeg` and `cwebp`. |

A job comes in one of four kinds. An object (`glossy`) is drawn after its tile. A layer of the logo (`layer`) is an edit of the finished logo: one job removes the arms and completes the cushions under them, the other removes the stack and keeps the arms where they are, so the two layers lie on each other. The door (`same`) is drawn after two finished pictures, so that it keeps their hand. A depth map (`depth`) is an edit of the finished picture: the model draws it in greys, aligned to the picture, and the job adds one sentence that names the nearest and the farthest part of that object.

`assets.mjs` saves a picture with `cwebp -q 84 -alpha_q 92` at 720×720. For a depth map it scales the answer of the model to 256×256, smooths it inside the outline of the picture, stretches it to the range from 0.12 to 1, carries it out beyond the outline, and saves it lossless: a lossy depth map shows as a grain on a glossy surface. It prints how well the outline of the depth meets the outline of the picture, and the box of every separate part it found.

## A new picture

1. Add a job to `make/prompts.json`: a name, the subject, `"style": "same"` and two pictures to draw after, for example `"ref": ["../install.webp", "../logo.webp"]`. Add the job `<name>.depth` with `"style": "depth"`, `"background": "opaque"`, `"ref": "gen/<name>.png"` and the sentence about its nearest and farthest part.
2. Run `OPENAI_API_KEY=… node kit/art/make/gen.mjs <name>`, look at `make/gen/<name>.png`, then run it for `<name>.depth`. Every run is paid for.
3. Run `node kit/art/make/assets.mjs <name>`. The outline of the depth should meet the outline of the picture at 97% or more.
4. Give the picture a rig in `relief.js`, and check it on the dark and on the light theme, leaning both ways.

Keep a picture under 60 KB and a depth map under 24 KB.
