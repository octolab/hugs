<!-- hub:presentation v1 -->
### How the hubs present this project

The OctoLab hubs (Go modules, skills, the Homebrew tap, install scripts) build this project's card from what this repository publishes. Nothing is written by hand in the hubs, so keep these in order.

Once:

- **Repository description** — one line, `<emoji> <what it is>.` Every hub shows it.
- **Website** — the https address of the project's site, if it has one.
- **Topics** — declare the axes with topics of the form `<axis>--<value>`: one `kind--<kind>` (a template repository needs none: the Template flag says it), one `theme--<theme>`, at most one `family--<family>`, optionally one `series--<slug>` within that family, and `status--<status>` when the project is not active. An archived project is declared by the Archived flag. The prefixes `kind--`, `theme--`, `family--`, `series--`, `status--` are reserved. Values are open; the ones in use today are:
  - kinds: `cli`, `app`, `action`, `service`, `library`, `research`, `catalog`, `template`, `site`
  - themes: `agents`, `dev-workflow`, `knowledge`, `productivity`, `go-toolkit`, `platform`
  - families: `octolab`, `tact`, `sparkle`, `hugs`, `lifeos`
  - statuses: `experimental`, `legacy`
- **Project guides** — `.github/hugs.json` may hold `{"guides":{"human":"docs/","agent":"docs/agents/"}}`. Supply either path or both, relative to the HTTPS website. Remove or adapt this file when creating a project from a template. Activate guides or series only once every target showcase accepts them.
- **README** — open it with `# Name` and a paragraph about the project before the first subheading. The hubs take the title from that heading and the description from that paragraph. For them to get both: the heading is a `#` line, not `<h1>` and not an underlined title, and not a generic word (`Tool`, `Service`, `Module`, `Library`, `Template`, `Project`); the paragraph stands outside a quote, is not set wholly in bold or italics, and is at most 400 characters. A quote, badges and a bold line in the header are fine, but none of them becomes the description.
- **`docs/public/thumb.png`** — PNG, 2400×1260 or 1200×630, at most 2 MiB. Use the same file as the site's `og:image`.
- **`docs/public/icon.svg`** — a square mark, at most 64 KiB, no scripts and no external references.

For every release:

- If the project publishes a GitHub release, title it `<tag> — Slogan.` with a slogan of at most 48 characters, the same as the heading of the release note. The hubs show the slogan as "what is new". A project released by a tag alone needs nothing here.
- Before creating the tag, run `command: check` of every hub action this repository uses and fix what it refuses; read its warnings.
- The release publishes to every hub this repository uses in one run: `cd.yml` calls `.github/workflows/cd.hub.yml` after the release is built. The `check` steps run in CI on every pull request and push to `main`.

Between releases the hubs do not follow this repository: a change of the description, website or topics reaches them only when the project publishes again. To update the cards without a new release, run the `Hubs` workflow (`.github/workflows/cd.hub.yml`) by hand; an empty tag means the latest stable release.
<!-- /hub:presentation -->
