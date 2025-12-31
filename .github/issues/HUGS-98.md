---
code: HUGS-98
id: I_kwDOB-6g5c8AAAABpgO23g
databaseId: 7080228574
number: 98
url: https://github.com/octolab/hugs/issues/98
title: "line: the hub job hands cd.hub.yml only the secrets the hubs read"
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
createdAt: 2026-12-17T14:34:20Z
updatedAt: 2026-12-25T11:03:08Z
lastEditedAt: 2026-12-25T11:03:08Z
closedAt: null
---

# line: the hub job hands cd.hub.yml only the secrets the hubs read

## Motivation

The job `hub` that a hub skill adds to the release workflow calls `.github/workflows/cd.hub.yml` with `secrets: inherit` (`templates/hub.job.yml` and `templates/cd.yml` of the skills). The called workflow then gets every secret of the repository and of its organization, and so does every action it runs. The jobs of the hubs read two: `OCTOLAB_RELEASER_CLIENT_ID` and `OCTOLAB_RELEASER_KEY`, the credentials of the publisher.

A repository usually holds more. octomation/go-service has five: the two of the publisher, `SLACK_WEBHOOK` of its notifications and `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` of a delivery it no longer has. The hub workflow runs third-party code, the hub actions and the actions they call, and the projects of the family pin every action to a commit and give every job the least permissions for the same reason: a job should hold only what it needs. `secrets: inherit` is the one place where the skills hand over more than that, and they write it into every project they connect.

## Scope

How the job `hub` passes secrets to `cd.hub.yml`, and how `cd.hub.yml` declares the ones it takes: the text of the templates of the five hub skills and what their connect scripts do with a job `hub` written before the change. The names of the secrets stay as they are.

## Acceptance criteria

- [ ] Hugs states the rule next to the contract: the hub workflow declares the secrets it reads, and its caller passes them by name.
- [ ] `cd.hub.yml` of the skills declares its secrets under `on.workflow_call.secrets`, and the job `hub` passes exactly these; `secrets: inherit` is in no template.
- [ ] connect of every hub skill replaces `secrets: inherit` of a job `hub` it wrote before, and reports a job `hub` it cannot change.
- [x] A manual run of `cd.hub.yml`, which has no caller, still gets the secrets it reads.
- [ ] `command: check` of a hub action warns when the release workflow calls the hub workflow with `secrets: inherit`.
- [ ] The projects connected by the skills are moved: no workflow of octomation/go-module, octomation/go-tool and octomation/go-service passes a secret the hubs do not read.

## Out of scope

- The secrets a repository keeps that nothing reads any more: the owner removes them.
- The permissions of the jobs of `cd.hub.yml`, which are set per job already.
