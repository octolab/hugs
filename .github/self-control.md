# Self-control

Open release checks. Remove each item when its evidence is recorded with the issue.

- [ ] **On the first reader-only update**, verify that the PR stays open with the original Dependabot commit and only the reader pin changes. The `sign` and `attach` jobs should be skipped and `advance` should be absent or skipped. Verify that the workflow creates no temporary ref and leaves `main` unchanged. If a job writes a ref or changes the package pin, investigate before accepting the PR. [HUGS-99](issues/HUGS-99.md)
- [ ] **When the five publishers adopt a Hugs release with the new wiring check**, verify that each removes the disabled `advance` job and uses the released wrapper for `attach`. Require actionlint and the wiring test in every repository. Resolve any mismatched pins or workflow before accepting the migration. [HUGS-99](issues/HUGS-99.md)
