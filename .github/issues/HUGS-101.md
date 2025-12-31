---
code: HUGS-101
id: I_kwDOB-6g5c8AAAABpz55jw
databaseId: 7100856719
number: 101
url: https://github.com/octolab/hugs/issues/101
title: "site: the note of a release gets its page without a rebuild of the whole site, and the site shows the chosen products"
issueType: Bug
labels: []
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: CLOSED
stateReason: COMPLETED
duplicateOf: null
createdAt: 2026-12-18T11:27:15Z
updatedAt: 2026-12-27T18:34:41Z
lastEditedAt: 2026-12-27T18:34:33Z
closedAt: 2026-12-27T18:34:41Z
---

# site: the note of a release gets its page without a rebuild of the whole site, and the site shows the chosen products

## Problem

A release of Hugs announces itself in the changelogs of the line, and the announcement links the note of the release on the site of the family: `https://hugs.octolab.net/changelog/<tag>/`. The site is built and deployed only by a run of the workflow `Pages` by hand; a push to `main` and a release run its tests and nothing else. So after a release the page of its note does not exist until somebody remembers to deploy, and nothing says so: `cd.yml` is green, the announcement is written, and its link answers 404. The site was last deployed on 2026-12-15 from the commit of v0.2.0, and the notes of v0.2.1, v0.2.2 and v0.2.3 answered 404 from their announcements on 2026-12-18.

The deploy by hand is not the way out, for two reasons.

- It rebuilds the whole site from the five showcases as they stand. A build of 2026-12-18 changed more than 120 of its 198 files against the live site: besides the nine files of the three notes, it moved the passports of octomation/go-module, octomation/go-tool, octomation/go-service and octomation/skills-action to their new releases, added the pages of Hugs and changelog-action, and rewrote the landing page, the feed and every page that carries the date of the snapshot. A note cannot be published without all of that.
- The landing page takes its products from the showcases by what they hold, not by a choice of the maker: every product is listed, the stage and the doorway show the first five products that have several channels, and a run shows the ten newest releases. So the site presents whatever was released last, and a rebuild after a busy week of releases changes what the family shows first.

## PoC

```bash
# right after a green release run of v0.2.3, with no step by hand
$ curl -s -o /dev/null -w '%{http_code}\n' https://hugs.octolab.net/changelog/v0.2.3/
404
```

```bash
# the only way to publish the note today, and what else it moves
$ gh workflow run pages.yml -R octolab/hugs --ref main
```

## Expected behavior

The page of the note of a released tag answers 200 when its release run is green, with no step by hand, and publishing it layers onto the latest verified live Pages snapshot without rebuilding the rest of the site: the passports, the landing page and the feed stay as of their last deploy. On the landing page, the stage product and the front door showcase tabs are chosen by the maker in `family.json` (`featured`), while the top fresh-releases ticker, the bottom tools ticker and every product passport outside `featured` remain built automatically from the showcases. A manual full-site deploy reports which pages differ from the live site before deploying.

## Acceptance criteria

- [x] A release of Hugs publishes the page of its note in its own run, through the guard, and the page answers 200 when the run is green.
- [x] Publishing a note changes only the pages of the notes of Hugs (`changelog/` of the site and what lists them): no passport, no page of a product and no part of the landing page that comes from the showcases moves with it.
- [x] The announcement of the release is not written before the page of the note exists, or the run fails and names the page that does not answer: a green release never leaves a link to a 404.
- [x] The stage product (`#how`) and front door showcase tabs (`#door`) on the landing page are chosen by the maker in `family.json` (`featured`, in declared order), while the top fresh-releases ticker and bottom tools ticker stay automatic from showcase data. Where the choice is kept (`family.json` / `#Family`) and what happens to products outside `featured` (their full passport pages, `⌘K` entries, machine-readable indices and series links stay built) is decided and written down in `hub/README.md` and `schema/README.md`.
- [x] A deploy of the whole site stays a separate action (`pages.yml` `workflow_dispatch`), asked for by hand, and prints which pages differ from the live site (`added`, `changed`, `removed`) before deploying (with an optional `preview: true` dry-run mode).
- [x] The deploy of a note and a deploy by hand take turns in one queue, and the guard still refuses a build older than the live site.
- [x] Note delivery layers onto the latest verified live Pages snapshot (preserving its five showcase revisions) without requiring a manual full Pages rebuild on the tag commit beforehand.
- [x] `AGENTS.md` says when each part of the site is deployed.

## Out of scope

- The pages of the showcases themselves: each deploys on its own push.
- The form of a note and of its page: `hub/notes.mjs` stays as it is.
- The announcement as a hub job in the projects of the line: [[HUGS-100]].

<!-- 2026-12-23T11:40Z https://github.com/octolab/hugs/issues/101#issuecomment-8032041412
The v0.2.6 release delivered the public note through [its own Pages run](https://github.com/octolab/hugs/actions/runs/51314291285) before the announcement jobs. Compared with the [reviewed full deployment](https://github.com/octolab/hugs/actions/runs/51313228624), 19 file hashes changed, all in the release stream or its discovery links. The snapshot kept the same five inputs and every passport hash. The landing still derives its featured products from the records, and the full workflow does not show the list of changed pages before deploying.
-->

<!-- 2026-12-24T10:19Z https://github.com/octolab/hugs/issues/101#issuecomment-8032042402
The [v0.2.7 note](https://hugs.octolab.net/changelog/v0.2.7/) is live. The historical runs cited above were deleted along with their artifacts. The v0.2.8 rehearsal needs a new full Pages deployment and its receipt and snapshot from the release commit. The featured selection and pre-deployment change preview remain separate work.
-->

<!-- 2026-12-24T11:23Z https://github.com/octolab/hugs/issues/101#issuecomment-8032043348
The [full build](https://github.com/octolab/hugs/actions/runs/51565466091) and rehearsal passed at 94105db. [Note delivery](https://github.com/octolab/hugs/actions/runs/51566686335) published v0.2.8 with the same five inputs and all 32 passport files byte-identical.
-->
