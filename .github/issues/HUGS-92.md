---
code: HUGS-92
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
state: CLOSED
stateReason: COMPLETED
duplicateOf: null
createdAt: 2026-12-09T17:47:10Z
updatedAt: 2026-12-25T11:03:01Z
lastEditedAt: 2026-12-25T11:03:01Z
closedAt: 2026-12-15T09:37:12Z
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

- [x] A release and the publication of a release never wait for a macOS job; a macOS job that does not get a runner does not cancel or fail the release.
- [x] `main` is not red because a macOS job did not get a runner; a real failure on macOS is still visible and reported.
- [ ] Every macOS job of the line has a stated reason to run on macOS, and a bounded wait for a runner.
  **Deferred:** The closing decision waived a bound on hosted queue time and made macOS runs manual. See https://github.com/octolab/hugs/issues/92#issuecomment-7730298104.
- [ ] Each repository's AGENTS.md says which macOS jobs are hygiene and where their results are reported.
  **Deferred:** The Brew and Install guides describe manual macOS hygiene but do not explicitly identify where to find its results.

## Out of scope

Dropping macOS support of the products; Linux and Windows jobs; self-hosted runners.

<!-- 2026-12-14T15:28Z https://github.com/octolab/hugs/issues/92#issuecomment-7704186794
Decision of 2026-12-14: macOS jobs run only when a workflow is dispatched by hand with the new boolean input `macos` (default false). Pushes, pull requests, schedules and a release (`cd` runs `ci` on the tag as a reusable workflow) never wait for a macOS runner.

- octomation/brew-action `ci.yml`: the job "Installing a real Formula" runs on `ubuntu-24.04` with the Homebrew of the image, on `macos-15` when dispatched with `macos`. It passed on Linux in the run of 0a5df22.
- octomation/install-action `ci.yml`: the real install runs on `ubuntu-24.04`, `ubuntu-24.04-arm` and Alpine; `macos-15` and `macos-15-intel` join the matrix when dispatched with `macos`.
- octolab/install `ci.vendor.yml`: the same matrix rule for the vendored tools.
- octolab/homebrew-tap `ci.maintainer.yml`, `ci.sparkle.yml`: the Formula installs on Linux with the Homebrew of the image, on `macos-latest` when dispatched with `macos`.

AGENTS.md of each says that macOS is hygiene and how to run it. Still open here: a bounded wait for a runner when macOS is dispatched, and where a macOS failure is reported beyond the run itself.
-->

<!-- 2026-12-14T15:40Z https://github.com/octolab/hugs/issues/92#issuecomment-7704552798
Correction: octolab/install keeps no macOS job at all. Its vendored tools (atlas, gh, gum, jq) are in homebrew-core now, so `dist/vendor/` and `ci.vendor.yml` are removed instead of being made manual. The arm64 Linux runner gets no brew job: Homebrew is omitted from the `ubuntu-24.04-arm` image ("no packages for Arm Linux").
-->

<!-- 2026-12-15T09:37Z https://github.com/octolab/hugs/issues/92#issuecomment-7730298104
State of 2026-12-15: no workflow of the line waits for a macOS runner unless a person asks for it. brew-action and install-action run macOS only when `ci` is dispatched with `macos`; octolab/install has no macOS job since its vendored tools are gone; octolab/homebrew-tap no longer has `ci.maintainer.yml` and `ci.sparkle.yml` (a076456), so it has no macOS job either.
A bounded wait for a runner is not needed any more: a dispatched macOS run blocks no push, release or publication, and its result is the run the person started. AGENTS.md of each repository says that macOS is hygiene and how to run it. Closing.
-->
