# Read a refusal

Every refusal names its file or input and its reason, and most name the
fix. The first error stops the run, and the site keeps its last
deployment. What to run after the fix depends on what was refused:

- **A publication** (`publish` of an action): rerun the failed job,
  `gh run rerun <run-id> --failed`, once the gate, the App or the showcase
  is fixed. A publication may have committed its record before a later step
  failed: skills-action, for one, commits before it sets the tag
  `<tool>--vX.Y.Z`, and the rerun finds the record on `main` and sets the
  missing tag. Never undo such a commit by hand.
- **A fix of a workflow file**: a re-run runs the workflow of the run's own
  commit, so it never sees the fix. Push the fix, or dispatch the workflow
  on the branch that has it.
- **A deploy refused by the guard, or a deploy job that failed**: re-run all
  jobs, `gh run rerun <run-id>`, never the failed jobs alone: the guard
  refuses the artifact of an earlier attempt. Most refusals of the guard
  need no re-run at all (below).

Below, a message is quoted by the words it always carries; `<…>` stands for
a value. The exact wording differs a little from action to action. The
documentation of each action lists every message of its own:
`https://<action>.octolab.org/troubleshooting/` for install-action,
brew-action, vanity-action and changelog-action, and
<https://skills-action.octolab.org/publish/> for skills-action.

Who fixes it:

- **project**: the maintainer of the project, through the skill of its channel;
- **owner**: the owner of the showcase, or of its organization;
- **maintainer**: a maintainer of the showcase, for `ownership.yml`;
- **App**: the owner of the GitHub App and of its installation;
- **Hugs**, **action**: their maintainers.

## In the run of a publisher

### Green, but nothing was published

| Message | Cause | Who |
| --- | --- | --- |
| `<SECRET> … are not available to this repository` | the App credentials are not secrets of the project | owner: make the organization secrets available to it |
| `is a prerelease`, `decision: skip` | a tag `vX.Y.Z-…` or a release marked a prerelease or a draft | nobody: the stable release will publish |
| `decision: unchanged` | the record is the same as the one in the showcase | nobody |

### The showcase

| Message | Cause | Who |
| --- | --- | --- |
| `<showcase> has no hugs.json` | the repository is not a showcase of Hugs yet, or `catalog-repository` names another repository | owner: add `hugs.json`; or project: fix the input |
| `hugs.json: not JSON`, `is not a JSON object`, `names no contract number` | a broken `hugs.json` | owner |
| `is of the type "<t>"`, `is a showcase of type <t>, not <u>` | `catalog-repository` names a showcase of another channel | project |
| `accepts contract <n>, and this action writes contract <m>` | the action is newer than the showcase | owner: move the showcase to a Hugs of contract `<m>` first; until then the project keeps its pin |

### The gate

A gate `PUB_<TYPE>` admits publishers by repository id,
`{"<repository id>": "owner/repo"}`, and holds no names. install, brew,
vanity and changelog read it from the organization variables shared with
the showcase:

