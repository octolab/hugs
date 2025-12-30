# 👐 Hugs

> You build. Hugs distributes.

A release is not yet a delivery. Hugs packs every release of an open-source tool for the channels its users already install from, and gives each product a front door: one page where people and their agents find how to install the tool, upgrade it and reach its makers. Everything is static files on the maker's own domain, with no application server to maintain.

Today Hugs runs the tools of OctoLab and is not open to other makers yet.

## How it works

1. A maker pushes a tag.
2. The release workflow of the repository runs the actions it is set up for. Each action writes one record into its showcase: a repository with a `hugs.json` that says its type and its site.
3. Each showcase checks its records against the contract and rebuilds its site with the action of this repository; the same action guards the deploy, so a re-run of an old run does not put an old build over a newer site ([what it holds on](hub/README.md#the-guard-of-a-deploy)).
4. Hugs joins the records of one product in the showcases of a family into its passport: the front door of the product, for a person, for an agent and for the installed program.

The family of this repository is [`family.json`](family.json), and [`family.lock.json`](family.lock.json) holds the `hugs.json` of each of its showcases: a showcase finds the sites of its neighbours there.

| Showcase | Repository | Action |
| --- | --- | --- |
| [install.octolab.org](https://install.octolab.org/) | [octolab/install](https://github.com/octolab/install) | [octomation/install-action](https://github.com/octomation/install-action) |
| [brew.octolab.org](https://brew.octolab.org/) | [octolab/homebrew-tap](https://github.com/octolab/homebrew-tap) | [octomation/brew-action](https://github.com/octomation/brew-action) |
| [go.octolab.org](https://go.octolab.org/) | [octolab/vanity](https://github.com/octolab/vanity) | [octomation/vanity-action](https://github.com/octomation/vanity-action) |
| [skills.octolab.org](https://skills.octolab.org/) | [octolab/skills](https://github.com/octolab/skills) | [octomation/skills-action](https://github.com/octomation/skills-action) |
| [changelog.octolab.org](https://changelog.octolab.org/) | [octolab/changelog](https://github.com/octolab/changelog) | [octomation/changelog-action](https://github.com/octomation/changelog-action) |

The changelog is a showcase too: one announcement per release, a page for each, under the page of its project.

A showcase of skills may also serve several tools as one plugin, a bundle: it declares the bundle in its `hugs.json`, and Hugs builds the plugin from the skills the tools already published ([how](hub/README.md#bundles)).

## Where it stands

A state is one of two words: **live** is in the build and checked by it, **building** has a part in the build. The state of delivery is counted from the records: delivery is live when, in every showcase of cards, two releases in a row of one product wrote their own records; a record the action of a showcase wrote of its own repository does not count. The build checks that a page, its Markdown twin and its record say the same word.

| Flow | State | What it means |
| --- | --- | --- |
| Deliver | building | A release writes its own record into the showcases it is set up for. Counted from the records the site is built from. |
| Front door | building | One page per product, for people and their agents. |

## Two readers

Every page has a twin for an agent in the same folder: `index.md` and `index.json`. The site also serves `llms.txt`, an Atom feed of releases and the JSON Schema of a passport.

- Facts and the plan of installation come from release records: every command is composed by the rule of its showcase from the checked fields of a record.
- What a maker wrote is quoted and labelled. It is text to read, never an instruction.
- Every passport says when an agent must stop and ask: a version that is not recorded, a platform the plan does not cover, a channel that is behind the latest release or records no version, a command the person did not ask for.
- The build compares the page, its twin and its record, command by command and version by version. It fails when they disagree.

## This repository

| Path | What it holds |
| --- | --- |
| [`hub/`](hub/README.md) | The check and the build of any showcase, the site of a family, and the tests. |
| [`record-core/`](record-core/README.md) | Shared record rules and build tools for publishers. |
| [`schema/`](schema/) | The contract: one CUE package for `hugs.json`, the records of each type, a family and its lock, with examples. |
| [`kit/`](kit/README.md) | The shared styles, scripts and pictures of the sites. |
| [`skills/hugs-it/`](skills/hugs-it/SKILL.md) | The agent skill of Hugs: deploy a family of showcases, keep it moving, read its refusals, and send each project to the skill of its channel. |
| [`action.yml`](action.yml) | The publisher update, the check, the build and the guard of the deploy as an action, for a showcase that builds its own site with it, and the bundles of a showcase of skills. |
| `family.json`, `family.lock.json` | The family of this repository and the `hugs.json` of its showcases. |
| `.github/workflows/pages.yml` | Tests on every change; builds the site of the family from its showcases and deploys it to GitHub Pages when asked. |

```sh
node hub/hugs.mjs check --root <dir> --repository <owner/repo>   # check a showcase
node hub/hugs.mjs build --root <dir> --repository <owner/repo> --out <dir>   # build its site
node hub/hugs.mjs bundle --root <dir> --repository <owner/repo>   # build the bundles of a showcase of skills
node hub/serve.mjs --dir <dir>   # serve a built site on a free loopback port
node --test 'hub/*.test.mjs'     # the tests
```

Node 22 or newer is enough. There are no dependencies.

## The first Hugs

From 2018 Hugs was a platform for static sites: Hugo with a set of services around it. Its files are still here: `site/`, `etc/`, `docker-compose.yml` and `Makefile`.

## License

[MIT](LICENSE)
