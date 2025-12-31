---
code: HUGS-91
id: I_kwDOB-6g5c8AAAABm1sMsw
databaseId: 6901402803
number: 91
url: https://github.com/octolab/hugs/issues/91
title: "line: decouple catalog-url from the publisher"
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
createdAt: 2026-12-09T17:12:51Z
updatedAt: 2026-12-25T11:02:59Z
lastEditedAt: 2026-12-25T11:02:59Z
closedAt: null
---

# line: decouple catalog-url from the publisher

## Motivation

A publisher of the line (a tool that releases into the catalogs) tells each hub action two things about the catalog it publishes into: `catalog-repository`, where the records go, and `catalog-url`, the site of that catalog. The first is the publisher's own choice. The second is a fact of the catalog: the catalog declares its site itself, in `hub.json` and in the Pages settings of its repository, and the publisher only repeats it.

The repetition exists because of the complementary links. A card carries its own link, the page and the commands, and the other hubs quote that link for their neighbours (`link`). `link` runs in the publisher's workflow, without the token of the catalog and without reading any hub, so the site has to reach it as an input. `publish` then checks the input against the catalog's `hub.json`.

Today this is accepted as a compromise: no action names a catalog in its code any more, but every publisher still carries the site of every catalog it uses, and a catalog that moves its site needs every publisher to change an input.

## Scope

The hub actions of the line (install-action, brew-action, skills-action, vanity-action), the catalogs that declare themselves in `hub.json`, and the way the complementary links are computed and quoted.

## Acceptance criteria

- [x] A publisher passes only `catalog-repository`; the site of the catalog reaches the card and the complementary links from the catalog's own declaration.
- [ ] A catalog that changes its site changes its own configuration only; no publisher changes an input, and the next build of every page shows the new address.
- [x] `link` of a publisher still works without the token of the catalog and without a network call it does not make today, or the change names the call and why it is acceptable.
- [ ] The pages of the line (the catalogs and hugs.octolab.net) show the same addresses as before for the catalogs that did not move.

## Out of scope

The shape of the card and of the neighbours' links; the consistency of `hub.json` with the Pages settings of a catalog, which the catalog's own CI checks.
