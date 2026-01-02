# The build of Hugs

`hub/` checks a showcase against its contract, builds its site and guards its deploy, for any showcase of the five types: install, brew, vanity, skills and changelog; it also builds the bundles of a showcase of skills. It also builds the site of a family: the landing and the front door of every product, at hugs.octolab.net for the family of this repository. Everything is static and comes from the records of the showcases. There are no dependencies: Node 22 or newer is enough, and the build downloads the `cue` it checks records with, at a pinned version and by its SHA-256 (`../record-core/cue.mjs`; `CUE_BIN` names one already there).

```sh
node hub/hugs.mjs check --root <dir> --repository <owner/repo>
node hub/hugs.mjs build --root <dir> --repository <owner/repo> --out <dir> [--family <lock>] [--manifest <file>]
node hub/hugs.mjs bundle --root <dir> --repository <owner/repo> [--mode write|check|plan] [--plan <file>]
node hub/hugs.mjs lock [--family <family.json>] [--from <owner/repo>=<dir> ...]
node hub/hugs.mjs site --out <dir> --from <owner/repo>=<dir> ... [--family <lock>] [--manifest <file>] [--notes <owner/repo>=<dir>]
GH_TOKEN=<token> node hub/hugs.mjs guard --repository <owner/repo> --sha <commit> --started <UTC time> --attempt <n>  # may this build go live?
node hub/serve.mjs --dir <dir>   # serve a built site on a free loopback port
node --test 'hub/*.test.mjs'     # the tests
GH_TOKEN=<token> node hub/take.mjs [--family <family.json>] --from <owner/repo>=<dir> ...  # read the facts of the repositories again, into family.facts.json
```

A showcase builds its own site with the action at the root of this repository, taken by the commit of a release tag:

```yaml
- uses: octolab/hugs@<sha> # vX.Y.Z
  with:
    command: build   # or check
    root: .
    out: _site
    # repository: owner/repo, the repository of the workflow by default
    # manifest: a file for the SHA-256 of every file of the site
```

The same action guards the deploy (below), in the job that deploys:

```yaml
- uses: octolab/hugs@<sha> # vX.Y.Z
  with:
    command: guard
    sha: <the commit the site was built from>   # github.sha by default
    started: <the start of the run, UTC>        # noted before the run read its commit
    attempt: <github.run_attempt of the build job>
    # token: the workflow token by default; the job needs deployments: read and contents: read
    # the last step before actions/deploy-pages
```

A showcase of skills builds its bundles with the same action (below):

```yaml
- uses: octolab/hugs@<sha> # vX.Y.Z
  with:
    command: bundle
    mode: write      # or check, or plan
    root: .
    # plan: the file of the plan, a new one outside the showcase; $RUNNER_TEMP/bundles-plan.json by default
    # outputs: changed and removed, the bundles write wrote and removed; marketplace, true when it wrote the marketplace; plan, the file of the plan
```

Dependabot of the showcase moves the commit with a pull request; a build that fails leaves what is deployed, and a change of this repository never reaches a showcase by itself. A release tag is set on a change of `hub/`, `kit/`, `schema/` or of the lock of the family, and `hub/release.mjs` holds its version.

## Updating a publisher

Keep one external Hugs action in the publisher's `.github/actions/hugs/action.yml`. Its default command checks a complete example. The publisher pins the build package separately in `devDependencies` by the commit that last changed a build input. The [package guide](../record-core/README.md) describes the entries, resources and local checks.

A successful Dependabot pull request CI starts `hugs.yml` through `workflow_run`. The workflow accepts a PR without auto-merge when it contains one signed Dependabot commit on current main and only replaces the Hugs pin with a newer immutable release. The workflow checks out the event's base and uses the pins recorded there. The workflow supplies the showcase repository, toolchain and any additional replay directories.

