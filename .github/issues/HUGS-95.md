---
code: HUGS-95
id: I_kwDOB-6g5c8AAAABpMI5FQ
databaseId: 7059159317
number: 95
url: https://github.com/octolab/hugs/issues/95
title: "line: decide what a template repository does with its binaries: their names and the channels that ship them"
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
createdAt: 2026-12-16T17:54:36Z
updatedAt: 2026-12-17T14:13:28Z
lastEditedAt: 2026-12-17T14:13:28Z
closedAt: null
---

# line: decide what a template repository does with its binaries: their names and the channels that ship them

## Motivation

The templates octomation/go-tool and octomation/go-service publish their example binaries for real since v1.0.0: GoReleaser builds them, the Formulae `go-tool` and `go-service` of octolab/homebrew-tap install them, and from v1.1.0 the install showcase serves their scripts. That settled the first question of this task, a rehearsal or a real publication, in favour of the real one: the whole chain is proven by every release of a template.

The real publication showed the next problem. The binaries carry the generic names of the example: `tool` from go-tool, `server` and `client` from go-service; the archives of go-service are named `service_<version>_<os>-<arch>`. A name like that says nothing about where it came from once it is on `PATH`, and it is taken by the first template that ships it: a template for another language, such as a Rust tool or a Rust service, builds the same `tool`, `server` and `client`. Homebrew links one `bin/tool` only, so the second Formula does not link next to the first; an install script writes its `tool` over the one that is there; and the cards of two templates show the same binary.

The name inside a template is right for its purpose: a project made from it renames the binary anyway, and `tool` reads as a placeholder. The question is what the showcases get from a template, and it has to be answered before a second family of templates ships binaries.

## Open question: what a template ships

Three answers are on the table, and the task is to choose one and write down why:

- The template keeps its generic names in the source and publishes under names of its own, such as `go-tool`, and `go-service-server` and `go-service-client`: the package file renames on install, or the release builds them under these names.
- The template renames the binaries in the source too, so the example and the published binary are called the same, and a project made from it renames a longer name.
- The template does not publish binaries to brew and install at all: it runs `publish` of these channels as a rehearsal, as this task proposed before, and its releases keep the archives on GitHub only. The published `go-tool` and `go-service` are then removed from octolab/homebrew-tap and octolab/install.

## PoC

Read from the published package files; the collision itself is not run.

```console
$ grep -E 'bin.install|url' Formula/go-tool.rb | head -2
      url "https://github.com/octomation/go-tool/releases/download/v1.0.0/tool_1.0.0_darwin-amd64.tar.gz"
        bin.install "tool"
$ grep -E 'bin.install|url' Formula/go-service.rb | head -3
      url "https://github.com/octomation/go-service/releases/download/v1.0.0/service_1.0.0_darwin-amd64.tar.gz"
        bin.install "server"
        bin.install "client"
```

A second Formula that installs `tool`, `server` or `client` cannot be linked while the first one is.

## Scope

The rule for a repository with the Template flag in the channels that ship binaries, brew and install: what its binaries and archives are called there, or that it ships none. The rule is stated once in Hugs and holds for every family of templates, the Go one today. It covers what happens to the packages that octomation/go-tool and octomation/go-service have already published, and what a card of a template shows as its binaries.

## Acceptance criteria

- [ ] The open question is decided and the decision is written here with its reason.
- [ ] Hugs states the rule next to the contract: what a template repository publishes to brew and install, and under which names.
- [ ] Two templates of different families that build a binary of the same name in their sources can both be installed on one machine, from brew and from the install showcase, or neither of them is published there.
- [ ] octomation/go-tool and octomation/go-service follow the rule in a release, and octolab/homebrew-tap and octolab/install hold nothing of them that contradicts it: an earlier package under a name the rule retires is removed or migrated, and `brew upgrade` of a machine that has it does not break.
- [ ] The card of a template in every showcase names the binaries as a person gets them after the install.
- [ ] The documentation of the skills brew and install says what a template gets from them.

## Out of scope

- What a hub job does in a repository made from a template before it is connected: https://github.com/octolab/hugs/issues/94.
- The names a project made from a template gives its binaries: it renames them as its first step.
- The module paths `go.octolab.org/template/tool` and `go.octolab.org/template/service`, which the vanity showcase serves.
