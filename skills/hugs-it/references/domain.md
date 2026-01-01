# The domain of Hugs

A tool is released once and reached through several channels. Hugs keeps
the facts of each release in one showcase per channel and builds every page,
address and command from them.

```text
project ── release ──> publisher (its release workflow)
                         ├─ link    each action says what its channel publishes
                         └─ publish each action writes one record into its showcase
showcase (hugs.json, ownership.yml) ── check, build, guard: octolab/hugs ──> the site of the showcase
family.json + family.lock.json ── site: hub/hugs.mjs ──> the front door of every project
```

## The parties

**Project.** A repository that releases a tool with a signed, annotated tag
`vX.Y.Z` and a GitHub release. One repository is one product: its front door
is at `<site of the family>/<name of the repository>/`.

**Publisher.** The release workflow of a project. Its job `hub` calls
`.github/workflows/cd.hub.yml`, where the job `links` gathers the link of
every channel and one job per channel runs `publish` of its action. The
skill of each channel writes its regions of this layout and its blocks of
the project's `AGENTS.md`. For a changelog, a multi-channel publisher keeps
`# hub:publish:changelog v1` in `cd.hub.yml` (receiving `links` as
neighbours) alongside its link region, while a standalone project may keep
`# hub:announce:changelog v1` in the release workflow without forced
relocation; a project never runs both. A publisher mints a token of the
GitHub App for the showcase; it never reads the showcase otherwise.

**Action.** One per type, in octomation: `install-action`, `brew-action`,
`vanity-action`, `skills-action`, `changelog-action`. Each has `check`
before the tag, `link` for the other channels, `publish` from the release,
and the check a showcase runs on its records. Each keeps the CUE files of
`schema/` of octolab/hugs byte for byte.

**Showcase.** A repository of one type with `hugs.json` at its root:

```json
{ "schema": 1, "type": "skills", "site": "https://skills.example.org", "marketplace": "example" }
```

`schema` is the highest contract it accepts; `site` is https and a host,
with no path; `marketplace` is only for skills, the name its commands use.
A showcase of skills may also declare `bundles`, from Hugs v0.2.2: each a
plugin `plugins/<bundle>/` that `hugs bundle` builds from the skills its
tools published, `{"<bundle>": {"description": "…", "skills": {"<name in the
bundle>": "<plugin>:<skill>"}}}`. A showcase without bundles writes no key.
The repository is not written there: the build is given it. A showcase holds
data, its `ownership.yml` and its workflows; Hugs draws every page.

**Names.** `ownership.yml` at the root of every showcase holds the names it
serves, one line per name, `<name>: {"<repository id>": "owner/repo"}`,
sorted bytewise, nothing else, with a final newline; empty, it holds none.
The first publication of a name claims it in the commit of its record; a
name whose line gives another repository is refused. A maintainer reserves
a name by adding its line, and only removing the line frees it. The check of
the action of the type holds every record to the line of its name, and
`publish` refuses a showcase without the file. One repository may hold several
names.

**Hugs.** octolab/hugs: the contract in `schema/`, the check, the build and
the guard in `hub/`, the action in `action.yml`, and the lock of the
OctoLab family. `node hub/hugs.mjs` has six commands: `check`, `build`,
`bundle`, `lock`, `site`, `guard`; the action runs `check`, `build`,
`bundle` (with `mode`: `write`, `check` or `plan`) and `guard`.

**Family.** `family.json`, written by its owner:

```json
{ "schema": 1, "name": "Example", "site": "https://hugs.example.org", "showcases": ["example/install", "example/skills"] }
```

**Lock.** `family.lock.json` next to it: the `hugs.json` of every showcase,
in the order of `family.json`, as `node hub/hugs.mjs lock` took them,
without `bundles`: a change of a bundle needs no new lock. Nobody edits it. A showcase knows only its own site and reads the sites of
its neighbours from the lock; a showcase outside the lock builds without the
bar of the family and without neighbours.

## The records

**Card.** The facts of a project in a showcase of cards (install, brew,
vanity, skills) at `catalog/<name>/index.json`, with its pictures next to
it. Brew, vanity and skills keep one card per repository; install may keep
one per build, and the main one stands for the repository. A vanity card
lies at the path of its module under the host of the site.

**Version.** `history/<name>/<tag>.json`: one file per release the showcase
listed, written in the commit of the card. A card at a tag agrees with the
file of that tag, commit by commit.