- `inspect` verifies the PR, signature and tag and compares package inputs with the actual npm pin. If they match, the PR is ready for maintainer review with its original bot commit.
- Otherwise `build` installs with lifecycle scripts disabled in a read-only job. It rebuilds, checks the output and tests the publisher without refreshing expected records. The replay reads the showcase at one revision and checks both signed release pins. It runs the released action's `vet` on the example and any additional records, then the showcase's Hugs check on the complete example. The publisher never runs a workflow from the showcase.
- `sign` checks the PR again and reads one artifact by ID, attempt and digest. The trusted base manifest limits what can change. The job installs nothing and executes no candidate code. It writes a signed child of the bot commit on a temporary branch.
- A read-only call to the publisher's own CI rebuilds that exact commit, including the proposed Hugs check. Only then can `attach` add the signed child to the Dependabot branch. It rechecks the PR, the base and the signed child, then fast-forwards the PR branch only if it still points at the original bot commit. The maintainer reviews the whole PR and integrates it. `clean` removes only the temporary ref recorded by this run and compares its expected commit.

GitHub can require the maintainer to approve PR workflows after the branch update by `GITHUB_TOKEN`. Review the attached commit and approve those runs if GitHub requests it. If the branch moved, rebase the PR. Dependabot can require a manual rebase once the signed child is attached. If a reader refused a new field, deploy compatible readers first. For an invalid package or bundle, fix the source and release a corrected version. Never move a release tag. No scheduled job is needed.

Publishers using the Hugs v0.2.9 package can adopt `attach` in an inventory update. Keep the reader, the package and the other sync phases on the released pins. The `attach` job calls the reviewed updater by full commit SHA from the trusted workflow. The v0.2.9 wiring test still expects the old `advance` job, so keep that job unconditionally skipped. Dependabot continues to update the reader in the local wrapper.

When a Hugs release ships the new wiring check, migrate the workflow, wrapper pin, npm dependency and lockfile, and any rebuilt `dist/` files in one reviewed commit. Remove the skipped `advance` job and run `attach` through the released wrapper. The new wiring check requires the matching workflow, so the old updater cannot perform the migration.

## A showcase and its family

A showcase is a repository with a `hugs.json` at its root: the contract it follows (`schema: 1`), its type and its site, and for skills the name of its marketplace. Its repository is not written there: the build is given it (`--repository`, the repository of the workflow in the action). The contract is the package `schema/`.

A family is a list of showcases, `family.json`: its name, the site of its front doors and the repositories of its showcases. `family.lock.json` next to it is the `hugs.json` of each, without its `bundles`, in the order of `family.json`, as `lock` took them from the folders `--from` names or from GitHub. A showcase knows only its own site; it finds the sites of its neighbours in the lock. `build` takes the lock of this repository unless `--family` names another. A showcase that is not in the lock builds without the bar of the family and without its neighbours, and a link of a record to a showcase that is not in the lock is not drawn. A link that names its showcase with another type than the lock gives it is not drawn either.

## Bundles

A showcase of skills may declare bundles in its `hugs.json`: plugins it builds from the skills its tools published, which serve several tools as one plugin. The tools know nothing of them.

```json
"bundles": { "crew": { "description": "…", "skills": { "review": "pilot:pilot-review", "rocket": "rocket:rocket" } } }
```

A bundle and each skill in it are named as a skill (1 to 64 of `a-z0-9` and single hyphens), not by digits alone, and no skill of a bundle is named as the bundle: that name is its index. `bundle` reads `hugs.json`, `plugins/` and `.claude-plugin/marketplace.json`, and one function computes what every bundle should hold:

| File | What it holds |
| --- | --- |
| `.antigravity-plugin/plugin.json`, `.claude-plugin/plugin.json` | The same versionless manifest with the name, description and marketplace owner as author. |
| `skills/<name>/` | A byte copy of `plugins/<plugin>/skills/<skill>/`. When the name is not the skill's, the value of `name` in the frontmatter of `SKILL.md` is replaced by its bytes, in any form `publish` of skills-action accepts (plain, quoted, a block scalar), and every other byte stays. |
| `skills/<bundle>/SKILL.md` | The index: the bundle's own skill, which only tells what it holds, a row per skill with the first sentence of its source. |
| `README.md` | How to install it with Antigravity, Codex, Claude Code and the skills CLI, what it holds, the rule of names, and why it has an index and no version. |
| `bundle.json` | `{"schema": 1, "bundle", "builder": "octolab/hugs@vX.Y.Z", "skills": {"<name>": {"from": "<plugin>:<skill>", "source", "copy"}}}`: the digests (octolab-skill-sha256-v1) of the source, the one its `provenance.json` records, and of the copy. |

