---
code: HUGS-94
id: I_kwDOB-6g5c8AAAABpLrPjg
databaseId: 7058673550
number: 94
url: https://github.com/octolab/hugs/issues/94
title: "line: a hub job that cannot publish fails fast, the same way in every channel"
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
createdAt: 2026-12-16T17:30:37Z
updatedAt: 2026-12-16T17:30:37Z
lastEditedAt: null
closedAt: null
---

# line: a hub job that cannot publish fails fast, the same way in every channel

## Motivation

The channels of the line disagree on what a job does when it cannot publish, and half of them hide it. The principle of the line is to fail fast: a release that did not reach a showcase is red, at the first step that can tell, with a message that names the cause. Today:

| Channel | Without `OCTOLAB_RELEASER_CLIENT_ID` and `OCTOLAB_RELEASER_KEY` |
|:--------|:---------------------------------------------------------------|
| install | a first step checks them, warns "nothing was published" and the job ends successfully |
| changelog | the same check, "nothing was announced", and the job ends successfully |
| vanity | no check: the job fails inside `actions/create-github-app-token`, with that action's error |
| brew | no check: the same failure; before it the package file is downloaded with `continue-on-error: true` |

So one release is green in two channels having published nothing, and red in the other two with a message that names neither the secrets nor the fix. Neither is the principle.

The tolerance has a reason: a repository made from a template, or a fork, has no credentials and no place in a showcase, and warning was the way to keep its runs green. That case is not a failure to tolerate but a job that must not run. The regions do not carry it: three templates of the line (octomation/go-module, octomation/go-tool, octomation/go-service) were connected with a condition on the repository written by hand outside the regions, around the jobs hub and hub-check; the job of `hub:announce:changelog` has none, and `hub:release:changelog` takes no `if`, so the check of the note before the release is kept by hand as well.

## Scope

What a hub job does when it cannot do its work (no credentials, no artifact of the release, a repository that is not the one that was connected) in the regions and templates that the skills of the channels write, and the texts that describe it. One rule, stated in Hugs and the same in every channel.

## Acceptance criteria

- [ ] Hugs states the rule next to the contract: a job that is to publish and cannot fails at its first step with a fixed message that names the cause and the setting or command that fixes it; no job ends successfully having published nothing.
- [ ] Without the Releaser credentials every channel fails the same way: the same first step, the same message, before the token action runs. No channel warns and succeeds.
- [ ] No region carries `continue-on-error`: a missing artifact of the release fails the job that needs it, at the step that looks for it.
- [ ] A job that is not to publish does not run: the regions carry the repository the project was connected as, written and kept by the skill, so in a repository made from a template or in a fork the jobs hub, hub-check and the announcement are skipped. Every region that needs the condition takes it, `hub:release:changelog` included.
- [ ] `hub:presentation` and the channel blocks say when the checks run as they do (the paths filter of CI, the condition on the repository), in the same words in every skill.
- [ ] The three templates are connected by the skills with no condition left by hand, and a repository made from each of them has a green first release in which no hub job ran.
- [ ] The release note of each action names the change as breaking where a run that passed before now fails.

## Out of scope

- The gates `PUB_*` and `ownership.yml`: they fail closed already.
- The warnings about the texts of a card (a generic title, no icon): whether they stay warnings is a separate decision.
- The rules by which connect finds the release workflow: https://github.com/octomation/changelog-action/issues/9 and https://github.com/octomation/changelog-action/issues/10.
