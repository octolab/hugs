# Deploy a family

A family is a set of showcases, one per type it needs, and the site of
their front doors. Each step below is done once; the survey shows what is
done.

The commands that touch GitHub are for the owner, run under their own `gh`
with their OK. The agent prepares files and prints commands.

## 1. The organization

Keep every showcase in an organization. The gates are organization
variables, and the commands the actions print write those. A showcase of a
personal account has none: install, brew, vanity and changelog read only
the variables of an organization and refuse every `publish` into it, `the
organization variables are not readable (404)`. skills-action reads a
variable `PUB_SKILLS` of the showcase repository first, so a personal
skills showcase can admit its publishers there, by hand; without it, skills
says `PUB_SKILLS: the hub has no such variable`.

Choose a host for each showcase and one for the site of the family, for
example `install.example.org`, `brew.example.org`, `go.example.org`,
`skills.example.org`, `changelog.example.org` and `hugs.example.org`. The
host of vanity is the start of every import path it serves: choose it for
good.

## 2. The GitHub App

One App writes into all showcases of the family:

- repository permissions Contents: write and Variables: read; nothing else;
- installed on the showcase repositories alone;
- its client id and private key available to the publishers as organization
  secrets (OctoLab names them `OCTOLAB_RELEASER_CLIENT_ID` and
  `OCTOLAB_RELEASER_KEY`).

A publisher mints a token for one showcase, without `permission-*` inputs:
the token takes every permission of the installation, which reading the gate
needs. A push with the token of an App starts the workflows of the
showcase, so its site follows each publication.

## 3. A repository per type

Name the tap `homebrew-<name>`, so `brew tap <owner>/<name>` finds it. Then
write the starter with the commit of a release of Hugs, v0.2.0 or later:

```sh
git ls-remote https://github.com/octolab/hugs 'refs/tags/vX.Y.Z^{}'
node <this skill>/scripts/showcase.mjs --type <type> --site https://<host> --hugs <sha> --tag vX.Y.Z --write <dir>
```

Skills adds `--marketplace <name>`, and `--owner <name>` for the owner in
the header of `.claude-plugin/marketplace.json`.

The starter is a showcase with no records, and `check` passes it. It holds:

- `hugs.json`, and an empty `ownership.yml`: the actions refuse a showcase
  without it, and the first publication of each name claims it there;
- `.github/workflows/ci.yml`: every pin by its commit, one version of Hugs,
  the check of the channel (step 4), the check of Hugs, for skills the name
  of the marketplace, one version of skills-action and `discovery`;
- `.github/workflows/cd.docs.yml`: on a push to `main`, a read-only job that
  checks out the commit of the event, fixes it as an output and runs the
  check of the channel; then the build of that commit, after the check of
  Hugs, with a manifest; then the deploy to Pages, with the guard of Hugs,
  given that commit, as the last step before `actions/deploy-pages`. The run
  notes its start before it reads its commit, names the artifact after its
  attempt, and waits in one concurrency group that cancels nothing,
  `queue: max`;
- `.github/actionlint.yaml`, since actionlint does not know `queue` yet;
- `.github/dependabot.yml`, `.gitignore` and a README; for changelog also
  `package.json` and `package-lock.json`, which pin its check.

The README of each starter says what its first publication must be (step
4).

Settings of each repository, by hand; no app applies them from a file:

- Settings → Pages: Source **GitHub Actions**, the custom domain, Enforce
  HTTPS; a DNS record `CNAME <host> → <owner>.github.io`. The environment
  `github-pages` deploys from `main` only.
- Settings → Actions: require actions to be pinned to a full-length commit
  SHA.
- A branch ruleset for `main`: restrict deletions and block force pushes.
  No required reviews: a publication commits there with the token of the
  App. OctoLab also requires linear history and signed commits, and lets
  the repository admin bypass.
- brew, vanity and skills: a tag ruleset "release tags" on `refs/tags/*--v*`,
  active, with Restrict updates and Restrict deletions, so creation stays
  open to the publications and no tag of a version moves.

## 4. The check of the channel

Hugs checks the contract. The action of each type checks what the contract
cannot see, `ownership.yml` among it: every record of a name agrees with
the line of that name. The starter runs it before Hugs in `ci.yml` and in
the first job of `cd.docs.yml`, pinned by the commit of a release of the
action, as the OctoLab showcases run it:

