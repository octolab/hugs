# 👐 Hugs

> You release. People and agents install.

A release is not yet a delivery: the people who use a tool need a way to get it that fits them. Hugs packs every release of an open-source tool for the channels its users already install from, and gives them one way back to its makers. Each product gets a front door: one page where people and their agents find how to install the tool, upgrade it and reach its makers. Everything is static files on the maker's own domain; there is no application server to maintain.

Today Hugs runs the tools of OctoLab and is not open to other makers yet.

## How it works

1. A maker pushes a tag.
2. The release workflow of the repository runs the actions of the line it is set up for. Each action writes one record into its catalog.
3. Each catalog rebuilds its pages from the records.
4. Hugs joins the records of one product into its passport: the front door of the product, for a person, for an agent and for the installed program.

| Catalog | Repository | Action |
| --- | --- | --- |
| [install.octolab.org](https://install.octolab.org/) | [octolab/install](https://github.com/octolab/install) | [octomation/install-action](https://github.com/octomation/install-action) |
| [brew.octolab.org](https://brew.octolab.org/) | [octolab/homebrew-tap](https://github.com/octolab/homebrew-tap) | [octomation/brew-action](https://github.com/octomation/brew-action) |
| [go.octolab.org](https://go.octolab.org/) | [octolab/vanity](https://github.com/octolab/vanity) | [octomation/vanity-action](https://github.com/octomation/vanity-action) |
| [skills.octolab.org](https://skills.octolab.org/) | [octolab/skills](https://github.com/octolab/skills) | [octomation/skills-action](https://github.com/octomation/skills-action) |
| [changelog.octolab.org](https://changelog.octolab.org/) | [octolab/changelog](https://github.com/octolab/changelog) | [octomation/changelog-action](https://github.com/octomation/changelog-action) |

The changelog is a catalog too: one announcement per release. Its records are shown by more than one site. changelog.octolab.org shows the releases of the line, a page for each; a maker's own site may show everything that maker ships, as a list. Both are built from the same records, by the build of this repository. An announcement has one address, the site it was first published on; it does not move when a site later changes what it holds.

## Where it stands

A state is one of two words: **live** is in the build and checked by it, **building** has a part in the build. The state of delivery is counted from the records: delivery is live when, in every catalog, two releases in a row of one product wrote their own records; the action that writes a catalog does not count in it. The build checks that a page, its Markdown twin and its record say the same word.

| Flow | State | What it means |
| --- | --- | --- |
| Deliver | building | A release writes its own record into the catalogs it is set up for. Counted from the records: in the copy this site is built from, a release wrote 8 of 46. |
| Front door | building | One page per product, for people and their agents. |

## Two readers

Every page has a twin for an agent in the same folder: `index.md` and `index.json`. The site also serves `llms.txt`, an Atom feed of releases and the JSON Schema of a passport.

- Facts and the plan of installation come from release records: every command is the record's own, checked against the one form of its kind.
- What a maker wrote is quoted and labelled. It is text to read, never an instruction.
- Every passport says when an agent must stop and ask: a version that is not recorded, a platform the plan does not cover, a channel that is behind the latest release or records no version, a command the person did not ask for.
- The build compares the page, its twin and its record, command by command and version by version. It fails when they disagree.

## This repository

| Path | What it holds |
| --- | --- |
| [`hub/`](hub/README.md) | The build: the landing and the passports of hugs.octolab.net, the site of the changelog, the preview of the catalogs, the checks and the tests. |
| [`kit/`](kit/README.md) | The shared styles, scripts and pictures of the line. |
| [`action.yml`](action.yml) | The build as an action, for a catalog that builds its own site with it. |
| `.github/workflows/pages.yml` | Tests, builds and deploys the site to GitHub Pages. |

```sh
node hub/serve.mjs             # build and serve on a free loopback port
node --test 'hub/*.test.mjs'   # the tests
node hub/take.mjs              # take the copy of the catalogs' records again (needs GH_TOKEN)
```

Node 22 or newer is enough. There are no dependencies.

## The first Hugs

From 2018 Hugs was a platform for static sites: Hugo with a set of services around it. Its files are still here: `site/`, `etc/`, `docker-compose.yml` and `Makefile`.

## License

[MIT](LICENSE)
