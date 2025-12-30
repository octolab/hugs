---
code: HUGS-100
id: I_kwDOB-6g5c8AAAABpw52Ig
databaseId: 7097710114
number: 100
url: https://github.com/octolab/hugs/issues/100
title: "line: the announcement is a hub job with the links of the other channels, and every skill of the line connects it"
issueType: Feature
labels: []
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-12-18T08:22:58Z
updatedAt: 2026-12-18T08:38:47Z
lastEditedAt: null
closedAt: null
---

# line: the announcement is a hub job with the links of the other channels, and every skill of the line connects it

## Motivation

A release goes into several showcases at once, and every record is to link the others: Hugs draws the neighbours of a card from those links. Four channels do it the same way. In `cd.hub.yml` the job `links` gathers one link per channel, and the publish job of brew, install, vanity and skills hands them to its action, which keeps them as `neighbors`.

The changelog is the exception the domain of Hugs names: `cd.hub.yml` holds only its link region, and the announcement runs in a job of the release workflow itself, which never sees the links. So every announcement a release run wrote has empty `neighbors`: the five hub actions, and v1.1.0 of octomation/go-module, go-tool and go-service. An announcement is written once, so a later run does not repair it; the six records of the templates were completed by hand.

The maintainer's decision: the links to the neighbouring showcases are required in an announcement, as in every other card, and connecting a channel is the work of its skill, not of a person.

The three templates take the layout this task is to make the rule, by hand and ahead of the skills: the announcement is one more publish job of `cd.hub.yml` (`# hub:publish:changelog v1`, a matrix with a row per changelog, `needs: [ tag, links ]`, `tag` and `links` passed to changelog-action), and the release workflow has no job `changelog`. Tried on octomation/go-tool: the skills of brew-action, install-action and vanity-action leave that job alone and report "up to date"; the skill of changelog-action v0.4.1 refuses the project ("--channel changelog is the name of a job of the workflow") and writes nothing. Until this task is done those three projects cannot be connected again by the changelog skill.

octomation/changelog-action#11 is the part of this task that belongs to the action and its skill.

## PoC

```bash
# the release run of go-tool v1.1.0 published a Formula, an install script and a module
$ git -C octolab/changelog show 7fdf2c1:history/go-tool/2026-12-18-v1.1.0.json | jq '.neighbors'
[]
# the Formula of the same run links all three other channels
$ jq '[.neighbors[].type]' octolab/homebrew-tap/catalog/go-tool/index.json
["install", "vanity", "changelog"]

# the skill of changelog-action on a project whose announcement is a hub job
$ node skills/changelog-action/scripts/connect.mjs --catalog-repository octolab/changelog --dry-run
refused, nothing is written: changelog-action connect: --channel changelog is the name of a job of the workflow or of another type of the line; choose another name. Nothing was changed
```

`skills/hugs-it/references/domain.md` states the exception in words: "The changelog is the exception: `cd.hub.yml` holds only its link region".

## Acceptance criteria

- [ ] The domain of Hugs has no exception for the changelog: the announcement is a publish job of `cd.hub.yml`, it gets the links the job `links` gathered, and `neighbors` of an announcement holds the link of every other channel of the release, less the link to the changelog it is written into.
- [ ] One rule, written once and the same in all five skills, says what a publish job needs and when it runs. A record that is written once does not run without the job `links`; with [[HUGS-97]], a link that should be there and is not is seen before such a record is written.
- [ ] A failed announcement is rerun alone, a row of its matrix alone, and writes the same links; a run of the workflow Hubs by hand for a released tag announces it too.
- [ ] Every skill of the line, connected in any order, leaves the same bytes: each writes only its own link and publish regions, keeps the regions of the others, and the links of a channel added later reach every publish job already there, the announcement among them.
- [ ] The skill of changelog-action moves a connected project from the job in the release workflow to the hub job without raising a marker, keeps every row of its list and every input, adopts the hub job the templates hold by hand, and hands to a person only what it cannot decide, with the file, the line and the edit. [[HUGS-96]] holds the general rule.
- [ ] The check before a tag says which neighbours the announcement of that tag will carry, so that a missing channel is seen before the release, not in the record.
- [ ] The release workflows of the five hub actions announce with the links of their own channels, and their guides, decision pages and the block `hub:changelog` say how the links reach the announcement.
- [ ] octomation/go-module, go-tool and go-service are connected again by the released skills with no change to their workflows, and their next release writes its neighbours without a hand.

