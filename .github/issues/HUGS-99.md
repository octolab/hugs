---
code: HUGS-99
id: I_kwDOB-6g5c8AAAABpwMsQQ
databaseId: 7096970305
number: 99
url: https://github.com/octolab/hugs/issues/99
title: "line: one core of a record for every hub action, taken from Hugs as a package"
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
createdAt: 2026-12-18T07:37:31Z
updatedAt: 2026-12-25T11:03:10Z
lastEditedAt: 2026-12-25T11:03:10Z
closedAt: 2026-12-24T12:48:41Z
---

# line: one core of a record for every hub action, taken from Hugs as a package

## Motivation

The contract says where the fields of a project come from: `emoji`, `about`, `url` and `description` from the repository and its README, and the axes `kind`, `theme`, `family` and `status` from the topics `<axis>--<value>` and the Template flag (`schema/core.cue`, and the block `hub:presentation` that every hub skill writes into a project's `AGENTS.md`). The contract is one; the code that follows it is written five times.

- octomation/vanity-action, octomation/brew-action, octomation/install-action and octomation/skills-action each keep their own `scripts/core.mjs`, "the core every hub shares": 540, 863, 630 and 605 lines, the same rules under different names (`axesFields` in one, `axes` in the others).
- octomation/changelog-action has no such core. Up to v0.3.1 it takes the kind of a project from its input `kind`, guesses `action` from a repository named `*-action`, and writes `null` otherwise: it reads neither the topics nor the Template flag.

The gap showed on the three Go templates. octomation/go-tool and octomation/go-service stand in the tap with `"kind": "template"`, taken from the Template flag, while their announcements in the changelog would say `"kind": null`. Nothing caught it: every action passes the schema, because `null` is a valid kind, and no test compares what two actions say about the same repository. Closing the gap inside changelog-action adds a fifth copy of the rule; the next rule that changes has to be changed five times and can be missed the same way.

`schema/` already travels as a copy, byte for byte, into every action (`schema/hugs/`). The rules that fill the schema do not travel at all.

## Scope

One implementation of the core of a record, kept in this repository next to the contract, and the way the five hub actions take it. The core is what every channel writes the same way: the card of the project from the repository (description, homepage, topics, the Template flag, README), the axes with their diagnostics, and the words of the warnings and refusals about them.

## Proposal

After Hugs v0.2.5, ship the shared code and the CUE schema together. A maintainer should be able to upgrade both by changing one dependency and rebuilding each action.

- Publish the package from the root of octolab/hugs. Export the pure functions that build the project card, the CUE files and shared test fixtures. Keep network and file access in the callers.
- Each action declares the package as a development dependency pinned to the full commit SHA of a Hugs release on GitHub. The lockfile records that revision. Channel-specific code stays in the action.
- One build command bundles the shared code into the action and CLI entry points under `dist/` and places the CUE files from the same package beside them. Resolve those files relative to the built code so checks work from any working directory.
- Commit the generated `dist/` with the dependency update. Point `action.yml` and the CLI at the built files. A tagged checkout then runs without installing dependencies or fetching Hugs at runtime.
- CI rebuilds from the lockfile in a clean checkout and checks the entire output, including added and removed files. A stale bundle or schema fails the build.

Try the build in one action first. Use it to settle the package exports and the build command, then apply the same checks to the other four.

## Acceptance criteria

- [x] Hugs owns one tested implementation of the project card, topic axes, Template flag and diagnostics. The package exports that implementation and its CUE schema from the same revision.
- [x] vanity-action, brew-action, install-action, skills-action and changelog-action consume the package. No action maintains a separate implementation of the shared rules or a copy of the Hugs schema in its source tree.
- [x] Changing the pinned Hugs revision and rebuilding refreshes both code and schema in `dist/` without a manual copy. Two clean builds produce identical files. CI detects stale output and checks the shipped CUE files byte for byte against the pinned package.
- [x] From a tagged checkout without `node_modules`, the Node 24 action and its CLI can validate a record from another working directory without downloading Hugs. Each accepts a valid fixture and rejects an invalid one.
- [ ] All five actions agree on project fields and diagnostics for shared fixtures covering missing, single and conflicting `kind--` topics, the Template flag, descriptions with and without an emoji, and a non-HTTPS homepage.
  **Deferred:** The four card publishers share the full card diagnostics. Changelog covers the shared kind cases but does not compare the full card diagnostics for emoji and homepage.
- [x] The announcement of a template repository says `"kind": "template"` with no input, and the announcement of a repository with the topic `kind--service` says `"kind": "service"`.
- [x] Each action's guide explains how to update the pin, regenerate `dist/` and verify the result.

## Out of scope

- What a channel adds to the core: the Formula, the installer, the pages of vanity, the skill inventory, the announcement itself.
- The gate and `ownership.yml`, which the actions also keep each on its own: a task of its own.
- The kit of the sites (`kit/`) and the contract itself: no field of the schema changes.

<!-- 2026-12-23T11:40Z https://github.com/octolab/hugs/issues/99#issuecomment-8032051338
The shared package and the changelog-action pilot are implemented locally and approved by Carbon High. The pilot passed 224 tests on Node 24, two clean builds produced identical output, and the packed action and CLI worked without installed dependencies. Next, release Hugs with the shared package, pin and rebuild the pilot against that release, then migrate the other four actions. The pilot currently uses a local package build.
-->

<!-- 2026-12-24T10:19Z https://github.com/octolab/hugs/issues/99#issuecomment-8032052270
Hugs v0.2.7 shipped the shared record core. Changelog v0.4.4, Install v0.4.2, Brew and Vanity v0.3.2 and Skills v0.4.5 all pin 3773b21. The v0.2.8 candidate centralizes CUE, builds and update verification. Carbon High approved the local changes across Hugs, five publishers and five showcases. Hugs passed all 366 tests. The publishers passed 1,649 tests with six skips against a local package. The released pins, rebuilt distributions and live Dependabot pilot still need verification.
-->

<!-- 2026-12-24T11:23Z https://github.com/octolab/hugs/issues/99#issuecomment-8032053161
Changelog Action v0.4.5 and Install Action v0.4.3 shipped with Hugs v0.2.8. Both release archives matched their tested distributions. The [Changelog Dependabot run](https://github.com/octolab/changelog/actions/runs/51568724728) found the nested reader. The publisher update paths still need real PRs. Continue the rollout and verify each path when its first update arrives.
-->

<!-- 2026-12-24T11:52Z https://github.com/octolab/hugs/issues/99#issuecomment-8032054180
All five publishers now use Hugs v0.2.8. Vanity v0.3.3, Brew v0.3.3 and Skills v0.4.6 joined the two pilots. The tagged distributions matched the local builds. All five showcases deployed the pinned readers. Live verification of package-changing and reader-only Dependabot PRs remains open.
-->

<!-- 2026-12-25T09:42Z https://github.com/octolab/hugs/issues/99#issuecomment-8062585714
Dependabot proposed Hugs v0.2.9 in [Changelog Action PR #20](https://github.com/octomation/changelog-action/pull/20). [Update Hugs](https://github.com/octomation/changelog-action/actions/runs/51756895747) rebuilt the package, verified the distribution and replayed the example with both showcase readers. The build produced matching package and lockfile changes, and the rebuilt distribution matched the committed output byte for byte. CI passed on the verified signed child `d25cfb9d1336367a73d3e25eedfd4d2a67c3b592`. The workflow automatically advanced `main` to the signed child, marked the PR as merged and removed the temporary branch. The maintainer replaced the automated update with a [reviewed commit](https://github.com/octomation/changelog-action/commit/ea9b3dd04b0361160039705b2ee71d094bbe0b84) and restored the default cooldown.
-->

<!-- 2026-12-25T10:31Z
The v0.2.9 update in [Install Action PR #21](https://github.com/octomation/install-action/pull/21) exercised the fixed workflow. [Update Hugs](https://github.com/octomation/install-action/actions/runs/51769634590) rebuilt and replayed the publisher, then verified the signed candidate `530bf7f` in CI. The candidate updates the package manifest and lockfile. The rebuilt distribution was identical to the committed one. The workflow attached the child to the original Dependabot commit `725ba25` and removed its temporary ref. The PR stayed open and main stayed at `02fe81a`. GitHub requested maintainer approval for the pull request workflows after the branch update.
-->
