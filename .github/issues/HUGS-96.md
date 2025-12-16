---
code: HUGS-96
id: I_kwDOB-6g5c8AAAABpcy-Kw
databaseId: 7076625963
number: 96
url: https://github.com/octolab/hugs/issues/96
title: "line: connect moves a project off its earlier publishing jobs instead of only naming them"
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
createdAt: 2026-12-17T11:36:21Z
updatedAt: 2026-12-17T11:36:22Z
lastEditedAt: null
closedAt: null
---

# line: connect moves a project off its earlier publishing jobs instead of only naming them

## Motivation

The projects that published to the showcases before the contract of Hugs carry their publishing as jobs written by hand in `cd.yml`: octomation/maintainer and octopot/indexit have the jobs `skill`, `vanity` and `install`, octomation/pulse has `vanity`, and the templates octomation/go-module, octomation/go-tool and octomation/go-service have `vanity`, each calling the action directly at an old pin.

The connect of a hub skill never changes text outside its markers. Run in such a project, it writes `cd.hub.yml` and its regions, adds the job `hub` after the job that releases, and only reports what is left of the old layout: "the job vanity calls octomation/vanity-action outside the regions of the hubs: remove it, cd.hub.yml publishes now" (`skills/vanity-action/scripts/workflows.mjs` of octomation/vanity-action). Until a person removes the old job, one release publishes to the same showcase twice, once at the old pin and once at the new one. The job that reports the result of the release still names the old jobs in `needs` and does not wait for `hub`. Other leftovers of the old layout stay as well, such as a step that mints a token only the old job used, or a `brews` block of GoReleaser that pushes the Formula itself.

Every project that moves has to do the same hand work, and nothing checks that it was done: the three templates did it by hand in their own change, and octomation/maintainer, octopot/indexit and octomation/pulse have it ahead.

## Scope

A way for the connect of each hub skill to move a project off the earlier layout: what it removes or rewrites, under which conditions, and what it only names when it cannot be sure. The rule is stated once in Hugs and is the same in octomation/vanity-action, octomation/brew-action, octomation/install-action, octomation/changelog-action and octomation/skills-action. It covers the jobs and steps of the release workflow that call a hub action outside the regions, the `needs` of the jobs that depend on them, and the checks that tell a project whether it still publishes twice.

## Acceptance criteria

- [ ] Hugs states the rule next to the contract: what connect may change outside its markers when it moves a project off the earlier layout, and what it must leave to a person.
- [ ] connect of every hub skill has a mode for the move. Without it nothing changes outside the markers, as today; with it, a job that only calls the hub action at an earlier pin is removed, and the report shows the removed text.
- [ ] A job that does more than call the hub action is not removed: connect names it, says what it does besides, and ends with a status that a workflow can fail on.
- [ ] After the move, every job that named a removed job in `needs` names `hub` instead, and the job that reports the result of the release waits for `hub`.
- [ ] `command: check` of every hub action warns when the release workflow calls the same action both inside and outside the regions, so a project that publishes twice sees it in CI.
- [ ] Running connect with the mode twice changes nothing the second time.
- [ ] octomation/maintainer, octopot/indexit and octomation/pulse are moved with the mode and no hand edit of the release workflow, and one release of each publishes to every showcase once.
- [ ] The documentation of the skills says how to move a project and what to check after it.

## Out of scope

- What a hub job does when it cannot publish: https://github.com/octolab/hugs/issues/94.
- One rule of "runs on tags" for the skills: https://github.com/octomation/changelog-action/issues/9.
- The publishing that GoReleaser does itself, such as `brews`: connect names it, the project decides.
