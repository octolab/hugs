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
updatedAt: 2026-12-18T08:22:59Z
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
