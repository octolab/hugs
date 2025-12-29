# Hugs record package

The repository root is the private npm package `@octolab/hugs`. Publisher actions use a full commit SHA from a Hugs release as a development dependency. The package version is an internal placeholder because Git identifies each package revision.

The package exports pure functions for the project card, topic axes, Template flag, repository description, homepage, README and guide paths. The functions take repository facts and bytes. Each publisher reads its own inputs and projects the shared fields and diagnostics onto its own record. Release facts, media, installation commands, ownership and GitHub access stay with the publisher.

The CUE schema and shared rule fixtures come from the same revision. Import the functions from `@octolab/hugs` and resolve assets through `@octolab/hugs/schema/*.cue` or `@octolab/hugs/fixtures/*.json`. Build each publisher with its lockfile, embed the code in its entry points and copy the CUE assets beside them. The tagged action and CLI read those assets without installing the package. Rebuild in CI and compare the complete output with the committed `dist/` tree.

Run `node --test schema/record-core.test.mjs` here to check the rules and package exports.
