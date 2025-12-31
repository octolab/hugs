---
code: HUGS-97
id: I_kwDOB-6g5c8AAAABpgOxNA
databaseId: 7080227124
number: 97
url: https://github.com/octolab/hugs/issues/97
title: "line: a link step that fails is seen, and a release does not go green without the links it should carry"
issueType: Task
labels: []
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-12-17T14:34:16Z
updatedAt: 2026-12-25T11:03:06Z
lastEditedAt: 2026-12-25T11:03:06Z
closedAt: null
---

# line: a link step that fails is seen, and a release does not go green without the links it should carry

## Motivation

The job `links` of `.github/workflows/cd.hub.yml` asks every channel of a release for the link of its record, and the publishing jobs give the links to the cards, so that a card of one showcase names the same release in the others. Every link step that a hub skill writes carries `continue-on-error: true`, as `skills/vanity-action/templates/link.vanity.yml` of octomation/vanity-action shows, and the step that merges the links takes the files that are there. A link step that fails leaves no file, the merged array is shorter by one link, every publishing job runs with it, and the run is green.

Nothing tells the two cases apart: a channel that has nothing to link yet, which is expected, and a link step that broke on a token, on the API or on its own inputs. In both the card is published without a neighbour and nobody is told. For the cards of the vanity, brew and install showcases a later run of the workflow repairs it. For the changelog it does not: an announcement that exists is never changed, so a release announced without a link keeps no link.

The templates octomation/go-module, octomation/go-tool and octomation/go-service carry these steps since their hub workflows, and every project connected by the skills does.

## Scope

How a link step of a hub skill reports that it could not give a link, and what the release does then: the same in octomation/vanity-action, octomation/brew-action, octomation/install-action, octomation/changelog-action and octomation/skills-action. It covers the text of the link steps, the step that merges the links and what a publishing job does with an array that misses a channel the project uses.

## Acceptance criteria

- [ ] Hugs states the rule next to the contract: which outcomes of `link` are expected and which are failures, and what a release does on a failure.
- [ ] A link step that fails for a reason other than "this channel has no record of the release yet" is seen in the run: an annotation that names the channel and the reason, and a line in the job summary.
- [ ] The run of a release whose link step failed is not green, or the rule says why a green run without that link is right; the announcement in the changelog is not made without a link the release should carry.
- [x] A channel the project does not use, and a channel that has no record yet, give no failure and no warning.
- [ ] The link steps of the five skills follow the rule in the same words, and their connect scripts write them.
- [x] A test of each action covers a failed `link` and an expected empty one.

## Out of scope

- What a hub job does when it cannot publish: https://github.com/octolab/hugs/issues/94.
- Changing an announcement that exists.
