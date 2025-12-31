---
code: HUGS-93
id: I_kwDOB-6g5c8AAAABoX6UAw
databaseId: 7004394499
number: 93
url: https://github.com/octolab/hugs/issues/93
title: "line: one deploy guard for every showcase, in Hugs"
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
createdAt: 2026-12-14T15:27:39Z
updatedAt: 2026-12-25T11:03:04Z
lastEditedAt: 2026-12-25T11:03:03Z
closedAt: 2026-12-15T09:16:02Z
---

# line: one deploy guard for every showcase, in Hugs

## Motivation

A showcase deploys its site to GitHub Pages from the head of `main`. GitHub lets anyone with write access re-run the deploy job of an old run: it skips the checks and puts an old build over a newer site, silently. For a showcase that answers tools, not only people, this breaks installs: go.octolab.org answers `go get`, install.octolab.org serves the installers, brew.octolab.org the packages. A roll back hides what was published since, and nothing is red.

Only octolab/vanity guards against it today (`bin/lib/site/newer.sh`, `bin/lib/site/current.sh`): its deploy refuses a commit behind the live one, and since 2026-12-14 lets the head of `main` replace a live commit that `main` lost to a rewrite. The other showcases (octolab/install, octolab/homebrew-tap, octolab/skills, octolab/changelog, the changelog of kamil.samigullin.info) have no such guard. On 2026-12-11 the same reword pushed with force went through four showcases; it stopped the deploys of vanity for three days, while the others had nothing to tell a rewrite from a roll back.

## Scope

The deploy of every showcase of the line, and what Hugs gives them for it: one guard in Hugs that each showcase calls, not a copy per repository.

## Acceptance criteria

- [x] Hugs carries the guard: a deploy of a commit behind the live one is refused; a diverged commit goes live only when it is the head of `main`; a deployment that went live after the run started is not overwritten.
- [x] Every showcase of the line calls it before its Pages deploy; octolab/vanity drops its own copy.
- [x] A rewritten `main` does not stop a deploy, and the reason is visible in the run.
- [x] Each showcase's AGENTS.md says where the guard lives and what it refuses.

## Out of scope

Branch rulesets of the showcases; the build and the checks of the records.
