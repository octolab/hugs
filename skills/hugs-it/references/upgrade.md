# Roll out a version

The order is Hugs, then the showcases, then the actions, then the
publishers. A reader goes before a writer: every definition of the contract
is closed, so a reader older than a field refuses a document that carries
it. Run the survey before and after.

## Native skills in v0.4.0

The skills showcase has two readers. Its skills-action validator checks
manifests, while Hugs reads the cards and writes the bundles.

1. Shorten any skill body over 24,000 UTF-8 bytes upstream and publish a
   new release. Check the bundle index too.
2. Upgrade the showcase's skills-action reader to accept native manifests
   alongside Claude ones. Keep legacy plugins readable during migration.
3. Move the Hugs pins and regenerate the bundles together. Verify both
   manifests and the source and copy digests. Install from the GitHub
   plugin directory with Antigravity and verify the native source.
4. Move the publishers to a compatible skills-action. Only declare
   `binary-agents` after both readers accept `surface.agents`. Republish
   current entries on `main`, then require native manifests. Keep old
   showcase tags intact.

## Optional card fields in v0.2.5

A card can join a series within its family with one `series--<slug>` topic. Any project can supply one or both relative guide paths in `.github/hugs.json`, for example `{"guides":{"human":"docs/","agent":"docs/agents/"}}`. Remove or adapt the declaration in a generated project. The family index links the series and passports link to other members. Membership grants no permission to install anything.

1. Test the generator and each channel validator with both old and extended cards. Keep new topics and declarations out of publication until the target showcases can read them.
2. Update both pins together in each showcase. For existing guide links, include the paths in the current cards of that release in the same change. Leave the history and announcements intact. Check the build, deployment and any bundles.
3. Build the family from the reviewed showcase revisions. Check the links in every channel and passport. Rehearse release note delivery against the deployed main commit before tagging Hugs.
4. Enable the series topics once the readers are ready. A publisher can refresh topics on an existing release. Publish a new release with the guide declaration before refreshing any card whose old tag lacks it. Otherwise the publisher can remove the paths.

## A release of Hugs

1. Hugs is tagged and released (`cd.yml`).
2. Each showcase moves every pin of `octolab/hugs` to the commit of the tag,
   in one commit: its CI checks that the workflows pin one version.
3. The pull request builds the site with the new version before anything is
   deployed. Merge it when it is green; a build that fails deploys nothing.

Dependabot proposes the move once a week, as a pull request of its own:
the starter keeps `octolab/hugs` out of the group of the other actions.
Move the pin by hand when the rollout cannot wait for it, or when the
showcase has no Dependabot:

```sh
git ls-remote https://github.com/octolab/hugs 'refs/tags/vX.Y.Z^{}'   # the commit, not the tag object
```

Then replace `octolab/hugs@<old sha> # vA.B.C` with `octolab/hugs@<sha> # vX.Y.Z`
in every workflow of the showcase.

A release that only changes the lock reaches a showcase the same way: the
lock travels inside Hugs. A family other than OctoLab copies its new lock
into each showcase instead.

## From v0.1.x to v0.2.0

v0.2.0 adds `command: guard` to the action. A pin moved by Dependabot
builds as before; the guard needs a change of the deploy workflow, by hand,
in the same pull request or the next:

1. The job that builds notes the start of the run before it checks out the
   commit, `echo "at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"` into an output, and
   passes `github.run_attempt` as an output too.
2. The artifact of the site is `github-pages-${{ github.run_attempt }}` on
   upload, and `artifact_name: github-pages-<attempt of the build>` of
   `actions/deploy-pages`, so a re-run never finds two.
3. The deploy job gets `deployments: read` and `contents: read`, sets up
   Node 22 or newer, and runs the guard as its last step before
   `actions/deploy-pages`, with `started` and `attempt` from the build.
4. The deploys wait in one concurrency group, `cancel-in-progress: false`
   and `queue: max`; `.github/actionlint.yaml` ignores
   `unexpected key "queue" for "concurrency" section`, which actionlint
   does not know yet.
5. The environment `github-pages` deploys from the default branch only.
6. Runs made before the guard can still be re-run with their own workflow
   for 30 days: delete them once the guard is in.

`cd.docs.yml` of the starter, `scripts/showcase.mjs`, is the whole form; the
survey names a workflow that deploys to Pages without the guard.

## A release of an action

The publisher builds its CLI and action with the shared Hugs package.
A new Hugs pin comes through a Dependabot pull request. If the package
changes, the updater tests a fresh example against the versions of the
channel action and Hugs that the showcase uses. A missing or ambiguous
reader stops the update. Fix the reader or the incompatibility first.

1. Pin a signed, immutable release that accepts `command: vet` in
   `.github/actions/reader/action.yml`. The starter shows its complete form.
   Call `./.github/actions/reader` from CI and before the site build.
   Cover `/` and `/.github/actions/*` in Dependabot's GitHub Actions entry.
   Keep other uses of the same action, such as discovery in skills, at
   that release. Check the site before moving any publishing workflow.
2. The publishers move their pins of the action. The skill of the channel
   rewrites the areas of `cd.hub.yml` and the blocks of `AGENTS.md` when the
   form changed; a plain bump is a pull request of Dependabot in the project.
   For the changelog, the skill of changelog-action keeps its link region
   and its one announcement region (`# hub:publish:changelog v1` in
   `cd.hub.yml` or `# hub:announce:changelog v1` in the release workflow)
   in place without creating a duplicate publisher.
3. A card changes only with the next publication of its project. To publish
   again without a release, the project runs its `Hubs` workflow
   (`cd.hub.yml`) by hand; an empty tag means its latest stable release.

The survey lists the cards each version of an action wrote. A derived card
stays as `describe` wrote it until its project publishes for the first time.

## A new optional field

1. Hugs reads it and is released.
2. The showcases pin that Hugs, and the check of the channel that knows it.
3. The action writes it and is released.
4. The publishers move to that action.

A showcase that a writer reaches before its reader refuses the record: the
survey names it as records written by a newer action than the showcase
checks with. Move the showcase first; the publication runs again.

## A new number of the contract

1. Hugs adds the step from the number before in `hub/contract.mjs`, so it
   reads both, and is released.
2. Each showcase pins it, then raises `schema` of its `hugs.json`.
3. The actions write the new number. Each refuses a showcase whose `schema`
   is lower: `the showcase accepts contract N, and this action writes
   contract M`.
4. The publishers move and publish again. A record of the number before is
   read with a warning that names it, until its project publishes again.

## What never happens

- A tag never moves, of Hugs, of an action, or of a showcase. A wrong
  release is followed by the next one.
- An action never checks the showcases that take its records: its own CI
  holds it to the contract with fixtures, and when a new version reaches a
  showcase, the red CI of that showcase is the signal.
- A red `main` is fixed forward: undo the bump in a commit, or fix the data.
  No force-push and no side branch around it.