| Message | Cause | Who |
| --- | --- | --- |
| `<showcase> does not admit <owner/repo> (repository <id>). The owner admits it: <command>` | the id of the repository is not a key of `PUB_<TYPE>` | owner: run the command ([owner.md](owner.md#admit-a-publisher)) |
| `has no PUB_<TYPE> shared with it, so it admits no` publisher | the variable does not exist, or is not shared with the showcase | owner: the command it prints; install, brew and changelog print two, to share or to create, vanity one, to create |
| `PUB_<TYPE> is not valid JSON`, `not a JSON object`, `a key is not a repository id`, `is not in the form`, `is not of the form` | a broken variable, or one of the earlier form, name to id; its value is never printed | owner: `gh variable get PUB_<TYPE> --org <org>`, then rewrite it as `{"<repository id>": "owner/repo"}` |
| `cannot read the organization variables shared with it (403)` | the App lacks Variables: read, the mint step narrows the token with `permission-*`, or a rate limit | App: add the permission, the owner accepts it on the installation; project: drop `permission-*`; or wait |
| `are not readable (404)` | a personal account, the App not installed on the showcase, or a token minted for another repository | owner, App |
| `could not be read (<status>)` | the API failed | nobody: rerun |

A gate that admits the id under an old `owner/repo` is a notice, never a
refusal: the id decides.

skills-action reads a repository variable `PUB_SKILLS` of the showcase
first, then the organization variable shared with it. A repository variable
shadows the organization one whole: the command a refusal prints writes the
organization variable, and the refusal stays. Before running it, look for
one: `gh variable list --repo <showcase>` (a repository variable), and
either delete it, so the organization variable counts, or add the pair to
it instead:

| Message | Cause | Who |
| --- | --- | --- |
| `PUB_SKILLS: <owner/repo> (<id>) is not admitted to publish` | the id is not a key of the variable skills-action reads | owner: check for a repository variable first (above), then run the command it prints |
| `PUB_SKILLS: the hub has no such variable` | no variable shared with the showcase, or a token that sees none: the App is not installed on the showcase | owner: share it or create it with the command it prints; App: install it |
| `PUB_SKILLS is not in the form {"<repository id>": "owner/repo"}` | a broken variable, or one of the earlier form | owner |

### The names

The names of a showcase are in its `ownership.yml`; the first publication
of a name claims it there, in the commit of its record:

| Message | Cause | Who |
| --- | --- | --- |
| `<name> is held by <owner/repo> (repository <id>) in ownership.yml; choose another name, or a maintainer moves the line` | the name belongs to another repository | project: another name; maintainer: move the line when the name is to change hands ([owner.md](owner.md#reserve-move-or-free-a-name)) |
| `ownership.yml is missing; every showcase holds its names in it` | a showcase without the file | owner: add it, empty for no names |
| `ownership.yml: …`, a line, its order or its end | a hand edit that breaks the form | maintainer |
| `<name> has records but no line in ownership.yml`, `holds records of <name>, and ownership.yml has no line`, `holds announcements of another repository` | records of a name without its line, or of another repository than the line gives | maintainer: add or fix the line, by the records, or remove the records |

### The tag, the release and the skill

| Message | Cause | Who |
| --- | --- | --- |
| `lightweight tag; release tags must be annotated and signed` | `git tag vX.Y.Z` without `-s` | project: a new signed tag; a tag never moves |
| `tag signature is not verified` | GitHub does not know the key that signed it | project: add the signing key to GitHub and rerun, or tag the next version |
| `metadata.version <v> does not match <tag>` (skills) | `SKILL.md` names another version than the tag | project |
| `already exists with different content … a published release is frozen` (skills) | the same version with other files | project: ship a new version |
| `does not pass #<Definition>` | a field of the record in a wrong form | project: the field comes from the repository, its README or its release; the skill of the channel shows which |

### The links

| Message | Cause | Who |
| --- | --- | --- |
| `links: not JSON`, `not a JSON array` | the job `links` of `cd.hub.yml` is of an older skeleton, or a link step of another channel is of an older action | project: run the skill of that channel again |
| `a link of no form of the contract` | a link step of another channel is of an action of another contract | project: move that channel's action |
| `a second link of type <t> to <showcase>` | two channels publish into one showcase of one type | project: one link per showcase and type |
| `Unexpected input(s) 'catalog-url'`, `catalog-repository is required` | the areas of `cd.hub.yml` are older than the action, a bump of Dependabot included | project: run the skill of the channel again on that branch |

## In the run of a showcase

### The check of Hugs

`check` reads the showcase in steps and names the step's file:

| Message | Cause | Who |
| --- | --- | --- |
| `hugs.json: is missing` | no `hugs.json` at the root | owner |
| `hugs.json: does not pass #Showcase` | a field missing or of a wrong form; `marketplace` on a type other than skills; a field newer than this Hugs | owner: fix it, or move the pin of Hugs first |
| `data of the earlier contract; publish it again with an action of contract 1` | `cards/`, `changelog/`, `hub.json` or `catalog.json`, or a record with `link` or `publisher` | project: publish again with the current action; owner: remove what no project will write again |
| `does not pass #<Definition> of contract 1` | a record a writer of another form wrote, or a hand edit | project or owner, by who wrote it (`written_by`) |
| `is of contract <n>, and this Hugs reads contract <m>: Hugs is older` | a record of a newer contract than the pin of Hugs | owner: move the pin of Hugs |
| `with no way from <n>: publish it again` | a record of a contract this Hugs no longer reads | project: publish again |
| `names the <field> <file>, and … is not there`, `is not a PNG` | a picture, a script or an installer the record names is missing | the writer of the record: publish again |
| `is at <tag>, and history/<name>/<tag>.json is not there`, `names <sha>` | the card and the file of its version disagree | the writer: publish again; never edit one of them alone |
| `a repository has one card` | two cards of one repository outside install | owner: remove the stale card |
| `would take <path>, a path the site … writes for itself`, `not under the host of` | a card at a reserved path; a module of another host in vanity | project: another name; owner |

A warning does not stop the check: `is of contract <n>, read as contract
<m>` (publish again), `links to <showcase>, which is not in the lock` (take
the lock, or the project drops the channel), `history/<name>/` without its
card (owner: remove it or publish again).

### The build of Hugs

| Message | Cause | Who |
| --- | --- | --- |
| `the build does not agree with itself` | a page, its twin and its record disagree | Hugs: report it with the showcase and the commit |
| a maker's text that addresses an agent or carries markup | the description, the slogan or the note of a project | project: change the text, publish again |
| an icon that is not an SVG picture, or carries a script | `docs/public/icon.svg` of the project | project |
| `the build will not write into <out>` | `--out` inside an input of the showcase, or one whose emptying would remove it | whoever runs the build |

### The check of the channel

The check of the action of the type runs before Hugs in the showcase: the
layout of its inventory, `ownership.yml` and the agreement of every record
with the line of its name, and what the contract cannot see. No check of a
showcase reads its gate. In skills, `vet` in `transition` warns of a
derived card under an old plugin and of a tool without a card; `strict`
refuses them.

### The guard of the deploy

`command: guard` of Hugs runs as the last step before
`actions/deploy-pages`. A refusal is red, says `refusing to deploy it` or
names the rule, and the site stays as it is. The way out it names is a run
of the delivery workflow on the default branch, which builds its head.

| Message | Cause | Who |
| --- | --- | --- |
| `is not the commit of this run's event` | the workflow built, or passed as `sha`, another commit than the one of its event, which deploy-pages records | owner: the first job checks out the commit of the event, fixes it as an output (`git rev-parse HEAD`), the build checks out that output, and the guard gets the same one as `sha`, as `cd.docs.yml` of the starter and the install and skills showcases do. Never change `sha` of the guard alone: the artifact would still hold the other commit |
| `The site was built in attempt <n> of this run, and this is attempt <m>` | a re-run of the deploy job alone, or of the failed jobs | nobody: re-run all jobs |
| `A deployment of <sha> was created at <time>, after this run started …, and is live` | a newer run deployed while this one waited | nobody: the newer site stays |
| `is not on <branch>` | a commit of another branch, or one a rewrite left behind | nobody; or a run on the default branch |
| `is behind`, `diverged from`, `cannot be compared with` … `refusing to roll the site back`, `refusing to deploy it` | an older run, or one a newer run overtook in the queue | nobody: the newer site stays |
| `--started is required`, `--attempt is required` | the workflow does not pass `started` or `attempt` to the guard | owner: the form of [upgrade.md](upgrade.md#from-v01x-to-v020) |
| `--started <value>: not a UTC time, YYYY-MM-DDTHH:MM:SSZ`, `--attempt <value>: not the number of an attempt of the run`, `--sha <value>: not the 40 hex digits of a commit` | a value of another form, such as an output of another job's name | owner: the outputs the build passes on |
| `the deployments are read from the GitHub API: set GH_TOKEN` | the input `token` is empty | owner: leave `token` at its default |
| `GitHub answered <status> to …: the guard cannot tell what is live` | the token lacks `deployments: read` or `contents: read`, or the API failed | owner: the permissions of the deploy job; or rerun |

A warning that `<sha> replaces <commit>` is no refusal: the default branch
was rewound or rewritten, and its head goes live.

### Pages

Some OctoLab showcases check their Pages before they deploy: install, the
tap and skills run `Check the Pages domain` and `Check the Pages settings`,
vanity runs `Check the Pages settings`, and the changelog runs neither.
They fail when Settings → Pages, the `site` of `hugs.json` and the domain
the showcase declares in `.github/settings.json` disagree, or Enforce HTTPS
is off; the starter has no such check. The owner aligns them ([owner.md](owner.md#change-a-domain)).

## In the run of Hugs

`cd.yml` of octolab/hugs refuses a tag that is not `vX.Y.Z`, a lightweight
or unverified tag, a tagged commit not on `main`, and a release note that
changelog-action would refuse. The maintainer of Hugs fixes the note and
tags the next version; a released tag is immutable.

After the release, its job `hub` calls `cd.hub.yml`, which publishes the
skill `skills/hugs-it/` to the skills showcase with skills-action as the
plugin `hugs-it` and announces the release in the changelogs; the job
`hub-check` of `pages.yml` runs `check` of skills-action on every push to
`main` and pull request that changes the paths of `pages.yml`: the skill,
the code of Hugs, `README.md`, the lock of the family or a workflow.
`cd.yml` runs the same check at the tag before the release. Both checks run
offline with zero network calls from `event-file: ${{ github.event_path }}`
and take no showcase or token: they check the skill itself, its
frontmatter, its links and the repository metadata from the event payload,
leaving the gate and `ownership.yml` to publication. Only the check of
`cd.yml` is given the tag, so only it holds `metadata.version` to the tag.
Only the publication checks the right to publish: that octolab/hugs is
admitted in `PUB_SKILLS` and that the name `hugs-it` is free or held by
octolab/hugs in `ownership.yml` of the showcase. A green check before the
release does not prove that right, and a publication refused for it comes
after the release. A failed publication leaves the release as it is: rerun
the job, or run `Hubs` by hand with the tag.
