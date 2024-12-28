# crew

The skills of the crew of a release: review a change, then start and stop the services of a project.

This plugin is a bundle of the skills showcase example/skills: Hugs builds it (`hugs bundle`) from the skills the tools of the showcase published, and builds it again when one of them changes. Nobody edits it by hand.

## Install

Claude Code:

```sh
claude plugin marketplace add example/skills && claude plugin install crew@example
```

Codex:

```sh
codex plugin marketplace add example/skills && codex plugin add crew@example
```

The skills CLI, by the path of the plugin:

```sh
npx skills add example/skills/plugins/crew --skill '*'
```

## Skills

| Skill | Copy of | What it does |
| --- | --- | --- |
| `crew:crew` | — | The index: what the bundle holds. |
| `crew:review` | `pilot:pilot-review` | Reviews a change before it ships. |
| `crew:rocket` | `rocket:rocket` | Starts and stops the services of a project with Rocket. |

## Names

Each skill is a byte copy of the folder of its source, `plugins/<plugin>/skills/<skill>/` of the showcase. When its name in the bundle is not the name of the source, only the value of `name` in the frontmatter of its `SKILL.md` is replaced, and every other byte stays: a copy may still name itself by the name of its source in its text. `bundle.json` records the source of every skill, the digest of the source and the digest of the copy (octolab-skill-sha256-v1).

## Why an index skill

No canon asks for `crew:crew`. The Agent Skills specification (https://agentskills.io/specification) requires only the name and the description of a skill and has no entry or index skill; Claude Code needs no main skill in a plugin and names its skills `<plugin>:<skill>`; Codex needs none either. The index is here so that an agent that sees the bundle can tell what it holds.

## Why there is no version

Neither `plugin.json` nor the entry of the marketplace carries a version. Claude Code then tracks the git commit of the marketplace: every commit of the showcase is a new version of the bundle to it, which does no harm. Codex installs the bundle as the version `local`. The skills CLI follows the skills it installed one by one: a skill the bundle gains later arrives only with another `npx skills add`; and of skills of one name it takes the first by the order of the marketplace, which is why the bundles stand after the tools there.