**Announcement.** A changelog keeps no cards: one file per event at
`history/<project>/<day>-<key>.json`, with its picture `<day>-<key>.png`.
The key is the tag, the milestone or `revived`.

**Profile.** `published`: written by `publish` of the project's own release.
`derived`: written once by `describe` of the action when the showcase was
filled, for a project whose release had not published yet. The next
publication replaces it.

**written_by.** The action and its version that wrote the record,
`octomation/skills-action@v0.4.0`, or `manual` for a hand-written
announcement. The survey reads it to find the publishers on old versions.

**Link.** What one channel of a release tells the others, `#<Type>Ref` of
the contract: its type, the repository of its showcase, the name of the
project there, the tag and the facts of the channel, never the address of
the showcase, which comes from the lock (a changelog link names the notes of
the release, an address of the project). The
job `links` gathers them into a JSON array, the input `links` of every
`publish`, and they become `neighbors` of the card, the link to its own
showcase dropped.

**Neighbours.** Hugs draws the block of each neighbour from the link and the
lock: the site of that showcase and the commands its type composes. A link
to a showcase outside the lock, or of another type than the lock holds it
as, is not drawn, with a warning. A missing link is never an error.

**Showcase tag.** brew, vanity and skills tag the publication commit
`<name>--vX.Y.Z` in the showcase. Skills installs a version by it. The
ruleset of tags keeps those tags from moving.

**Gate.** `PUB_INSTALL`, `PUB_BREW`, `PUB_VANITY`, `PUB_SKILLS`,
`PUB_CHANGELOG`: an organization variable shared with its showcase alone,
the register of publishers `{"<repository id>": "owner/repo"}`. Being a key
admits the repository, once, whatever names it publishes; the value is for
people, and a renamed repository stays admitted by its id. `publish`
refuses a repository whose id is not a key. The gate holds no names and
decides nothing else; no check of a showcase reads it. It states intent and
stops mistakes; it is not an access boundary.

**Guard.** `command: guard` of the action of Hugs, the last step of the
deploy job before `actions/deploy-pages`. A re-run of an old run's deploy
job skips the checks and would put an old build over a newer site; the
guard refuses it, and lets the head of a rewritten default branch replace a
site the branch lost. The deploys of a showcase take turns in one
concurrency group with `queue: max`.

## The contract

One CUE package, `hugs`, number 1, checked with cue v0.18.0. Every
definition is closed, and every field of number 1 is required: a value
nobody knows is `null`, never a missing key. A record holds facts, the
links its project gives among them (`project.url`, `links.release`,
`links.notes`, `guide`), never an address or a command of a showcase: Hugs
composes those from the facts and `hugs.json`.

| Definition | File |
| --- | --- |
| `#Showcase`, `#Family`, `#Lock` | `hugs.json`, `family.json`, `family.lock.json` |
| `#InstallRecord`, `#BrewRecord`, `#VanityRecord`, `#SkillsRecord` | a card |
| `#InstallVersion`, `#BrewVersion`, `#VanityVersion`, `#SkillsVersion` | a version |
| `#ChangelogVersion` | an announcement |
| `#InstallRef`, `#BrewRef`, `#VanityRef`, `#SkillsRef`, `#ChangelogRef` | a link |
| `#VanityEntry`, `#VanityRevoked` | `modules/<module path>.json`, `revoked/<name>.json` |

A field added later is optional and keeps the number: a document without it
means what it meant. A reader older than the field refuses a document that
carries it, so the field rolls out from the readers to the writers. Any other
change of the form is the next number; Hugs reads a document of the number
before with a warning, through its step in `hub/contract.mjs`, and refuses a
document of a later number.

## What Hugs builds

**The site of a showcase.** The index with its twins `index.md` and
`index.json`, a page per card with its twins, the feed, `llms.txt`, `CNAME`
and `404.html`, and with `--manifest` the SHA-256 of every file. Every command on a page is composed by the rule of the type
from the checked fields of a record and from `hugs.json`.

**The front door.** The site of a family has a page per product: the union
of its cards across the showcases, one channel per showcase, each with its
version and the place its record lives. It says which channel is behind,
and when an agent must stop and ask.

**The facts.** `family.facts.json` next to the lock, read by
`hub/take.mjs` from the GitHub API: issues, discussions, archived, funding,
a security policy. A door of the front page opens only when a fact stands
behind it.