All modes check the body of every copied `SKILL.md`, including retained copies and the generated index. Antigravity 1.6.5 loads at most 24,000 UTF-8 bytes after frontmatter and trimming outer Unicode whitespace. Internal line endings count as stored. A larger body stops the build before it writes anything. Shorten the source in a new release or reduce the index by shortening the first sentence of member descriptions.

The showcase must pin a skills-action reader that understands both manifests before upgrading the builder. Its `vet` checks the published plugin inventory. During migration a source plugin may still have only its Claude manifest. The builder always generates both manifests in a fresh bundle. Rebuild the bundles when moving the Hugs pin so `--mode check` compares the new output.

A generated name or description is in double quotes. A bundle holds no date, no version of a source and no commit: it changes with the bytes of a source, the declaration or the texts of Hugs, and a difference only in `builder` is no difference. Its entry in the marketplace, `{name, description, source: "./plugins/<bundle>"}`, stands after every other entry; the other entries stay as they are.

- `--mode write` (the default) writes a bundle whole when its bytes differ, removes a bundle no longer declared (a folder with `bundle.json` and without `provenance.json`) with its entry, the very name and folder of the bundle, and names what it wrote and removed; with `GITHUB_OUTPUT` set it writes the outputs `changed`, `removed` and `marketplace` there. It writes into fresh folders of its own beside what it replaces, creates every file anew, and leaves nothing of them.
- `--mode check` writes nothing and fails on any difference.
- `--mode plan`, after `write`, gives the difference from the commit of the checkout as one JSON (`--plan <file>`, a new file outside the showcase, never one that is there already; or the standard output): `base`, the commit; `builder`; `bundles`, those it touches; `additions`, each a path and its contents in base64; `deletions`, each a path. It refuses a declared bundle whose folder the commit holds as anything but a bundle (a tool, a link, another folder): what a bundle owns is one rule for the working tree and the commit, a plain folder with `bundle.json` as a plain file and no `provenance.json`. Its paths are only inside `plugins/<bundle>/` of the declared bundles and of the bundles the commit holds, and `.claude-plugin/marketplace.json`. The additions are the files of the bundles as `write` left them and as the desired state verifies them, and the deletions come from the tree of the commit, whatever the ignore rules of the repository say; a folder whose name starts with a dot is no bundle there, as in the working tree. The marketplace of the plan is the one of the commit with the entries of the declared and removed bundles, and nothing else: a working file that differs from it otherwise is refused.

`bundle` refuses a folder of `plugins/` whose name differs from a bundle or a source of `hugs.json` only in case, as a file system that ignores case takes one for the other, and asks what stands at a folder again right before it replaces or removes it. It refuses, before it computes anything, a symbolic link at `plugins/`, `.claude-plugin/`, the marketplace or the folder of a bundle. It refuses a bundle, declared or to remove, whose name or folder an entry of the marketplace takes otherwise, a bundle named as a tool (`plugins/<name>/provenance.json`), a folder in its place that is no bundle, a source that is a bundle, a link or anything but a plain file in a source, and a source whose digest is not the one its `provenance.json` records. A tool that is gone, revoked or without its `provenance.json`, is refused, and so is a skill its record lists and the showcase lacks: a skill leaves the bundle before its tool is revoked. A skill its tool no longer publishes, by a record that no longer lists it, keeps the copy built before while its digest is the `copy` of `bundle.json`, with a warning, and the other skills are built again; with no such copy it is refused.

## The check

`check` reads the showcase in six steps and stops at the first error, naming the file and the reason:

1. `hugs.json` passes `#Showcase`.
2. Nothing of the earlier contract is there: no `cards/`, `changelog/`, `hub.json` or `catalog.json`, and no record with `link` or `publisher`.
3. Every card, version and file of the inventory passes the definition of its type, with `cue vet` of `schema/`; a record of a later contract is named as such. The files stand where the layout puts them: a card at `catalog/<name>/index.json` of its own project, a version at `history/<name>/<tag>.json`, an announcement at `history/<project>/<day>-<key>.json`, an entry of a module at `modules/<module>.json`.
4. Every file a record names is there: the icon, the script, the picture, the installer of a version; a picture is a PNG.
5. A card at a tag agrees with the file of that version, commit by commit; a repository has one card, except in install, where it may have one per build and its main card (named as the repository, else the newest tag, a tie by the first name) stands for it on the site of a family.
6. No card takes a path the site of its type writes for itself, and a module of vanity is under the host of its site.

