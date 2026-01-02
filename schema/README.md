# The contract of Hugs

`schema/` is the contract between the actions that write records, the showcases that keep them and Hugs that checks and builds them: one CUE package, `hugs`, number 1, checked with `cue` v0.18.0.

| File | Definitions |
| --- | --- |
| `schema.cue` | `#Type`, `#Showcase` (`hugs.json` of a showcase), `#Family` (`family.json`), `#Lock` (`family.lock.json`) |
| `core.cue` | `#Core` of a card, `#Project`, `#RefCore` and `#Neighbor` of a link to a neighbour, the shared strings, time and key |
| `install.cue` | `#InstallRecord`, `#InstallVersion`, `#InstallRef` |
| `brew.cue` | `#BrewRecord`, `#BrewVersion`, `#BrewRef` |
| `vanity.cue` | `#VanityRecord`, `#VanityVersion`, `#VanityRef`, `#VanityEntry`, `#VanityRevoked` |
| `skills.cue` | `#SkillsRecord`, `#SkillsVersion`, `#SkillsRef` |
| `changelog.cue` | `#ChangelogVersion`, `#ChangelogRef` |

A record holds the facts from which Hugs builds addresses and commands. Definitions are closed. Required fields use `null` for unknown values where the definition permits it. Cards may include [project guides](#project-guides).

The optional `bundles` field in the `hugs.json` of a skills showcase names the plugins the showcase builds from the skills of its tools with `hugs bundle` (a name of a skill, not of digits alone, for each bundle and each skill in it, a skill of a bundle is never named as the bundle, and its value is `<plugin>:<skill>`). A showcase without bundles does not write the key, and the lock of a family does not hold it.

The optional `featured` field in `family.json` (`#Family`) is a non-empty list of unique product passport names (`#ProductName`) chosen by the family owner. When present, its first entry leads the landing page stage (`#how`) and its entries populate the front door tabs (`#door`) in the declared order; every product in the showcases still gets its full passport pages and appears in the automatic release/tool tickers, command palette and machine-readable indices.

A repository has one card in a showcase of brew, vanity or skills; in a showcase of install it may have several, one per build of the project, and the card named as the repository, else the one of the newest tag, stands for it. The check of Hugs holds this, not the package.

`examples/` is a made-up family: six showcases, one folder each (`hugs.json`, `catalog/`, `history/` and the inventory of the type, with a bundle in the showcase of skills), three projects, `family.json` and its lock. `negative/` holds records with one error each.

## Check a record

Vet a file of a showcase with the definition of its place, `<hugs>` being a checkout of this repository:

```sh
cue vet -c -d '#Showcase'      <hugs>/schema/*.cue hugs.json
cue vet -c -d '#BrewRecord'    <hugs>/schema/*.cue catalog/<key>/index.json
cue vet -c -d '#BrewVersion'   <hugs>/schema/*.cue history/<key>/<tag>.json
cue vet -c -d '#VanityEntry'   <hugs>/schema/*.cue modules/<module path>.json
```

`node --test 'schema/*.test.mjs'` checks the package itself: the examples pass, the negative examples fail.

## Change the package

The next number of the contract is only for a change that breaks a reader of the earlier number: a field that becomes required, a value it no longer accepts, a meaning that changes. A new optional field keeps the number: a document without it is what it was. The definitions stay closed, so a Hugs older than the field refuses a document that carries it: a showcase writes the field only once it takes a Hugs that knows it, and what its neighbours read of it, the lock of a family, leaves the field out (`bundles`).

A contract evolves, it does not start over: the next number reads the one before it, with a warning that names the document and says to publish it again, as long as Hugs has the step between the two (`hub/contract.mjs`). A document with no step to the current number is refused, and so is one of a later number than Hugs reads. The package holds only the current number: Hugs reads a document of an earlier one as the current one before `cue vet`.

## Embedded skills

An embedded skill may declare the agents its binary installer supports. For example, `"surface": {"embedded": true, "binary": "rocket", "agents": ["codex", "claude-code"], "mcp": false}` enables an offline `rocket skill install --agent` command for each listed agent. The optional `agents` list accepts `antigravity`, `codex` and `claude-code`, each at most once. Omit the list when capabilities are unknown. A non-embedded surface cannot declare agents.

The field stays on the card. A history entry pins the plugin and a neighbour links to the plugin. Neither claims to know the installed binary. Update the showcase readers and publisher's shared package before enabling `binary-agents` in a project.

## Project guides

A card can carry `project.guides` with `human`, `agent` or both. Each value is a path relative to `project.url`, treated as a directory. For example, `{"human":"start/","agent":"readers/agent.md"}` at `https://example.org/tools` points to `https://example.org/tools/start/` and `https://example.org/tools/readers/agent.md`. The project owns these paths. A change of the homepage moves both links when the card is published again.

Use plain path segments with no leading slash, query, fragment or traversal. Omit the field when the project supplies no guide. A template without a human guide links to its repository. Hugs only offers an agent guide if the project supplies one.

The record stays at schema 1. Earlier readers with closed definitions of `#Project` refuse extra fields. Update readers and validators before publishers write guides.

Any project can supply guides, independently of its kind or series. The publisher reads `.github/hugs.json` from the checkout for a check and from the exact release commit for publication. The file is UTF-8 JSON, at most 4096 bytes, with just one property, for example `{"guides":{"human":"docs/","agent":"docs/agents/"}}`. The showcase's own `hugs.json` stays at its root. Use an HTTPS website. The reader drops the website's query and fragment and keeps its path prefix. Remove or adapt the file when initializing a project from a template.

## Project series

A single `series--<slug>` topic adds `project.series` to a **card**. It needs a `family--<slug>` topic. Each value uses lowercase ASCII letters, digits and single hyphens. Leave the series out when there is none. Multiple values, an empty value and a series without a family fail publication. Only a card has these fields. A version or an announcement does not establish membership.

A publisher admitted to a showcase declares membership. It conveys neither trust nor permission to run a command. The pair of slugs identifies a series within one showcase network. The list in `family.json` describes that network, independently of the projects' topics.

Publisher builds take the CUE files and the project declaration reader from the [Hugs package](../record-core/README.md). Run `npm run check:dist` in the publisher to check the shipped schema, entry points and resources against a clean build.
