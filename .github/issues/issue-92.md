---
code: null
id: I_kwDOB-6g5c8AAAABm2VbTg
databaseId: 6902078286
number: 92
url: https://github.com/octolab/hugs/issues/92
title: "line: macOS jobs must not block CI on main"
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
createdAt: 2026-12-09T17:47:10Z
updatedAt: 2026-12-09T17:47:10Z
lastEditedAt: null
closedAt: null
---

# line: macOS jobs must not block CI on main

## Motivation

Jobs on hosted macOS runners wait in a queue that the line does not control. On 2026-12-09 the job "Installing a real Formula" of brew-action's `ci` on `main` (`runs-on: macos-15`) waited 15 minutes without a runner and was cancelled twice; the third attempt passed. The same job in `cd` of the tag v0.2.3 was cancelled the same way, and the release, its announcement and its publication waited for a manual rerun. No step of the job ran: the code was fine, the queue was not.

The products of the line are built and used on macOS every day, so macOS in CI is hygiene, not the gate that proves a release works. A red or cancelled macOS job must not block `main`, a release or a publication.

The line runs macOS in these places today:

- octomation/brew-action, `ci.yml` (`formula`, `macos-15`), also called by `cd` before a release;
- octomation/install-action, `ci.yml` (matrix with `macos-15` and `macos-15-intel`);
- octolab/install, `ci.vendor.yml` (matrix with `macos-15` and `macos-15-intel`);
- octolab/homebrew-tap, `ci.godownloader.yml`, `ci.goimports.yml`, `ci.golangci-lint.yml`, `ci.maintainer.yml`, `ci.sparkle.yml` (`macos-latest`).

## Scope

The workflows of the hub actions and of the catalogs of the line that run on macOS runners, and what a release and a publication wait for.

## Acceptance criteria

- [ ] A release and the publication of a release never wait for a macOS job; a macOS job that does not get a runner does not cancel or fail the release.
- [ ] `main` is not red because a macOS job did not get a runner; a real failure on macOS is still visible and reported.
- [ ] Every macOS job of the line has a stated reason to run on macOS, and a bounded wait for a runner.
- [ ] Each repository's AGENTS.md says which macOS jobs are hygiene and where their results are reported.

## Out of scope

Dropping macOS support of the products; Linux and Windows jobs; self-hosted runners.