## Out of scope

- The records already written without neighbours: each changelog repository decides whether to complete them by hand.
- The form and the order of a link: the contract holds them, and it does not change here.
- What a card draws from a link: the build of Hugs, which works today.

<!-- 2026-12-18T10:05Z https://github.com/octolab/hugs/issues/100#issuecomment-7835193010
What moving the announcement into `cd.hub.yml` by hand showed, in octomation/go-module, go-tool and go-service (the same job text in all three, the `notes-url` aside), for whoever writes it into the skills.

**The job.** `# hub:publish:changelog v1` inside `hub:publish`, in alphabetical order of the regions; the matrix of changelogs as before; `needs: [ tag, links ]`; `if: !cancelled() && needs.tag.result == 'success' && needs.links.result == 'success'`; the App token for the row; changelog-action with `tag: needs.tag.outputs.tag` and `links: needs.links.outputs.links`. No step that checks the secrets: `hub` runs only in the project's own repository, and brew and vanity fail at minting the same way. The old job warned and ended green, install still does; one rule for every publish job is missing.

**Proof.** go-module 5946a83, the workflow Hubs by hand from `main` for v1.1.0 (run 50258247982): both rows got the links, built the record and found it equal to the one in the changelog ("already announces", decision unchanged, no warning); the row of octolab/changelog dropped the link to itself, the row of the second changelog kept it; the card of vanity came out unchanged.

**What the skills must handle.**

- `needs.links.result == 'success'` does not mean the links are complete: the link steps are `continue-on-error`, so a failed one is silently missing from a record that is written once. That is #97, and it weighs more for an announcement than for a card.
- A run of Hubs by hand takes the workflow of the ref it is dispatched from. From `main` it announces a released tag; on the tag it takes the tag's `cd.hub.yml`, which may have no such job; from another branch it runs that branch's rows and writes a permanent record. A guard on `github.ref` would also stop the release workflow dispatched on a tag (event `workflow_dispatch`, ref `refs/tags/v…`), so the three projects carry none.
- A released tag is announced by hand only when its note is in the tagged commit: go-module v1.0.0 has none.
- The rows are named "hub / Changelog (owner/repo)" in a release run and "Changelog (owner/repo)" in a run by hand; the advice on reruns has to give both.
- The gate is read in the organization of each row: a second changelog needs `PUB_CHANGELOG` of its own organization.
- The rows keep different neighbours for the same release: each drops only the link to itself. A repair by hand that copies one row's neighbours into the other differs from what the action builds.
- A neighbour is a fact of the tag, not a proof that its card was published: the announcement does not wait for brew, install or vanity.

**Texts that named the old job**, besides the two workflows: `needs` of `notify` and its comment; the comment above `hub` and the README, which tell a repository made from a template what to do (now: edit the rows by hand, or delete the job together with `hub:link:changelog` and `hub:check:changelog`, or the other cards link an announcement that is never written); the block `hub:changelog` of AGENTS.md, corrected by hand inside its markers, so the first connect that accepts the layout must write these facts or they are lost; the tables, diagrams and the list of secrets of the workflows' README; the sentence "the regions are rewritten on every run of a skill", which now has one exception.

**The skills today.** brew-action, install-action and vanity-action leave the job alone and report "up to date". changelog-action v0.4.1 refuses the project, exit 1, nothing written: "--channel changelog is the name of a job of the workflow or of another type of the line".
-->

<!-- 2026-12-23T11:40Z
Verified both release announcements for the Go templates at v1.2.2 and for brew-action v0.3.1, install-action v0.4.1, vanity-action v0.3.1, skills-action v0.4.4 and changelog-action v0.4.3. Each announcement has the expected neighbor links. The OctoLab changelog drops its own link and the personal changelog keeps that link to OctoLab. The released skills still need to connect the hub publication layout, and HUGS-97 still covers missing links.
-->
