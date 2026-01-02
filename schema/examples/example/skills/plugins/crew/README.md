# crew

The skills of the crew of a release: review a change, then start and stop the services of a project.

Hugs builds this bundle from the skills published in example/skills. The showcase rebuilds it when a source changes.

## Install

Choose one method. For Antigravity, run the same command again to update the bundle.

### Antigravity

```sh
agy plugin install https://github.com/example/skills/tree/main/plugins/crew
```

### Codex

```sh
codex plugin marketplace add example/skills && codex plugin add crew@example
```

### Claude Code

```sh
claude plugin marketplace add example/skills && claude plugin install crew@example
```

### skills CLI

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

Hugs copies each skill from `plugins/<plugin>/skills/<skill>/`. A renamed copy changes only `name` in the frontmatter of `SKILL.md`, so its instructions may still mention the original name. `bundle.json` records the source of each skill and the digests of both the source and the copy (octolab-skill-sha256-v1).

## Why an index skill

The skill `crew:crew` lists the bundled skills. The [Agent Skills specification](https://agentskills.io/specification) requires only a name and description for each skill.

## Why there is no version

The bundle follows its sources on `main`. Antigravity installs the plugin directory directly. Both plugin manifests and the marketplace entry omit the version. Claude Code tracks the marketplace commit, and Codex uses `local`. Run `npx skills add` again to pick up new skills with the skills CLI.
