# The operations of an owner

An owner of a showcase, or of the organization that holds it, does these by
hand. The agent prepares the change and prints each command; the owner runs
it under their own `gh`, one owner at a time.

## Admit a publisher

A gate `PUB_<TYPE>` is the register of publishers of its showcase,
`{"<repository id>": "owner/repo"}`: being a key admits a repository, once,
whatever names it publishes. `publish` refuses a repository whose id is not
a key, and its message carries the command for an owner of the
organization. Writing variables of an organization needs `admin:org`.

Every action prints a command of the same shape: it reads the variable,
checks its form, adds the pair, writes it back with `PATCH` (which keeps the
repositories it is shared with) and reads it again. For `acme/tool` in
`PUB_INSTALL` of `acme`, as install-action prints it:

```sh
id="$(gh api repos/acme/tool -q .id)" \
  && v="$(gh variable get PUB_INSTALL --org acme)" \
  && v="$(printf '%s' "$v" | jq -ce --arg id "$id" --arg r acme/tool 'if type=="object" and all(keys[]; test("^[1-9][0-9]*$")) and all(.[]; type=="string") then . + {($id): $r} else error("PUB_INSTALL is not in the form {\"<repository id>\": \"owner/repo\"}") end')" \
  && gh api -X PATCH orgs/acme/actions/variables/PUB_INSTALL -f value="$v" \
  && gh variable get PUB_INSTALL --org acme | jq -e --arg id "$id" '.[$id] != null'
```

The filter checks the form of the gate before it writes: an object whose
keys are positive integers and whose values are strings. It refuses a gate
of the earlier form, name to id (`{"tool": 123}`): rewrite such a gate
first. It does not check that a value is `owner/repo`: `{"7": "broken"}`
passes it, the pair is added, and the next `publish` refuses the gate:
fix the value by hand. Each step runs only when the one
before succeeded, so an empty read never overwrites the gate. Run the
command the refusal prints, not one written by hand.

- The first publisher creates the variable, shared with the showcase alone.
  When the organization has the variable but does not share it with the
  showcase, install, brew and changelog also print the command that shares
  it; vanity prints the one that creates it. Sharing
  fails with 409 when the variable is shared with all repositories: switch
  its access to selected repositories first.
- skills says `PUB_SKILLS: <owner/repo> (<id>) is not admitted to publish`,
  or `the hub has no such variable`, with one command that adds the pair or
  creates the variable shared with the showcase alone. That command writes
  the organization variable, and skills-action reads a repository variable
  `PUB_SKILLS` of the showcase first, whole: check
  `gh variable list --repo <showcase>` before running it. With a repository
  variable there, delete it so the organization one counts, or add the pair
  to it with the same filter, `gh variable get PUB_SKILLS --repo <showcase>`
  and `gh variable set PUB_SKILLS --repo <showcase> --body "$v"`; otherwise
  the command succeeds and the refusal stays.
- A gate admits under an old `owner/repo` after a rename: the id decides,
  the value only names the repository for the reader. The same command
  updates it.
- Change a gate only while no publication of it runs. GitHub has no
  conditional write of a variable.

Then rerun the refused job: `gh run rerun <run-id> --failed`.

Removing a key stops every name of that repository in that showcase, not
one of them; the names stay held in `ownership.yml`.

## Reserve, move or free a name

`ownership.yml` of the showcase holds its names, one line per name,
`<name>: {"<repository id>": "owner/repo"}`, sorted bytewise, no comments,
blank lines or indentation, LF and a final newline. Its maintainers edit it
in ordinary commits:

- reserve a name for a repository that has not published yet: add its line;
- move a name to another repository: change the id of its line, in the
  same commit as the records the new repository takes over, or after the old
  records are gone; the check of the action refuses a record whose
  repository is not the id of its line;
- free a name: remove its line, a commit of its own, once no record of the
  name is left.

The repository id comes from `gh api repos/<owner/repo> -q .id`. A
publication rewrites a stale `owner/repo` of its own line by itself.

## Transfer a repository

A repository keeps its numeric GitHub `repository_id` across organization
transfers and renames. Every layer of the family treats `repository_id` as
the canonical identity:

- **Gates (`PUB_<TYPE>`)** admit by `repository_id`; updating the value to
  the new `owner/repo` clears the stale-label warning (using the same
  registration command above).
- **`ownership.yml`** binds names by `repository_id`; the next publication
  of each channel rewrites the readable `owner/repo` label automatically.
- **Family passports and facts (`hub/passport.mjs`, `hub/take.mjs`)** group
  channels and resolve repository facts by `repository_id`, so showcases do
  not need to be migrated in lockstep: a newer channel supplies the current
  `owner/repo` while older channels converge on their next release (with a
  warning naming the drift).
