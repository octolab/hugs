---
name: hugs-it
description: >-
  Deploy and keep a family of Hugs showcases, and send a project to the skill
  of its channel. Hugs (octolab/hugs) checks a showcase against its contract,
  builds its site and guards its deploy; the showcases are of five types,
  install, brew, vanity, skills and changelog, and the octomation actions
  write their records. Covers hugs.json, ownership.yml, the workflows that pin
  octolab/hugs by the commit of a release tag, the guard before
  deploy-pages, GitHub Pages, the rulesets, the gates PUB_* that admit
  publishers, the GitHub App, family.json and its lock, the rollout of a new
  Hugs or action, the switch to strict, and the refusals of the actions and
  of the check of Hugs. Use when the user wants showcases of their own, asks
  what to move after a release of Hugs or of an action, reads a refusal of
  publish, of the check or of the guard, or asks where the showcases stand.
  Connecting a project to a channel is the job of that channel's skill.
license: MIT
compatibility: >-
  Requires Node.js 22 or later. The survey reads the GitHub API and
  raw.githubusercontent.com, with GITHUB_TOKEN or gh when there is one, or
  local checkouts offline. Changes on GitHub run under the owner's own gh.
metadata:
  author: octolab
  version: "0.4.0"
  tool: hugs-it
  tool-version-range: ">=0.4.0 <0.5.0"
  summary: Deploy and keep a family of Hugs showcases, read their refusals, and send each project to the skill of its channel.
  platforms: macos linux
---

# hugs-it

The words of the domain, the records and the contract are in
[references/domain.md](references/domain.md).

| Type | Showcase of OctoLab | Action | Plugin |
| --- | --- | --- | --- |
| install | octolab/install | octomation/install-action | `install-action` |
| brew | octolab/homebrew-tap | octomation/brew-action | `brew-action` |
| vanity | octolab/vanity | octomation/vanity-action | `vanity-action` |
| skills | octolab/skills | octomation/skills-action | `skills-action` |
| changelog | octolab/changelog | octomation/changelog-action | `changelog-action` |

## Route first

This skill never edits the files of a publisher: its `AGENTS.md`, its
`cd.hub.yml`, its release workflow or its CI.

| The user wants | Who does it |
| --- | --- |
| A project in a channel, its card before the tag, or out of a showcase | the skill of the channel |
| A publish refused | [references/diagnose.md](references/diagnose.md) says who fixes it; the publisher's part goes to the skill of the channel |
| Showcases of their own | this skill: [references/family.md](references/family.md) |
| A new Hugs or action rolled out | this skill: [references/upgrade.md](references/upgrade.md) |
| A publisher admitted, a name moved, the lock, strict, a new domain | this skill: [references/owner.md](references/owner.md) |
| Where everything stands | this skill: the survey below |

For one channel, install the plugin named in the table. For example,
Antigravity can install the install-action skill directly from GitHub.

```sh
agy plugin install https://github.com/octolab/skills/tree/main/plugins/install-action
```

For the whole family use `plugins/hugs` instead. Pick one source per skill.
When the skill is missing, say so and name its source. Hand over with the
showcase the user named. A channel skill assumes no particular showcase.