Past the six steps, `check` makes the site in memory and writes nothing: a showcase it passes is one `build` can build. `build` runs the check first, and writes the site only when the whole of it is made and agrees with itself, so a build that fails leaves its folder as it was. Every step also holds the files to each other: a version keeps an installer of its own card.

A document of an earlier contract (a record, `hugs.json`, the lock or `family.json`) is read as this contract when `contract.mjs` has the steps between the two numbers, with a warning that names it and says to publish it again; with no way between them it is refused, and a document of a later contract is refused because this Hugs is older than it. A link of a record to a showcase outside the lock, or to a showcase of another type than the lock holds it as, is not drawn and is named in a warning.

A folder `history/<name>/` without the card `catalog/<name>/` is read by nobody: `check`, `build` and `site` name it in a warning on stderr and go on.

## What a build writes

Every site has its index with its twins (`index.html`, `index.md`, `index.json`), the releases as an Atom feed, `llms.txt`, the kit, `CNAME`, `.nojekyll` and `404.html`, the page GitHub Pages answers an unknown address with; it names every file from the root of the site. A showcase of cards has a page per card with its twins, at the place its type gives it; the commands on it are composed by the rule of the type (`types/`), from the checked fields of the record and from `hugs.json`, and the neighbours of a card are drawn from the lock.

| Type | Pages and files |
| --- | --- |
| install | A card at `catalog/<name>/`; its script at `<name>`, where its commands fetch it; the script a version keeps for an earlier layout at its own path under `history/`; and `dist/` of the showcase at the same paths. A card takes the address of a release script of `dist/` (one a tool generated: it carries the Go mark `Code generated … DO NOT EDIT.` or a line `# generator: <who>`), which is then not served; a card never takes another file of `dist/` or one of its folders, and `dist/` never takes a path of the site itself. The index names the scripts of `dist/` served without a card under "Older addresses still answer", in its twins too (`older` in `index.json`). |
| brew | A card at `catalog/<name>/`. |
| vanity | A page at every import path of every entry of `modules/`, and at every folder between a package and the root of its module: `go-import` and `go-source` come first in its head, once each, and nothing redirects. A card is a page at the path of its module; the public card at the root of the host has its own page at `_hub/root/`. The import stays at the root. A private module has its import pages and no card, and no link to pkg.go.dev; the index names the private modules by their import paths only, in its twins too (`private` in `index.json`). Every card of a public module links its documentation on pkg.go.dev. A revoked module has no card. `modules.yml` lists the entries. The feed, schemas and kit stand under `_hub/`. Both `llms.txt` and `_hub/llms.txt` lead to the same public documents. |
| skills | A card at `catalog/<name>/`. |
| changelog | A page per project at `catalog/<project>/`, a page per announcement at `catalog/<project>/<day>-<key>/` with its picture. |

An entry of a feed is named without an address, so it keeps its id when a site or a page moves: `urn:hugs:<type>:<repository_id>:<tag>` for a release of a card, `urn:hugs:changelog:<repository_id>:<day>-<key>` for an announcement, `urn:hugs:family:<repository_id>:<version>` on the site of a family. The id of a feed itself is the address of its site.

`--manifest` writes the SHA-256 of every file the build wrote, by its address on the site.

`site` builds the site of a family from the folders of all its showcases: the landing, `schema/product.v1.json` and a front door per product at `<name>/`, where the name is the name of the repository of the product. It builds no showcase: the landing and the doors link to the showcases at their sites.

The site of a family also carries the release notes of Hugs: the stream of releases at `changelog/`, the newest first by Semantic Versioning, and a page per release at `changelog/<tag>/` with the note, its release on GitHub and the notes before and after it, each page with its twins. The notes are `docs/content/changelog/<tag>.md` of this repository, and `docs/public/thumb.png` is their picture for the cards of social networks; the repository of their releases is `GITHUB_REPOSITORY`, else the remote origin of this repository. `--notes <owner/repo>=<dir>` names other notes and their repository. A note is optional front matter with a one-line `title` and `description`, the heading `# <tag> — <Slogan>.`, then Markdown, of which the build reads headings, paragraphs, lists of `-`, fenced code, `` `code` ``, `**bold**` and links to an absolute address; other Markdown stops the build, and nothing of a note reaches a page unescaped. The foot of every page of the family, its `index.md`, `index.json` and `llms.txt` lead to the stream.

