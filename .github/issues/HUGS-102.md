---
code: HUGS-102
id: I_kwDOB-6g5c8AAAABqEeB8g
databaseId: 7118225906
number: 102
url: https://github.com/octolab/hugs/issues/102
title: "family: a changelog is a channel of a product"
issueType: Task
labels: []
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: CLOSED
stateReason: COMPLETED
duplicateOf: null
createdAt: 2026-12-19T07:25:06Z
updatedAt: 2026-12-25T11:02:54Z
lastEditedAt: 2026-12-25T11:02:54Z
closedAt: 2026-12-24T12:48:43Z
---

# family: a changelog is a channel of a product

## Motivation

The front door of a product lists as its channels only the showcases a product can be installed from: vanity, brew, install and skills. A changelog is kept apart as an announcement: `hub/README.md` says "one channel per showcase" and that an announcement never sets the latest version, and the rule `announcement-is-not-a-channel` of `hub/changelog.mjs` tells an agent the same. The page of go-module reads `Channels: vanity v1.1.0` and lists the announcement on its own line.

The projects count otherwise. The landing pages of octomation/go-module, octomation/go-tool and octomation/go-service show what Hugs gives the template as its channels, a changelog among them: "2 channels" for go-module (Go modules and the changelog), "4 channels" for go-tool and go-service. For the maker a changelog is a channel too: it is where the users of a product learn that a release is out, and every release publishes to it from the same workflow of the hubs as to the other showcases. So the family and its projects name the same thing two ways, and a reader who follows a project to its front door counts fewer channels there.

## Scope

- What a channel of a product is in the passport, the twin and the index of the family, and where a changelog stands among the channels.
- What a changelog channel says: the version it announced and the place of its record, with no plan of installation.
- What an agent reads about it: an announcement still does not say that a version can be installed.

## Acceptance criteria

- [x] The front door of a product lists every changelog that announced it among its channels, with the version it announced and the address of the announcement.
- [x] A changelog channel offers no command and is not a way to install: the plan of installation, `latest`, `drift` and `behind` are taken from the channels that deliver, and "announced, not delivered" keeps working.
- [x] `hub/README.md` and the rules for agents say what a channel is and that a changelog channel announces and does not deliver; the rule `announcement-is-not-a-channel` is reworded to match.
- [x] The number of channels on the page of octomation/go-module, octomation/go-tool and octomation/go-service in the family equals the number the landing pages of those templates show.
- [x] `check.mjs` holds the pages to it.

## Out of scope

- The records of the changelog showcases and octomation/changelog-action.
- The cards of the products in the other showcases.

<!-- 2026-12-23T11:40Z https://github.com/octolab/hugs/issues/102#issuecomment-8032044328
Implemented locally and approved by Carbon High. The 228-test suite and a full build from the five reviewed v0.2.6 inputs passed. The three Go template passports showed 2, 4 and 4 channels respectively, with delivery metadata unchanged and byte-identical `latest.json` files. The published family still needs the change and a live verification.
-->

<!-- 2026-12-24T10:19Z https://github.com/octolab/hugs/issues/102#issuecomment-8032045280
[Hugs v0.2.7](https://github.com/octolab/hugs/releases/tag/v0.2.7) shipped changelog channels. The live passports for [go-module](https://hugs.octolab.net/go-module/index.json), [go-tool](https://hugs.octolab.net/go-tool/index.json) and [go-service](https://hugs.octolab.net/go-service/index.json) show 2, 4 and 4 channels. Each includes the version and announcement URL for v1.2.2. Compare these counts with the template landing pages again after the showcase rollout.
-->

<!-- 2026-12-24T11:52Z https://github.com/octolab/hugs/issues/102#issuecomment-8032046257
After the [full refresh](https://github.com/octolab/hugs/actions/runs/51578754303), the live passports and template landing pages agree on 2 channels for go-module and 4 each for go-tool and go-service. Each passport includes the v1.2.2 announcement.
-->
