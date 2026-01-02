---
code: HUGS-105
id: I_kwDOB-6g5c8AAAABt9JOtw
databaseId: 7378980535
number: 108
url: https://github.com/octolab/hugs/issues/108
title: "skills: time to declaude — lead with native Antigravity plugins"
issueType: Feature
labels: []
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-12-30T06:48:25Z
updatedAt: 2026-12-30T06:48:25Z
lastEditedAt: null
closedAt: null
---

# skills: time to declaude — lead with native Antigravity plugins

## Motivation

**Time to declaude.** Make Antigravity the first installation choice for skills across Hugs. A user should be able to install one tool or the whole Hugs family without setting up Claude Code. Keep Codex prominent and retain both Claude Code and `npx skills` as supported alternatives.

## PoC

[Antigravity plugins](https://antigravity.google/docs/plugins/) package skills under one manifest. Use a direct GitHub subdirectory URL so the user selects the right plugin even when two contain a skill of the same name. Try these separately in a clean profile.

```sh
agy plugin install https://github.com/octolab/skills/tree/main/plugins/hugs
agy plugin list --json
agy plugin uninstall hugs

agy plugin install https://github.com/octolab/skills/tree/hugs-it--v0.3.1/plugins/hugs-it
agy plugin list --json
agy plugin uninstall hugs-it
```

Findings with `agy` 1.6.5 in a temporary home. The local validation used [octolab/skills at 70cea50](https://github.com/octolab/skills/tree/70cea50299f0114c12a97a531d28b2cbd3ee47b3):

- Both GitHub URLs worked. They installed the versionless `hugs` bundle and `hugs-it` 0.3.1 through conversion (`source: claude-code`). Native validation rejects a Claude-only directory. Copying each `.claude-plugin/plugin.json` to a sibling `.antigravity-plugin/plugin.json` in temporary copies let both plugins install as `source: antigravity` from disk. Repeating `agy plugin install` replaced the installed copy. The bundle exposed its six member skills plus the generated `hugs` index.
- `agy plugin validate --strict` passed for the native `hugs-it` copy. It flagged the versionless bundle for marketplace listing and warned that only 24,000 of the 24,919 body bytes of `changelog` load. The same truncation affects standalone `changelog-action`.
- Copying the Claude marketplace verbatim failed validation because its string `source` entries do not match Antigravity’s object schema. Direct installation needs no custom marketplace. Prefer it unless a separate catalog gives users a verified benefit.

## Acceptance criteria

- [ ] **Hugs** — lead with Antigravity on cards, product pages, related links, version pages, generated bundle READMEs and in `skills/hugs-it/SKILL.md`. Cover current and pinned commands in `hub/types/skills.mjs`, tabs and fallback commands in `hub/instrument.mjs`, catalog labels and machine-readable passports.
- [ ] Replace the unconditional `--agent claude-code` for embedded skills with choices the binary supports. The [surface schema](https://github.com/octolab/hugs/blob/main/schema/skills.cue) gives no list of supported agents. For older records or unknown capabilities, offer the direct plugin URL. Never infer `--agent antigravity` from `embedded: true`.
- [ ] **[octomation/skills-action](https://github.com/octomation/skills-action)** — extend publication and validation to derive a native manifest alongside the Claude one from the same release record and skill tree. Update `hub:skills v1` guidance without changing the marker. Check manifest drift, missing files, oversized bodies and republishing. Preserve offline checks, plugin identity, primary skill order and immutable releases. See [skills-action #18](https://github.com/octomation/skills-action/issues/18) and [[HUGS-104]].
- [ ] **[octolab/skills](https://github.com/octolab/skills)** — coordinate the publisher and `hub/bundle.mjs` so regeneration and verification agree on allowed files. Upgrade the showcase’s `skills-action` reader before the new bundle writer. Allow legacy plugins during migration, reject malformed native manifests immediately and require native manifests after republishing current entries on `main`. Test [the hugs bundle](https://github.com/octolab/skills/tree/main/plugins/hugs), including `it`, `brew`, `install`, `vanity`, `skills`, `changelog` and its `hugs` index. Preserve source digests and keep bundles versionless. Document updates by reinstalling.
- [ ] Fix truncation upstream in [changelog-action](https://github.com/octomation/changelog-action) via a new release. Check UTF-8 body size before publishing, including the generated copies.
- [ ] Extend [bundle CI](https://github.com/octolab/skills/blob/main/.github/workflows/cd.bundles.yml) and [installation CI](https://github.com/octolab/skills/blob/main/.github/workflows/ci.install.yml) in the showcase. Pin the tested `agy` version. Require `validate --strict` for released plugins. For bundles allow only the versionless listing warning in `validate --json`.
- [ ] In isolated profiles install from GitHub with both manifests present and verify `source: antigravity`. Check exact names and contents, including duplicate names across plugins, reinstall after a change and uninstall. Test a new pinned release and the old tag above without rewriting history. Keep Codex, Claude Code and `npx skills` checks green.

## Out of scope

Dropping Claude support, adding a warning to Hugs, changing the installers in individual binaries, requiring a listing in Google’s marketplace or maintaining a second copy of the skills.
