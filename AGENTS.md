# Agent guide

Read [README.md](README.md) for what Hugs is and [hub/README.md](hub/README.md) for the check, the build and the guard before changing anything. The tests: `nice node --test --test-concurrency=2 'hub/*.test.mjs' 'schema/*.test.mjs'`.

## The markers of the hub skills

The hub skills keep their text in a project between markers: a block of `AGENTS.md`, `<!-- hub:<name> v1 -->` to `<!-- /hub:<name> -->`, and a region of a workflow, `# hub:<name> v1` to `# /hub:<name>`. The number in a marker is v1 and stays v1. This is a hard rule for every hub action of the family (changelog, vanity, brew, install, skills) and for the blocks Hugs itself gives:

- Never raise the number because the text, the form or a pin between the markers changed. A skill tells an outdated block or region by what it holds and rewrites it, and a project connected earlier follows by running the skill again; the release note says so.
- The number moves only when nothing else can keep an earlier release of a skill from touching what a later one wrote. That is the maintainer's decision: ask before the change and wait for the answer in words. It is never the choice of whoever writes the code, and never a way to make a migration easier.
- The commit that raises a number says why nothing else would do. A review refuses a marker above v1 that comes without that decision, and a release does not go out with one.

## Before a release

A release is a signed tag `vX.Y.Z` on main, set by the maintainer; `.github/workflows/cd.yml` tests the tagged commit and checks the skill `skills/hugs-it/` at the tag with skills-action, releases it, delivers and verifies its public note from main, then calls `cd.hub.yml`, which publishes the skill and announces the release with the links of its other channels. A tag is set on a change of `hub/`, `kit/`, `schema/`, `skills/`, `action.yml` or of the lock of the family, with its note in `docs/content/changelog/<tag>.md`; `VERSION` of `hub/release.mjs` and `metadata.version` of `skills/hugs-it/SKILL.md` are the tag without `v`, and `cd.yml` refuses a tag that is not `VERSION`.

Release note delivery layers the new note onto the latest verified live Pages snapshot (preserving its five showcase revisions) without requiring a manual full Pages rebuild before tagging. Full showcase refreshes remain a separate manual `workflow_dispatch` of `pages.yml` with reviewed `revisions`. The build reads only published notes. Never dispatch a full refresh as a substitute for the note job in CD without reviewing all five inputs.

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

<!-- hub:skills v1 -->
### Agent skills

This project's agent skills are published to the skills hub with `octomation/skills-action`: the `skills` job of `.github/workflows/cd.hub.yml` publishes the released tag, the step `Link skills` there tells the other channels of the release what this one publishes, and the `Check skills` step of the CI job `hub-check` checks every pull request. The hub shows a card per tool. Install its native Antigravity plugin directly with `agy plugin install https://github.com/<owner>/<showcase>/tree/main/plugins/<tool>`. Reinstall to update. Codex, Claude Code and `npx skills` use the same skills.

- Keep each skill in `skills/<name>/SKILL.md`. Its `name` matches the folder and `metadata.tool` names the plugin. List all names in `skills`, primary first, or omit it for one same-name skill. The field `metadata.version` equals the release tag without `v`, and `metadata.tool-version-range` names the tool versions the skill works with.
- Keep the body of every `SKILL.md` within 24,000 UTF-8 bytes after frontmatter and trimming outer whitespace. Move details into linked references. Both `check` and `publish` enforce the limit.
- Give every skill `metadata.summary`: one line of at most 160 characters for people, next to the description for agents; and `metadata.platforms` (`macos linux windows`, separated by spaces): the tool's platforms for the main skill, the same or fewer for an extra skill.
- Keep `skills`, `platforms`, `embedded`, `binary`, `binary-agents`, `mcp` and `guide` in sync in `Check skills` and the `skills` job. Keep `skills` in sync in `Link skills` too. `catalog-repository` names the hub in `Link skills` and the `skills` job; `Check skills` takes `event-file: ${{ github.event_path }}` and makes zero network calls; `publish` writes only to a hub whose `hugs.json` is of the type `skills`.
- Only with `embedded: true`, list the agents the binary actually supports in `binary-agents` (space-separated `antigravity`, `codex`, `claude-code`). Omit it when unknown or until the publisher and showcase both read `surface.agents`.
- A release that was published keeps its skills: to change them, release a new version. Running `Hubs` by hand with the tag of the version the hub holds writes its card again from the repository and the release and keeps the published skills; with an older tag the hub published, it writes that version's file in the history of the hub and leaves the card and the skills, and an older version the hub never published is refused. Either run may also write this repository's line for the plugin name in the hub's `ownership.yml`.
- When `publish` is refused because the hub does not admit this repository, its message carries the command for an owner of the hub's organization (`PUB_SKILLS`, one key per repository, whatever tools and skills it publishes). Once it has run, rerun the failed job. When it is refused because the plugin name, the tool, is held by another repository in the hub's `ownership.yml`, name the tool otherwise, or ask the hub's maintainer to move the line; the first publication claims a free name. An extra skill may share its name with a skill of another plugin.
<!-- /hub:skills -->
