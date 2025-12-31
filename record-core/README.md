# Hugs record package

The repository root is the private npm package `@octolab/hugs`. Publisher actions use a full commit SHA from a Hugs release as a development dependency. The package version is an internal placeholder because Git identifies each package revision.

| Import | Responsibility |
| --- | --- |
| `@octolab/hugs` | Pure functions for project fields, diagnostic classes, the Template flag, repository description, homepage, README and guide declarations. |
| `@octolab/hugs/project` | Read a guide declaration from a working directory, a local Git tree or GitHub's Git Objects API. |
| `@octolab/hugs/contract` | The published contract number. |
| `@octolab/hugs/cue` | The pinned CUE CLI, schema file discovery and the common vet invocation. |
| `@octolab/hugs/event` | Zero-network GitHub repository metadata validation, event payload extraction, identity cross-check and local file/stdin loader for publisher checks. |
| `@octolab/hugs/build` | The distribution plan and the reproducible build and check for publisher actions. |
| `@octolab/hugs/test` | Check how the publisher wires the shared action into CI and Dependabot updates. |
| `@octolab/hugs/presentation.md` | The complete `hub:presentation v1` block for byte comparisons in publisher tests. Skills carry a copy so they can run without npm. |

`projectCard(repo, { readme, guideFile })` accepts README bytes or decoded text. Each publisher chooses the fields and diagnostic order appropriate to its output. For a preview, use `previewGuide` to read the file and report an invalid declaration as a form error. Other reader errors propagate. For publishing, use `guideFile` to pass its bytes and receive a `DeclarationError` if the guide or series is invalid. Release facts, flags, media, installation commands and ownership stay with the publisher.

The CUE files and shared rule fixtures are available through `@octolab/hugs/schema/*.cue` and `@octolab/hugs/fixtures/*.json`. Call `schemaDirectory(import.meta.url)` to get the shared schema directory from a publisher module. In source it uses the npm package, and in a bundled entry it uses the schema shipped beside that entry. Pass `schemaFiles(directory)` to `vetFiles(cue, definition, schemas, inputs, options)` to check files against a CUE definition.

A publisher's `scripts/bundle.mjs` calls `bundle({ root, build })` with the checkout root and the `build` function from its pinned esbuild. The default entries are `scripts/action.mjs` and `scripts/command.mjs`, with the CLI output taken from the sole `package.json` bin entry. Optional `package.json.hugsBundle.entries` maps output paths such as `dist/scripts/catalog-check.mjs` to source paths such as `scripts/check-tap.mjs`. Optional `hugsBundle.assets` lists local files to copy under `dist/`, retaining their relative paths. The tagged action and CLI use the embedded code and copied schema without npm.

Run `npm run check:dist` in the publisher checkout to compare two clean builds with each other, the working tree and Git HEAD. It compares the file set, bytes and executable bits. Before the generated distribution is committed, `npm run check:dist -- --working-tree` checks it against the working tree.

Run `npm test` in Hugs to check the shared rules, validate the CUE contract and test the distribution plan. The pack test verifies that every file in the npm archive is covered by the package input comparison used for dependency updates.