### Reading an action

Every root publishes `robots.txt`, `sitemap.xml` and `llms.txt`. Follow the JSON twin and its local `$schema`. Follow `items[].record` or `products[].passport` before choosing an action. At a template, `install` and `plan.ways` are empty. Check `plan.primary` first. A separate request for a demo or dependency opens `plan.secondary`. A reader that unconditionally selects the first command must change before it consumes these documents.

Read `stop_if`. For a precise version, use only an entry of the chosen action's `exact` list with a matching part, method and platform. Check the tool range of that same release for a skill. An empty list (including Homebrew) cannot satisfy the request. A release announcement proves no installation method. Any project can declare a human guide, an agent guide or both in its [card](../schema/README.md#project-guides). A record and a passport expose the resolved URLs as `guides.human` and `guides.agent` when supplied. These links do not change installation commands. For a template, `primary.guide` opens the human guide or falls back to the repository. An agent guide also appears as `primary.agents` when supplied.

### Skill installation

The first method is Antigravity. It installs `https://github.com/<owner>/<showcase>/tree/main/plugins/<tool>` directly with `agy plugin install`. Repeat that command to update. An exact install uses the recorded `<tool>--<tag>` in place of `main`. The tool name identifies the plugin even if its first skill shares a name with one from another plugin. Codex, Claude Code and the skills CLI read the same skill tree.