| Type | The check | Pin |
| --- | --- | --- |
| install | `npx -y github:octomation/install-action#<sha> check --root . # vX.Y.Z` with `GH_TOKEN: ${{ github.token }}` | by hand |
| brew | `node .brew-action/scripts/catalog-check.mjs .` after a checkout of octomation/brew-action at `ref: <sha> # vX.Y.Z` into `.brew-action` | by hand |
| vanity | `npx --yes github:octomation/vanity-action#<sha> vet . # vX.Y.Z` | by hand |
| skills | `uses: octomation/skills-action@<sha> # vX.Y.Z` with `command: vet` and `mode: transition`, after a checkout with `fetch-depth: 0` for the tags, and the name of the marketplace held to `hugs.json`; in CI also `command: discovery` on a listing of the skills CLI | Dependabot |
| changelog | `changelog-action` in `package.json` as `github:octomation/changelog-action#<sha>`, then `npm ci` and `npm run check` | Dependabot (npm) |

No check of a showcase reads its gate: who may publish is decided when the
action writes. The README of each action and its documentation site carry
the exact step. The starter of skills runs `vet` in `mode: transition`, as
the OctoLab showcase does: a tag of a published version that is not in the
checkout yet is a warning there, since a publication sets its tag right
after its commit and a delivery may read `main` in between. The switch to
`strict` is in [owner.md](owner.md#switch-to-strict).

install, brew and skills pass an empty showcase, and their first
publication needs nothing before it. Two types need their first record in
a given order:

- **vanity**: vanity-action refuses a catalog without its root module,
  `modules/<host>.json`, and a submodule published first fails its check.
  The first publication is the module whose path is the host itself, from
  the repository that holds it; the others follow. Until `modules/` exists
  the starter skips the check of the catalog; an empty folder or a
  `.gitkeep` does not stand for the root module.
- **changelog**: Hugs builds no changelog without an announcement, and
  changelog-action refuses a showcase without `history/`. The first
  announcement, a release of an admitted publisher or one written by hand
  (`written_by: "manual"`, with the line of its name in `ownership.yml`),
  starts the site. Until `history/` exists the starter checks the contract
  only, and `cd.docs.yml` builds and deploys nothing.

## 5. family.json and its lock

Write `family.json` in a repository the family owns (OctoLab keeps its own
in octolab/hugs):

```json
{ "schema": 1, "name": "Example", "site": "https://hugs.example.org", "showcases": ["example/install", "example/homebrew-tap", "example/vanity", "example/skills", "example/changelog"] }
```

Then take the lock, from a checkout of octolab/hugs. Before the starters
are pushed, GitHub has no `hugs.json` of them: name every local starter with
`--from`. Once they are pushed, `lock` reads each `hugs.json` from GitHub at
`HEAD` for any showcase `--from` does not name.

```sh
node hub/hugs.mjs lock --family <dir>/family.json \
  --from example/install=../install --from example/homebrew-tap=../homebrew-tap --from …
node hub/hugs.mjs lock --family <dir>/family.json                       # after the push
```

It writes `family.lock.json` next to `family.json`, only when it passes
`#Lock`. Take it again whenever a `hugs.json` of the family changes.

## 6. A family other than OctoLab

The action of Hugs builds with the lock of OctoLab it carries, and has no
input for another one. A showcase that is not in that lock builds without
the bar of the family and without neighbours: no error. `build` of
`hub/hugs.mjs` takes another lock as `--family <lock>`: a family that wants
its neighbours drawn builds from a checkout of octolab/hugs at the commit
its workflows pin, and keeps `check` and `guard` on the action:

```sh
node "$HUGS/hub/hugs.mjs" build --root . --repository <owner/repo> --out _site --family family.lock.json
```

Copy `family.json` next to the lock: the build takes the name and the site
of the family from it, for the bar of the family and the links to its front
doors. Copy both again into every showcase when they change; the starter's
`cd.docs.yml` delivers on a change of either.

## 7. The site of the family

The front doors are built from checkouts of all showcases, with
`family.json` next to the lock:

```sh
node hub/hugs.mjs site --out dist --family <dir>/family.lock.json \
  --from example/install=family/example/install --from example/skills=family/example/skills …
```

`.github/workflows/pages.yml` of octolab/hugs is a working example: it
clones each showcase of `family.json` at its default branch, builds and
deploys to Pages by hand, behind the same guard. `GH_TOKEN=<token> node
hub/take.mjs --family <dir>/family.json --from …` reads the facts of the
repositories into `family.facts.json` next to the lock.

## 8. The gates and the publishers

Each publisher is connected by the skill of its channel; hand over with the
showcase the user named. The first `publish` of a repository the gate does
not admit is refused, with the command for an owner of the organization: it
adds the pair `{"<repository id>": "owner/repo"}` to `PUB_<TYPE>`, or
creates the variable shared with the showcase alone when there is none. The
commands are in [owner.md](owner.md#admit-a-publisher). The names need
nothing: the first publication of each claims it in `ownership.yml`.

## 9. Check

```sh
node <this skill>/scripts/survey.mjs --family <dir>/family.json
```

Every showcase should hold `ownership.yml`, guard its deploy, pin one
version of Hugs, agree with the lock, and list its cards as their
publishers wrote them.
