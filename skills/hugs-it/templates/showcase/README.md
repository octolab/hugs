# {{HOST}}

A showcase of type `{{TYPE}}` of the Hugs family, served at <{{SITE}}/>. It holds records only: the releases of the projects write them through the action of the channel, and [Hugs](https://github.com/octolab/hugs) checks them, builds the site and guards its deploy.

## What writes what

| Path | Written by |
| --- | --- |
| `hugs.json` | by hand: the contract it accepts, its type and its site |
| `ownership.yml` | the action of the channel, at the first publication of a name; a maintainer reserves, moves or frees a name by hand |
{{LAYOUT}}
| `.github/workflows/` | by hand: `ci.yml` checks every change, `cd.docs.yml` checks, builds the site and deploys it behind the guard of Hugs |

A record holds facts, the links its project gives among them, never an address or a command of this showcase: Hugs composes those. Never edit a record by hand: the next publication of its project replaces it.

## Names and publishers

`ownership.yml` holds the names of this showcase, one line per name, `<name>: {"<repository id>": "owner/repo"}`, sorted bytewise, with a final newline; empty, it holds none. The first publication of a name claims it; a name held by another repository is refused. Only removing its line frees a name.

Who may publish is the organization variable `{{GATE}}`, shared with this repository alone: the register of publishers, `{"<repository id>": "owner/repo"}`. Being a key admits a repository, whatever names it publishes; the variable holds no names.

## Settings

- Settings → Pages: Source **GitHub Actions**, the custom domain `{{HOST}}`, Enforce HTTPS; the environment `github-pages` deploys from `main` only.
- Settings → Actions: require actions to be pinned to a full-length commit SHA.
- A branch ruleset for `main`: restrict deletions, block force pushes; no required reviews, since a publication commits to it with the token of the GitHub App.
{{TAGS}}
- The GitHub App of the publishers, installed on this repository with Contents: write and Variables: read.

## Check and build

Both workflows run the check of the records by the action of the channel, pinned by the commit of its release: it holds the rules the contract cannot see, `ownership.yml` among them. Then Hugs checks the contract; `cd.docs.yml` builds and deploys only after both, from the commit the check read. Both call `./.github/actions/reader`. Dependabot checks that action and the workflows. Keep all uses of Hugs at one commit.

{{BOOTSTRAP}}

Node 22 or newer and a checkout of octolab/hugs at the commit the workflows pin:

```sh
node "$HUGS/hub/hugs.mjs" check --root . --repository <owner/repo>
node "$HUGS/hub/hugs.mjs" build --root . --repository <owner/repo> --out _site
node "$HUGS/hub/serve.mjs" --dir _site
```