For each [declared binary agent](../schema/README.md#embedded-skills) the current plan adds one offline alternative. The binary never pins a version. An older card without that list offers the plugin methods alone.

### Catalog tabs

The record and passport schemas allow exactly one action shape. An ordinary plan has nonempty `ways` and its own `exact`. A template has empty `ways`, a primary goal and a separate action with its own methods and versions. A stop goal offers no demo in the catalog.

The build pairs each tab with its answer in `instrument.mjs` before writing HTML. The person reading a Go template sees how to start a project. The Go client sees the import address, and the agent sees the Markdown twin. For other templates, the first tab starts a project. A separate demo tab names each method explicitly. Browser code selects a product and adds local platform hints.

The tests compare the generated panels with the public record. To check the projection types with a local TypeScript compiler, run `tsc --allowJs --noEmit --strict --target es2022 --module nodenext hub/instrument.mjs`.

### Series of projects

The family index lists each series by family and slug. In HTML the link is `#series-<family>--<slug>`. In JSON each member has a repository id, a path to its passport relative to the index and quoted information from its maker. A passport lists other members under `related`, with paths relative to that passport. Each project keeps its own plans and versions. A catalog filters only the cards it holds.

The latest delivered tag determines which card supplies kind, site, guides, family and series. Ties prefer a description, then the earlier showcase in the family lock, then the card path. A disagreement between cards at the same version produces a warning naming both. Check both records and republish before deploying the family. A missing field on the leading card removes it. A changelog entry cannot override the card.

A full build reads guide paths from the current cards. To preserve existing links when upgrading, verify that the generator and the validator in each affected showcase accept the fields. Add the relative paths to each current card of the same release and compare the links across channels. Leave version history and announcements unchanged. Before publishing the project again, make sure its release commit declares the paths and the publisher reads them.

### Featured products on the landing page

`family.json` (`#Family`) accepts an optional `featured` list of unique product passport names (`#ProductName`) chosen by the family owner. When declared, the first entry leads the landing page stage (`#how`) and all entries populate the front door tabs (`#door`) in that exact order, so a new release of an arbitrary tool never shifts what the landing page leads with. An unknown product name in `featured` fails the build (`CheckError`). When `featured` is omitted, the build falls back to the first five multi-channel products.

The top fresh-releases ticker (`lp-run`) and the bottom tools ticker (`#tools`) stay automatic from showcase data. Every product outside `featured` still gets its full passport pages (`<name>/index.{html,md,json}`, `latest.json`, `icon.svg`) and stays listed in the command palette (`⌘K`), `index.json` (alongside `featured`), `index.md`, `llms.txt`, `feed.xml`, `sitemap.xml` and series panels, so links from showcases never 404.

### Delivering notes independently

For a full refresh, review the main commit and all five source revisions, including the difference from the live site. Dispatch Pages on main with `revisions`, a JSON object mapping `main` and each owner/repo in `family.json` to their full commit IDs. Before the `deploy` job runs, `hub/pages.mjs` (`full`) compares the built manifest against the latest verified live Pages snapshot, writes the full uncapped list of added, changed and removed pages to stdout, and writes a summary (capped at 200 entries per section) to `$GITHUB_STEP_SUMMARY`. Set `preview: true` to inspect that diff without deploying. If no prior live deployment exists, all files are reported as added; if the live snapshot receipt has expired (after 90 days), `full` fails closed unless recovery is explicitly requested with `bootstrap: true` (which surfaces a warning in the log and step summary that removals could not be checked against the live site). Any API failure, missing `GITHUB_REPOSITORY`, or digest mismatch always fails closed. To inspect the diff locally, run `GITHUB_REPOSITORY=<owner/repo> node hub/pages.mjs diff <dir>` with `gh` authenticated to read deployments and workflow artifacts. The release inventory comes from GitHub Releases and the builder reads the dates offline from `HUGS_RELEASES`. A preview without the file includes drafts. Passports link to the card path produced by each showcase. When upgrading a Go showcase from a version that served the root module’s card on the index, deploy the showcase first and verify its `_hub/root/` page before refreshing the family site. The Go import path stays at the site root.

Release note delivery (`preflight` and `note`) layers the new note onto the latest verified live Pages snapshot (`state.commit === deployment.sha`), preserving its five showcase revisions and every passport file byte-for-byte, without requiring a manual full Pages rebuild on the tag commit beforehand. To rehearse locally before tagging, run `node hub/pages.mjs rehearse` with `GITHUB_REPOSITORY`, `GITHUB_REF=refs/heads/main`, `GITHUB_SHA`, `EXPECTED` and `TAG`. The snapshot and receipt last up to 90 days. Refresh before the last day.

CD repeats the rehearsal before it creates a new immutable release. After release, CD asks Pages on main to deliver the note and waits for that exact run. Only the stream, note pointers and sitemap can change. The deployment guard still runs last. Every Hubs invocation checks the public note against the release before announcing it. A retry reuses the release and skips note delivery when the public check already passes.

## Where the facts come from

- The records of the showcases, read from their folders as the check reads them.
- `family.facts.json`, next to the lock of the family: what the public repositories say about themselves, read from the GitHub API by `take.mjs` (it needs a token in `GH_TOKEN`). A build reads it from where it reads the lock, and builds without it: whether issues and discussions are on, whether the repository is archived, whether it has a funding file, a security policy, and private vulnerability reports. A door is shown only when a fact stands behind it; a private repository says nothing, and no door opens on it.

A product is one repository. Its front door combines its delivery cards and its changelog announcements: one channel per showcase, with the record's repository and path in `source`. The channel ID is its type, qualified by the showcase repository when several channels share the type. A changelog channel links to its newest announced release, or its latest event when it has announced no release. Its `page` is the announcement and it has no `plan` or `behind`. Agents use delivery channels for installation.

Delivery channels alone determine `latest`, `drift`, `behind`, the delivered version history and `latest.json`. A delivery channel with no recorded version has `version: null` and `behind: null`. If a changelog names a newer version than any delivery channel holds, the passport says “announced, not delivered” and the client stops.

Every twin carries `schema: 1` and `document`, which says what it is: `catalog`, `record`, `product`, `latest`, `line`, `changelog`, `changelog-project`, `announcement`, `release-notes` or `release-note`. Every document tells an agent when to stop (`stop_if`), and each condition names a field that document has.

## What the build refuses

- Whatever the check refuses.
- A maker's text that addresses an agent or carries markup (`guard.mjs`). This is a tripwire, not a defence. The defence is the split: facts and plan in their own fields, the maker's words quoted and labelled, and a person's consent before anything runs.
- An icon that is not an SVG picture, or one that carries a script; a script of a card that is not for sh.
- Two files of a site at one path, two announcements of one event, two products of one name in a family.
- A release note named other than by its tag, without its heading `# <tag> — <Slogan>.`, with a heading of another tag or a title that is not its heading, with front matter it does not know or a front-matter value of more than one line, a block of code or a span of code left open, a second heading of level 1, Markdown outside its subset (numbered or nested lists, quotes, tables, rules, pictures, links with a title), or a link to anything but an absolute address.
- An `--out` inside an input of the showcase (`catalog/`, `history/`, `dist/` and the rest), or one whose emptying would remove the working folder, this repository or the showcase.
- An argument it does not know: a misspelt flag never builds another site without a word.
- A build that does not agree with itself. `check.mjs` runs on what the build has just written. Every command a page offers to copy says whose it is (the product or the record, the channel, the way and its role), and must be that command of the plan. Outside those blocks a page shows no other command: text set as code with more than one word must be a command of the plan or one the twin quotes for a neighbour. The twin names the commands of each channel under that channel, and no others. A version is compared as a whole word, in the data of a panel, in its visible words and in the structured data of the page. The index of a showcase and the index of the family agree with what they list. Every local link of a page or a twin leads to a file; no page loads anything from another origin. An announcement's page, twin, index and feed name the same day, words and address. The stream of the release notes lists them the newest first, and it and each note name the same tag, slogan, address and release on GitHub.

## The guard of a deploy

GitHub lets anyone with write access re-run the deploy job of an old run: it skips the checks and puts an old build over a newer site, and nothing is red. So every showcase runs `guard` in the job that deploys to GitHub Pages, as the last step before `actions/deploy-pages`: a re-run of that job runs the guard again. A guard in an earlier job would be skipped by such a re-run.

`actions/deploy-pages` records the commit of the event, `GITHUB_SHA`, so a run builds and guards that commit; it deploys the artifact of its run, and a re-run of the deploy job alone takes the one of an earlier attempt, which may hold older data at the same commit (a site built from other repositories, or a daily build). The build uploads the artifact of Pages as `github-pages-<attempt>` and the deploy names it (`artifact_name` of `actions/deploy-pages`), so a re-run never leaves two artifacts for deploy-pages to choose from; a build that uploads through an action without a name for its artifact (`withastro/action`) keeps the default one, and the attempt rule still refuses a re-run of its deploy job alone. The live site is the commit of the last deployment of the environment `github-pages` whose latest status is success; a check of the live site after the deploy runs in a job of its own, since the deployment takes the result of the job that deploys. Every newer deployment of another commit, in any state, may be live too: Pages may have served its build before its job was cancelled or failed. The guard walks the deployments down to the live one, reads the API (`GITHUB_API_URL`, `deploy.mjs`) and, in order:

1. refuses a commit other than `GITHUB_SHA`, when that is set;
2. refuses an artifact built in another attempt of the run than `GITHUB_RUN_ATTEMPT`, when that is set (`--attempt`, the attempt of the build job): re-run all jobs, and the build makes a fresh one; so after a deploy job failed, re-running the failed jobs is refused too, and re-running all jobs is the way;
3. refuses when a successful deployment was created after the run started (`--started`, noted before the run read its commit): it may hold a newer commit, or the same one with newer data. When it is this commit's own, it says so: a re-run of all jobs deploys it again;
4. refuses a commit that is not in the history of the head of the default branch, whatever the rule of the environment allows;
5. lets the first deploy go, with a notice, when nothing is or may be live;
6. holds the commit to the live one and to every one that may be live. Identical to or ahead of each, it goes. Behind one, diverged from it, or compared with a commit GitHub no longer knows (404), it goes only when it is the head of the default branch: the branch was rewound or rewritten since (a reworded commit pushed with force), with a warning that names both commits. Otherwise it refuses.

Every refusal from step 3 on, a roll back and an event commit lost to a rewrite included, names the way out: dispatch the delivery workflow on the default branch, and that run builds its head, which goes. A re-run of the refused run does not help, as it builds its own commit again. A failed deployment of a commit that is not in the history of the default branch refuses every run but that of the head until the next success: the head, or a dispatch on the default branch, clears it.

A re-run of a run's check of the live site (its smoke test) after a newer run deployed checks the newer site against the older manifest and can fail: only the checks of the newest run are worth re-running.

Every refusal and every takeover is an annotation of the run (`::error::`, `::warning::`, `::notice::`); a refusal exits with 1. Any other answer of the API fails the guard, after one retry of a 5xx or of a request or body that timed out: a 422 of a comparison is no proof of a rewrite.

The guard holds while the deploys of a showcase take turns in one concurrency group that cancels nothing and keeps the pending runs (`queue: max`): with one pending run per group, a re-run of an old run would cancel the newest run waiting. `queue: max` keeps at most 100 pending runs and orders them by when they began waiting, which GitHub does not guarantee; when a newer run overtakes an older one, the older one is refused as behind, red, and the site stays right. A dispatch at an old tag runs that tag's workflow, without the guard, so the environment `github-pages` of every showcase must allow deployments from the default branch only.

## The parts

| File | What it does |
| --- | --- |
| `hugs.mjs` | The command line. |
| `showcase.mjs` | The check of a showcase, step by step. |
| `family.mjs` | The family, its lock, and the neighbours and front door of a record. |
| `types/` | One rule per type: where a card stands, the paths its site keeps, and the commands of a card, a version and a neighbour. |
| `contract.mjs` | The number of the contract this Hugs reads, and the steps from earlier numbers. |
| `release.mjs` | The version of this Hugs, the builder a bundle names. |
| `bundle.mjs` | The bundles of a showcase of skills. |
| `build.mjs` | The build of a showcase and of the site of a family, and the manifest. |
| `catalogs.mjs` | A showcase of cards: its index, its pages and their twins. |
| `inventory.mjs` | What install and vanity serve besides their cards. |
| `changelog.mjs` | The site of a changelog. |
| `passport.mjs`, `landing.mjs` | A product out of its cards, and the site of a family. |
| `notes.mjs` | The release notes of Hugs on the site of a family: a small Markdown, read and escaped. |
| `shell.mjs` | The head, the bar and the foot every site shares, the look of each type, the mark and the line drawings. |
| `guard.mjs`, `check.mjs` | The tripwire on a maker's text, and what the build promises about itself. |
| `../record-core/cue.mjs` | The `cue` the check runs, at its pinned version. |
| `version.mjs` | One order of versions, by the rules of Semantic Versioning. |
| `take.mjs` | Reads the facts of the repositories. |
| `deploy.mjs` | The guard of a deploy to GitHub Pages. |
| `serve.mjs` | A local server that answers like GitHub Pages: an unknown address gets the `404.html` of the site, with status 404. |

## Rolling out ordered skills in v0.3.1

The plugin keeps its `tool`, admission, marketplace name, `catalog/<tool>/` address and `<tool>--<tag>` ref. The first entry of the ordered list supplies the primary digest. A version with no showcase tag keeps `ref: null`. CUE validates the tag and the plugin name syntax. The showcase checks the name against the history directory for every version, including older releases.

In `plugins/<tool>/provenance.json`, `source.path` names `skills/<primary>` and `digest.value` is that skill's digest under `octolab-skill-sha256-v1`. For multiple skills or one differently named skill, `skills` maps each name to its `path` and `digest`. The first key names the primary. Tool and skill names cannot consist entirely of digits. Bundles select `<tool>:<skill>` and verify the selected bytes. A bundle keeps its own generated index.

1. Before signing v0.3.1 on reviewed main, run the repository tests, check the skill and release note with the pinned actions in `cd.yml`, and rehearse note delivery as described above. Check the current skills checkout with both `check` and `bundle --mode check`. Let CD deliver the release and verify the note.
2. Pin the released Hugs commit in showcase checks, builds and bundle jobs. Verify the existing catalog and bundle before enabling new records. Update the publisher's reader and package pins, rebuild and release skills-action with the new input.
3. Move check, link and publish to that action together. Remove `extra-skills` and include the primary in `skills`. Use `tool: reminders` with `skills: reminders sync`, or `tool: maintainer` with `skills: cli review release contribute`. A single different name is valid. Omission means one same-name skill.
4. Publish renamed skills on a new release. Verify the plugin's card, scoped CLI commands and bundle sources. Leave earlier releases, binary contents and showcase tags intact.
