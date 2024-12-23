# The site of Hugs

`hub/` builds hugs.octolab.net: the landing, the front door of every product and, for a preview, the catalogs of the line and the changelog on the shared kit. The same code builds changelog.octolab.org as a site of its own. Everything is static and comes from release records. There are no dependencies: Node 22 or newer is enough.

```sh
node hub/build.mjs               # the site with the preview of the catalogs, into dist/
node hub/build.mjs --no-preview  # the site as it is deployed: the catalogs live on their own domains
node hub/build.mjs --site changelog --records <folder>  # changelog.octolab.org from a folder of announcements
node hub/serve.mjs               # build, then serve dist/ on a free loopback port
node --test 'hub/*.test.mjs'     # the tests
GH_TOKEN=<token> node hub/take.mjs  # take the copy of the public records again, into records/
```

A catalog builds its own site with the action at the root of this repository, taken by the commit of a release tag:

```yaml
- uses: octolab/hugs@<sha> # vX.Y.Z
  with:
    site: changelog
    records: changelog
    out: dist
```

A release tag is set on a change of `hub/` or `kit/`, and on a new copy of the records that adds or removes a product: the site of the changelog names the front door of a product and the repositories of the line from that copy. A copy that only moves versions needs no tag. Dependabot of the catalog moves the commit with a pull request; a build that fails leaves what is deployed, and a change of this repository never reaches a catalog by itself.

## What the build writes

| Path | What it is |
| --- | --- |
| `index.html` | The landing. |
| `index.md`, `index.json`, `llms.txt`, `feed.xml` | The same page for an agent: a Markdown twin, the index of the line, a pointer file and the releases as an Atom feed. |
| `schema/product.v0.json` | The JSON Schema of a passport. |
| `<product>/index.html` | The front door of a product. |
| `<product>/index.md`, `<product>/index.json`, `<product>/latest.json` | The twin, the passport and the latest version alone. |
| `preview/<catalog>/` | The catalogs install, brew, go and skills on the kit, built from the same records, each page at the address its catalog serves it at: `catalog/<name>/` and the installer itself at `<name>` for install, `<name>/` for brew, the path of the module for go, `tools/<name>/` for skills. Preview only. |
| `preview/changelog/` | The changelog of the line as it stands on its own domain: the index with its twins and feed, a page per announcement, a page per project. Preview only. |
| `preview/maker/` | The same announcements as a second edition: the list a maker's own site would show. Preview only. |
| `kit/` | The shared styles, scripts and pictures, copied as they are. |
| `CNAME` | The domain of the site: `hugs.octolab.net`, or `changelog.octolab.org` for the site of the changelog. |

With `--site changelog` the build writes the changelog alone, at the root: the index with its twins and feed, a page per announcement at `<id>/`, a page per project, the kit and the `CNAME`. `--records` names the folder that holds one folder per announcement; without it the build reads the copy under `records/changelog/`. A passport links to the announcements of its product on changelog.octolab.org, and an announcement links back to the passport on hugs.octolab.net.

## Where the facts come from

- `records/` is a copy of the public records of the five catalogs, taken by `take.mjs` and never edited by hand. The build reads this copy and nothing else: a release reaches the site when the copy is taken again.
- `take.mjs` reads each catalog from its public repository, or from a folder named with `--from <catalog>=<folder>`, and copies what the build reads: for install, brew and skills `catalog/<name>/` and `history/<name>/`; for go `cards/<name>/`, the entries of the modules under `modules/` and `history/<name>/`; for the changelog one folder per announcement. Pictures stay in the catalogs. `records/snapshot.json` says when the copy was taken and at which commit of each catalog; the site shows the date. A catalog read from a folder that is not a clean checkout of it has no commit there.
- `records/repositories.json` is what the public repositories say about themselves, read from the GitHub API by the same run (it needs a token in `GH_TOKEN`): whether issues and discussions are on, whether the repository is archived, whether it has a funding file, a security policy, and private vulnerability reports. A door is shown only when a fact stands behind it; a private repository says nothing, and no door opens on it.
- `fixtures/changelog/<id>/` is test data: two announcements for the demonstration of a second edition. They carry one more field, `home`, which the released contract of the record does not have, and only a build with the preview reads them.

A product is one repository. Its passport is the union of its records in the catalogs: one channel per catalog, each with its own version and the place its record lives (`source`: a repository and a path). When the channels hold different versions, the passport says which one is behind (`drift`, `behind`); a channel that records no version is not compared (`behind: null`, `version: null`).

Every document tells an agent when to stop (`stop_if`), and each condition names a field that document has. A passport and a record list the cases of a product: a version nobody recorded, a platform the plan does not cover, a channel that is behind, a channel without a version, a release that is announced and not delivered, no consent of the person. The index of a catalog and the index of the line list only two: read the page of the product first, and ask the person. Every Markdown twin, of a product and of an index, says the same under **When to stop**.

