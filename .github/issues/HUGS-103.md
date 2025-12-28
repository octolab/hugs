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
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-12-22T15:02:15Z
updatedAt: 2026-12-22T15:02:15Z
lastEditedAt: null
closedAt: null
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

- [ ] A reader can find the members of a series in the family index, filter the cards of a showcase by series and follow a passport to every other member exactly once. Series with the same name in different families stay separate.
- [ ] A project can publish either guide or both. Changing its website and publishing the card again moves the links with it, including when the site lives under a path prefix.
- [ ] HTML, Markdown and JSON agree on the links. A template still offers to create a project first. Other products keep their own installation commands and versions.
- [ ] Before tagging v0.2.5, a full Pages deployment from the reviewed main commit and five showcase revisions reproduces the existing template links from the current cards alone. Release note delivery passes rehearsal against that deployment.
- [ ] Cards without either new field remain valid. Before enabling the fields, all five actions can refresh their own cards without writing new keys. Both the site generator and the validator in each showcase accept the extended cards. Each deployment, its manifest and the Skills bundles pass verification.
- [ ] All seven current cards of the three Go templates supply both guide paths. The links agree across all channels and the three passports. Version history and previous announcements are unchanged. The root Go module and release note delivery still work.
- [ ] The family index groups go-module, go-tool and go-service under `series--typical-go` and Hugs with its five actions under `series--hugs`.

## Out of scope

- A common release or installation plan for the members of a series.
- The place of a changelog among the channels of a product, covered by [[HUGS-102]].
