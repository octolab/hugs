---
code: HUGS-104
id: I_kwDOB-6g5c8AAAABtW39VA
databaseId: 7338851668
number: 107
url: https://github.com/octolab/hugs/issues/107
title: "skills: separate plugin identity from the ordered list of skills"
issueType: Feature
labels: []
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: CLOSED
stateReason: COMPLETED
duplicateOf: null
createdAt: 2026-12-28T17:51:11Z
updatedAt: 2026-12-28T17:52:52Z
lastEditedAt: null
closedAt: 2026-12-28T17:52:52Z
---

# skills: separate plugin identity from the ordered list of skills

## Motivation

The name of a versioned plugin currently doubles as the name of its first skill. Maintainer needs a CLI guide alongside three other skills without changing the plugin, catalog URL, admission, release tag or the bytes embedded in the binary. Coordinate with octomation/skills-action SKLA-7 and octomation/maintainer MAIN-210.

## Contract

```yaml
tool: maintainer
skills: cli review release contribute
```

The first skill is primary. Omitting skills means the single same-name skill. A single different name is valid. Names are unique within a plugin. The new action removes extra-skills outright. Migrate reminders to tool reminders and skills "reminders sync". No changes to already released artifacts. Publish as a breaking patch v0.3.1 by explicit owner decision.

## Acceptance criteria

- [x] Decouple the first skill from project.name in the CUE record. A version ref names the tool and tag, independent of skills[0]. Preserve validation of tag, plugin identity in context, legal names, nonempty lists and uniqueness. Existing published cards, histories and frozen tags remain valid.
- [x] Read renamed skills as sources for bundles including a one-skill tool. Validate provenance and digests, retain the generated bundle index and existing ownership rules.
- [x] Check generated install and pinned commands with duplicate skill names across plugins. Scope skills CLI installs to the plugin path. Keep marketplace identity, catalog links and refs stable.
- [x] Exercise positive and negative cases in schema and hub tests, including existing fixtures. Share the schema and provenance expectations with the publisher. Check the current skills showcase read-only and document migration and release order.
- [x] Prepare the patch locally with release notes, updated version references, tests, and instructions for the owner's release handoff.

## Out of scope

Publishing, tagging, remote changes, editing another project or rewriting old catalog tags.