A channel's plan is a list of ways (`plan.ways`): the tool a way needs and each command of its life (`once`, `install`, `start`, `open`, `update`, `check`, `pin`, `remove`). `plan.pick` says how to read the list: `one` when each way does the whole job, `each` when every way installs its own part (`part`). `plan.platforms_by` says who names the platforms: `record` when the record lists them, `channel` when the list is where the channel itself runs, `none` when nobody names them. The page, the Markdown twin and the record are all rendered from that list, and a way keeps its commands together in each of them: a way without an update says so next to its own commands.

## The changelog and its editions

The changelog is a catalog of announcements, one per release. A catalog is its records and their contract; a site that shows them is an edition: an address, a scope and a look.

- An edition names what it holds. The edition of the line, changelog.octolab.org, holds the repositories of the line, listed by name, and every announcement whose home it is; it gives each a page. The edition of a maker holds everything, as one list with an anchor per announcement. That second edition is a demonstration on a placeholder address: a build with the preview makes it under `preview/maker/`, and a build that is deployed (`--no-preview`, `--site changelog`) has one edition and does not name the placeholder anywhere.
- An announcement has one address: its place in the edition it was first published in (in the line, `https://changelog.octolab.org/<id>/`). A record that names no `home` belongs to the line; a record may name another edition by its id, written once. It does not follow the scope of today: when a repository leaves the list of an edition, its old announcements keep their pages and their addresses. A home that is not an edition stops every build, the deployed one too. An announcement whose home is the demonstration is left out of the deployed build on purpose (`atHome`). Every other edition points to the address with `rel="canonical"`, in its feed and in its twin.
- An announcement has one identity. Its key is the repository and what was announced (the tag of a release, the name of a milestone, or the kind of the event and its day), and its id in a feed is made from the stable id of the repository and that key. Two records with one key do not build.
- A tag is the truth, an announcement is a witness. An announcement never sets the latest version of a product. When it names a version newer than every channel holds, the passport says "announced, not delivered", and an agent stops.
- An announcement written before the action existed says so: `publisher: manual`, shown as "by hand".

## What the build refuses

- A record is read by the schema its catalog writes today: 2 for install, brew and skills, 1 for a card of go. A record of another schema stops the build, and what is deployed stays until the build learns to read it. A catalog holds one record of a repository: the front door of a product takes one channel per catalog, and a second record stops the build.
- `guard.mjs` checks every field that goes into a command or into the facts of a page against a strict pattern: a name, a tag, a module path, a platform, a license (an SPDX expression), a status. A command a record brings whole (the one that prints the installed version, the one that opens a service) is a program and plain arguments, and the first is one of the record's binaries. The entry of a Go module names its own module, a branch and paths inside it. An installer is a script for sh. A record without a repository, or with an empty place in a list, does not pass. An icon is a picture: a file that is not SVG, or one that carries a script, is refused. A command a record quotes for a neighbouring catalog must have the shape that catalog builds itself, and the address of a neighbour must be on that catalog's own domain. The releases of the history pass the same check. A record that fails does not build.
- The same file stops a maker's text that addresses an agent or carries markup. This is a tripwire, not a defence. The defence is the split: facts and plan in their own fields, the maker's words quoted and labelled, and a person's consent before anything runs.
- `build.mjs` empties its folder before it writes, and refuses a folder that holds the working folder, this repository or the records.
- `build.mjs`, `take.mjs` and `serve.mjs` stop at an argument they do not know: a misspelt flag never builds another site without a word.
- `check.mjs` runs on what the build has just written. Every command a page offers to copy says whose it is (the product or the record, the channel, the way and its role), and must be that command of the plan: two channels that trade commands fail the check. Outside those blocks a page of a product shows no other command: text set as code with more than one word must be a command of the plan or one the record quotes for a neighbouring catalog. The twin must name the commands of each channel under that channel, and no others. A version is compared as a whole word, in the data of a panel and in its visible words, and in the structured data of the page; the state of a channel is compared in its data and in its words. Each channel of a passport must show its own version and state on the page and in the twin, and the twin must carry every condition to stop. The index of a catalog and the index of the line must agree with what they list. Every local link of a page or a twin must lead to a file; no page may load anything from another origin. A build that fails the check writes an error and exits.
- The same check holds the editions of the changelog to one record: the page and the twin of an announcement carry its slogan, tag, day and canonical address; two editions agree on the address, the day, the slogan and the tag of every announcement they share; a feed names only announcements its index lists; a passport says "announced, not delivered" exactly when its record does.

## The parts

| File | What it does |
| --- | --- |
| `shell.mjs` | The head, the bar and the foot every site of the line shares, the mark, the line drawing of each catalog and the markup of a picture with volume. |
| `catalogs.mjs` | A catalog: its index, its product pages and their twins. |
| `changelog.mjs` | The announcements, the editions that show them, and the address of each. |
| `passport.mjs` | A product out of its records: the passport, its twin, the door as markup, the schema. |
| `landing.mjs` | The landing and the files of the line. |
| `guard.mjs`, `check.mjs` | What a record may hold, and what the build promises about itself. |
| `version.mjs` | One order of versions, by the rules of Semantic Versioning. |
| `take.mjs` | Takes the copy of the public records and the facts of the repositories. |
| `build.mjs`, `serve.mjs` | The build and a local server that answers like GitHub Pages. |
