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
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-12-18T07:37:31Z
updatedAt: 2026-12-18T07:37:32Z
lastEditedAt: null
closedAt: null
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

A package of this repository, installed with npm from GitHub by the commit of a tag, the way the showcases already install changelog-action for its check (`"changelog-action": "github:octomation/changelog-action#<sha>"`).

- A `package.json` at the root of octolab/hugs (npm installs a GitHub repository whole, from its root), with `exports` for the core as pure functions, no network and no file system, and `files` limited to the core and `schema/`. The core and the schema then move together under one pin.
- The actions run as `using: node24` with `main: scripts/action.mjs` from the checkout of their tag, with no install step and no dependencies, and that stays. So the package is a development dependency of an action: one command copies the core from `node_modules` into the action's tree, and a test keeps the copy equal to the pinned package, as a test keeps `schema/hugs/` today. What runs in a release is the committed copy.
- Dependabot moves the pin like any other; the commit that moves it carries the refreshed copy.
- A set of fixture repositories in this package (topics with one, two and no `kind--`, the Template flag, descriptions with and without an emoji, a homepage that is not https) and the fields expected for each: every action runs it, so the five say the same about the same repository.

To settle in the PoC: the name of the package and of its entry point, whether the copy is the source files or one bundled file, and how an action that needs more than the core (the installer, the Formula, the pages of vanity) keeps its own part apart from the shared one.

## Acceptance criteria

- [ ] The core of a record is one module of this repository with its tests: the card of the project and the axes from the topics and the Template flag, with the diagnostics.
- [ ] octolab/hugs installs with npm from GitHub by a commit, and its `exports` name the core and the schema.
- [ ] vanity-action, brew-action, install-action, skills-action and changelog-action take the core from the package: none keeps an implementation of its own, the copy in each tree equals the pinned package byte for byte, and a test fails when it does not.
- [ ] An action still runs from the checkout of its tag with no install step.
- [ ] The fixture repositories give the same project fields through all five actions.
- [ ] The announcement of a template repository says `"kind": "template"` with no input, and the announcement of a repository with the topic `kind--service` says `"kind": "service"`.
- [ ] The guide of each action says where the core comes from and how its pin moves.

## Out of scope

- What a channel adds to the core: the Formula, the installer, the pages of vanity, the skill inventory, the announcement itself.
- The gate and `ownership.yml`, which the actions also keep each on its own: a task of its own.
- The kit of the sites (`kit/`) and the contract itself: no field of the schema changes.
