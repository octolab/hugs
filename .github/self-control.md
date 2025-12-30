# Self-control

Open release checks. Remove each item when its evidence is recorded with the issue.

- [ ] **On the first Dependabot PR that changes the Hugs package**, verify the rebuilt lock and bundles, both showcase readers, the signed child, CI on its exact SHA, main advancement, PR closure and temporary branch removal. Inspect failed checks and refs before retrying or cleaning up. [HUGS-99](issues/HUGS-99.md)
- [ ] **On the first reader-only update**, verify that only the bot commit reaches main, the PR closes and the package pin, lock and dist stay unchanged. Investigate any rewrite before merging. [HUGS-99](issues/HUGS-99.md)