A multi-channel publisher keeps its changelog job
(`# hub:publish:changelog v1`) in `cd.hub.yml`, where it passes `links` as
neighbours, alongside its link region; a standalone project may keep
`# hub:announce:changelog v1` in the release workflow instead, without
forced relocation, and never runs both. `changelog-action` manages
both shapes. A changelog has no revoke:
[references/owner.md](references/owner.md#revoke-a-project).

## Survey

Read-only: every showcase of `family.json` against its lock, its
`ownership.yml`, the guard of its deploy, its pins, its cards by profile
and writer, and what is out of place:

```sh
node <this skill>/scripts/survey.mjs                          # ./family.json, else the family of octolab/hugs
node <this skill>/scripts/survey.mjs --family path/to/family.json --json
node <this skill>/scripts/survey.mjs --offline --from octolab/skills=../skills --from …   # local checkouts
```

Without a token it reads public data anonymously; a rate limit stops it with
the time it resets. Set `GITHUB_TOKEN` or sign in with `gh`.

It certifies a guard only in the shape of the starter's deploy job, read
line by line in full: plain keys, one-line values, no `if:` beyond the
conditions of the OctoLab showcases, no top-level key beyond theirs, the
environment `github-pages`, the guard of Hugs right before
`actions/deploy-pages`, of a release v0.2.0 or later when it reads the tags
of Hugs, given the attempt of the artifact it deploys and the commit that
job checked out, followed through the file as the OctoLab showcases chain
it, with the start of the run noted before that commit was read, and the
site built by Hugs from the root of that checkout into the one artifact the
deploy takes. The full list of what a pass asserts heads the certification
in `scripts/survey.mjs`. Everything else, a guard outside that
shape, a deploy-pages it reads no step for, tags it could not read, is a
finding for a person, never a pass.

A file of workflows is unreadable for the survey as a whole, one finding
and nothing certified or pinned, when it holds a carriage return without a
line feed, U+0085, U+2028 or U+2029, a byte order mark past the start, white
space other than the space outside the lines that are only a comment, or a
backslash outside a block scalar.

Known limits: the survey reads the text of the workflows, not what GitHub
runs. A deploy through a reusable workflow of another repository, or through
an action other than `actions/deploy-pages`, is not seen. An artifact named
by an expression the survey cannot read as `github-pages-…` is not counted
among the producers. A header of a block scalar imitated inside a
scalar in quotes over several lines is taken for a real one, so the lines
after it are read as its content. The survey proves that the text of a
workflow has the shape in which the guard holds the commit that is built; it
does not run the build, so a step that rewrites the workspace by other means,
a script or another action, is outside what it can see. Of the repository it
checks the two paths the build writes to, `_site` and a manifest at the root;
what else the repository holds, links and files the build follows or copies,
is outside what it can see.

## Deploy a family

The steps of [references/family.md](references/family.md):

1. The organization: the gates are organization variables.
2. The GitHub App: Contents: write and Variables: read, on the showcases.
3. A repository per type from the starter, with its Pages and its rulesets,
   and for brew, vanity and skills the ruleset of tags `*--v*`.
4. The check of the action of the channel in each showcase.
5. `family.json` and its lock, `node hub/hugs.mjs lock`.
6. A family other than OctoLab: the lock Hugs carries is OctoLab's.
7. The site of the family, `node hub/hugs.mjs site`.
8. The gates and the publishers, each through the skill of its channel.
9. The survey.

The starter of a showcase, pinned to a release of Hugs, v0.2.0 or later:

```sh
git ls-remote https://github.com/octolab/hugs 'refs/tags/<tag>^{}'   # the commit of the tag
node <this skill>/scripts/showcase.mjs --type skills --site https://skills.example.org \
  --hugs <sha> --tag <tag> --reader <action-sha> --reader-tag <action-tag> --marketplace example --write ../skills
```

Use the commit and tag of a signed, immutable release of the channel action that supports `command: vet`.
Without `--write` it prints the files. It refuses a folder that holds one of
them already.

## Keep a family

- Update both readers before publishing optional card fields. For series and project guides follow the staged rollout in [upgrade](references/upgrade.md).
- For other releases, roll out Hugs, then the showcases, the actions and the publishers;
  what Dependabot moves and what moves by hand:
  [references/upgrade.md](references/upgrade.md).
- The operations of an owner are in [references/owner.md](references/owner.md).

## Read a refusal

Fail fast: the first error stops the run, names the file and the reason,
and what is deployed stays. The full table is in
[references/diagnose.md](references/diagnose.md).

| The message says | Who fixes it |
| --- | --- |
| `has no hugs.json`, `is of the type`, `accepts contract N` | the owner of the showcase, or `catalog-repository` of the publisher |
| `does not admit <owner/repo> (repository <id>)` (install, brew, vanity, changelog) | an owner of the organization runs the command it prints |
| `PUB_SKILLS: <owner/repo> (<id>) is not admitted to publish`, `the hub has no such variable` | the owner first checks the showcase for a repository variable `PUB_SKILLS`, which skills-action reads before the organization one ([references/owner.md](references/owner.md#admit-a-publisher)); then an owner of the organization runs the command it prints |
| `<name> is held by <owner/repo> (repository <id>) in ownership.yml` | the project picks another name, or a maintainer of the showcase moves the line |
| `ownership.yml is missing` | the owner of the showcase adds it, empty |
| `cannot read the organization variables` (403), `are not readable` (404) | the App: installation, Variables: read, a token without `permission-*` |
| `lightweight tag`, `signature is not verified` | the maintainer of the project tags again, signed |
| `does not pass #<Definition> of contract 1` | the action that wrote it, or a hand edit to undo |
| `data of the earlier contract` | the project publishes again with an action of contract 1 |
| `this Hugs reads contract N` | the showcase moves its pin of Hugs |
| the guard refuses a deploy | nobody, or a run of the delivery on the default branch: [references/diagnose.md](references/diagnose.md#the-guard-of-the-deploy) |

## Invariants

- A record holds facts, the links its project gives among them (its site,
  its release, its notes), never an address or a command of a showcase:
  Hugs composes those from the facts and `hugs.json`.
- A gate admits publishers by repository id; the names belong to the
  showcase, in its `ownership.yml`.
- A publisher knows no consumer: an action knows only where it publishes
  and the contract it writes. Its CI never checks a live showcase; the CI of
  each showcase catches a breaking bump.
- Tags never move: a release tag is signed and annotated, a showcase tag
  `<name>--vX.Y.Z` is never moved or deleted. Every pin is the commit of a
  release tag, with the tag in a comment.
- A deploy goes through the guard of Hugs: no old build goes over a newer
  site.
- The contract is number 1. An optional field keeps the number and rolls out
  from the readers to the writers.

## Ground rules

- Nothing is created or changed on GitHub without the owner's word. Print
  the command; run it only with the owner's OK, under the owner's `gh`.
- A red `main` is fixed forward, never routed around.
- Read the actual files before saying what a showcase holds.

## Getting this skill

In Antigravity choose the standalone plugin or the family bundle. Repeat
the same command to update the selected plugin.

```sh
agy plugin install https://github.com/octolab/skills/tree/main/plugins/hugs-it
```

```sh
agy plugin install https://github.com/octolab/skills/tree/main/plugins/hugs
```

For a pinned standalone release use the showcase tag in place of `main`,
for example `hugs-it--v0.3.1`. Older tags load by conversion from Claude
Code format. A bundle follows `main` and has no version.

Other ways to install the standalone plugin include

- Codex with `codex plugin marketplace add octolab/skills && codex plugin add hugs-it@octolab`
- Claude Code with `claude plugin marketplace add octolab/skills && claude plugin install hugs-it@octolab`
- The skills CLI with `npx skills add octolab/skills/plugins/hugs-it --skill hugs-it`
