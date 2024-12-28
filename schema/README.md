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

A record holds facts, never addresses or commands. Every definition is closed and every field of a record is required: a value nobody knows is `null`, never a missing key. The one optional field is `bundles` of the `hugs.json` of a showcase of skills: the plugins the showcase builds from the skills of its tools with `hugs bundle` (a name of a skill, not of digits alone, for each bundle and each skill in it, a skill of a bundle is never named as the bundle, and its value is `<plugin>:<skill>`). A showcase without bundles does not write the key, and the lock of a family does not hold it.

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