- **Historical records** (version files and changelog announcements) stay
  untouched. Keep the old `owner/repo` unoccupied until every channel has
  shipped a release from the new location so GitHub's redirects stay intact
  for frozen artifacts (`Formula/*.rb`, `modules/*.json`, `provenance.json`,
  and saved installers).

## Take the lock and release Hugs

The lock follows `hugs.json` of every showcase. Take it again when one of
them changes (`site`, `marketplace`), or when `family.json` changes:

```sh
node hub/hugs.mjs lock                                    # family.json of this checkout, each hugs.json at HEAD on GitHub
node hub/hugs.mjs lock --from octolab/skills=../skills    # a showcase from a checkout, before its change is pushed
```

Then release Hugs, so every showcase builds with the new lock. A tag is set
on a change of `hub/`, `kit/`, `schema/`, `skills/`, `action.yml` or of the
lock:

1. The note `docs/content/changelog/vX.Y.Z.md`: the heading
   `# vX.Y.Z — Slogan.`, then what changed, for a maker.
2. The skill follows the tag: `metadata.version` of
   `skills/hugs-it/SKILL.md` is `X.Y.Z`, and `tool-version-range` still
   holds it. The tests hold the version to the newest note.
3. The tests: `nice node --test --test-concurrency=2 'hub/*.test.mjs' 'schema/*.test.mjs'`.
4. The maintainer tags `main`, signed and annotated:
   `git tag -s vX.Y.Z -F <message>`, and pushes the tag.
5. `cd.yml` tests the tagged commit, checks the note, publishes an immutable
   release, and its job `hub` calls `cd.hub.yml` to publish the skill to the
   skills showcase and announce the release in the changelogs.
6. Each showcase moves its pin: [upgrade.md](upgrade.md).

The agent writes the note and the lock; the maintainer commits and tags.

## Switch to strict

`vet` of skills-action has two modes. `transition` accepts, under a derived
card, the `plugin.json` and the marketplace entry an old action wrote, as
warnings, a tool without a card, and a tag of a published version not in
the checkout yet. `strict` accepts the rule only. The OctoLab showcase and
the starter run `transition`.

1. Every derived card has published with the current skills-action: the
   survey lists none, or `vet` in transition prints no warning.
2. Check it locally: `npx --yes github:octomation/skills-action#<sha> vet . --mode strict`,
   at the commit the workflows pin.
3. One commit sets `mode: strict` in `.github/actions/reader/action.yml`.

Under `strict` a delivery that reads `main` between the commit of a
publication and its tag `<tool>--vX.Y.Z` is refused when the checkout holds
other tags `<tool>--v*`, and the site keeps its last deployment. With no
such tag at all, as before the first publication sets one, `vet` checks no
tag in either mode and says so in a warning; the delivery workflow starts on a push to `main` only, so a
run of it by hand delivers the publication once the tag is there.

## Change a domain

A record holds no address of its showcase, so no card changes. Change
together, in the showcase:

1. Settings → Pages → Custom domain, and the DNS record.
2. `site` of `hugs.json`, and wherever the showcase keeps its domain for its
   own checks, if it has any (install, the tap, vanity and skills of
   OctoLab: `pages.cname` of `.github/settings.json`; the changelog and the
   starter keep it nowhere else).
3. Rebuild: run the delivery workflow of the showcase by hand, the one that
   deploys to Pages; read `.github/workflows/` for its name. Among the
   OctoLab showcases it is `cd.scripts.yml` in install, `cd.docs.yml` in
   the tap and in skills, `cd.urls.yml` in vanity and `pages.yml` in the
   changelog; the starter names it `cd.docs.yml`.
4. Take the lock again and release Hugs: the other showcases learn the new
   address from the lock.

The host of a vanity showcase is the start of every import path it serves:
a new host is a new path for every module, not a new domain.

## Change the members of a family

Add or remove a repository in `family.json`, take the lock, release Hugs.
A link to a showcase that left the lock is no longer drawn, with a warning,
until its projects publish again without that channel.

## Revoke a project

install, brew, vanity and skills: the skill of the channel has the script
`revoke.mjs`, for an owner of the showcase. It removes the card and the
history in one commit, after the check of the showcase. It does not touch
the gate: it prints the command that removes the repository from
`PUB_<TYPE>`, which stops every name of that repository, and the owner
decides on it apart. The line of the name in `ownership.yml` stays: the name
stays held until a maintainer removes the line. Hand over to the skill.

A changelog has no revoke: a name keeps its announcements for good. To end
a publisher, the owner removes its repository from `PUB_CHANGELOG`; its
announcements and its line in `ownership.yml` stay. To take a project over,
the owner writes the next announcements by hand (`written_by: "manual"`),
and the check of the showcase still holds them to the repository of the
line.
