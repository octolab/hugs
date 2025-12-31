---
code: HUGS-103
id: I_kwDOB-6g5c8AAAABrHZ7Cg
databaseId: 7188413194
number: 103
url: https://github.com/octolab/hugs/issues/103
title: "family: declare project series and guides"
issueType: Task
labels: []
assignees: []
milestone: null
parent: null
issueFields: {}
state: CLOSED
stateReason: COMPLETED
duplicateOf: null
createdAt: 2026-12-22T15:02:15Z
updatedAt: 2026-12-25T11:02:57Z
lastEditedAt: 2026-12-25T11:02:57Z
closedAt: 2026-12-24T12:48:45Z
---

# family: declare project series and guides

## Motivation

A reader who opens go-module needs to know when to start with go-tool or go-service instead. All three belong to OctoLab, as do many unrelated products. A family alone cannot tell the reader which projects go together.

A project may have separate instructions for people and agents. When a project moves its site, its maintainers should be able to keep both links working without changing Hugs.

## Scope

- How a publisher identifies a series within a family and supplies either guide or both for any kind of project.
- How readers find the other members of a series and the guides in a showcase and on the site of the family.
- The current cards of the three Go templates in the Go, Homebrew and install showcases.

## Acceptance criteria

- [x] A reader can find the members of a series in the family index, filter the cards of a showcase by series and follow a passport to every other member exactly once. Series with the same name in different families stay separate.
- [x] A project can publish either guide or both. Changing its website and publishing the card again moves the links with it, including when the site lives under a path prefix.
- [x] HTML, Markdown and JSON agree on the links. A template still offers to create a project first. Other products keep their own installation commands and versions.
- [ ] Before tagging v0.2.5, a full Pages deployment from the reviewed main commit and five showcase revisions reproduces the existing template links from the current cards alone. Release note delivery passes rehearsal against that deployment.
  **Deferred:** The deployment on the exact v0.2.5 commit succeeded before the tag and CD required rehearsal before creating the release. The original pre-tag rehearsal artifacts have expired.
- [x] Cards without either new field remain valid. Before enabling the fields, all five actions can refresh their own cards without writing new keys. Both the site generator and the validator in each showcase accept the extended cards. Each deployment, its manifest and the Skills bundles pass verification.
- [x] All seven current cards of the three Go templates supply both guide paths. The links agree across all channels and the three passports. Version history and previous announcements are unchanged. The root Go module and release note delivery still work.
- [x] The family index groups go-module, go-tool and go-service under `series--typical-go` and Hugs with its five actions under `series--hugs`.

## Out of scope

- A common release or installation plan for the members of a series.
- The place of a changelog among the channels of a product, covered by [[HUGS-102]].

<!-- 2026-12-23T11:40Z https://github.com/octolab/hugs/issues/103#issuecomment-8032047327
The three Go templates shipped v1.2.2. Hugs v0.2.6 shipped the template tab fix after Carbon review, 226 tests and the full Pages rehearsal. The full snapshot shows the three Go templates together and both guides on each of their passports. All seven current cards carry both guide paths and the `typical-go` series. The two release announcements and the `hugs-it` card and history entry point to the v0.2.6 commit. The five showcase pins and the final family snapshot are still pending the HUGS-99 and HUGS-102 work. Keep this issue open until the live rollout and acceptance checks are complete.
-->

<!-- 2026-12-24T10:19Z https://github.com/octolab/hugs/issues/103#issuecomment-8032048370
The [live index](https://hugs.octolab.net/index.json) lists six members of hugs and three of typical-go. All three Go template passports expose the human and agent guides. The five showcase changes passed local review. Deployment against the released readers, Skills bundle verification and the final family refresh and audit are pending.
-->

<!-- 2026-12-24T11:23Z https://github.com/octolab/hugs/issues/103#issuecomment-8032049361
[Changelog](https://github.com/octolab/changelog/actions/runs/51568719359) and [Install](https://github.com/octolab/install/actions/runs/51571064960) deployed Hugs v0.2.8. All 537 packaged Changelog files matched the local build. Install matched all 83 manifest hashes and passed the live smoke test. Vanity, Brew, Skills and the final family refresh remain.
-->

<!-- 2026-12-24T11:52Z https://github.com/octolab/hugs/issues/103#issuecomment-8032050320
[Vanity](https://github.com/octolab/vanity/actions/runs/51575831118), [Brew](https://github.com/octolab/homebrew-tap/actions/runs/51577436505) and [Skills](https://github.com/octolab/skills/actions/runs/51578465260) completed the rollout. The rebuilt bundle matched the published skills and the hugs-it v0.2.8 digest. The [full Pages build](https://github.com/octolab/hugs/actions/runs/51578754303) at 94105db used Install a590d58, Brew 373619c, Vanity 6124f51, Skills 44ccc31 and Changelog 3811784. Verified all 220 snapshot hashes, 32 live passports, retained version history, the root Go import, release notes and the 3 typical-go and 6 hugs members. Both guide URLs and v1.2.2 matched the seven cards across HTML, Markdown and JSON. The 28-check live audit covered all nine sites. All serve Markdown separately and return HTML for Accept: text/markdown. Homebrew cannot pin an exact Formula version.
-->
