// The type install: a showcase of installers. The card
// catalog/<name>/index.json lies next to install.sh, the installer, and
// icon.svg when the card names it; history/<name>/<tag>.json is the file of
// a version, next to the saved installers of earlier layouts.
//
//   cue vet -c -d '#InstallRecord'  schema/*.cue catalog/<name>/index.json
//   cue vet -c -d '#InstallVersion' schema/*.cue history/<name>/<tag>.json
package hugs

import (
	"list"
	"strings"
)

#InstallTag: =~"^v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"

// kebab-case
#InstallName: =~"^[a-z0-9]+(-[a-z0-9]+)*$" & strings.MaxRunes(64)

// os/arch, sorted, at least one.
#InstallPlatforms: [...=~"^[a-z0-9]+/[a-z0-9]+$"] & list.MinItems(1) & list.UniqueItems() & list.IsSorted(list.Ascending)

#InstallBinary: =~"^[A-Za-z0-9._+-]+$" & !="." & !=".."

// The card: the core, published, with the facts of the installer.
#InstallRecord: {
	#Core...
	type!:    "install"
	profile!: "published"
	// The showcases a release of install links to: a script, a Homebrew package,
	// a Go module, agent skills and the announcement of the same release.
	neighbors!: [...(#InstallRef | #BrewRef | #VanityRef | #SkillsRef | #ChangelogRef)]
	tag!:       #InstallTag
	// The installer downloads assets of the GitHub release: a card without
	// one is not written.
	published_at!: #Time
	links!: release!: #URL
	project!: name!:  #InstallName
	// The icon of the project, next to the card.
	icon!: "icon.svg" | null
	// The oldest release the installer is said to install, never later than
	// tag.
	since!: #InstallTag
	// The platforms the release has an archive for, os/arch, sorted.
	platforms!: #InstallPlatforms
	// The commands the installer puts into the installation directory, sorted.
	binaries!: [...#InstallBinary] & list.MinItems(1) & list.UniqueItems() & list.IsSorted(list.Ascending)
	// The algorithm the installer verifies every download with.
	checksum!: "sha256" | "sha512"
	// The layout of the release: the sha256 of its installation model with
	// the version taken out, in canonical JSON.
	layout!: =~"^[0-9a-f]{64}$"
	// The installer, next to the card.
	script!: "install.sh"
	// The command that prints the installed version: one of binaries, then
	// plain arguments; null when there is none.
	version_command!: (=~"^[A-Za-z0-9._+-]+( [A-Za-z0-9._+=:/@-]+)*$" & strings.MaxRunes(128)) | null
	if version_command != null {
		// the command is one of binaries
		_command: list.Contains(binaries, strings.Split(version_command, " ")[0]) & true
	}

	// One line the showcase shows by the command.
	notice!: #Line & strings.MaxRunes(200) | null
}

// The file of one version: which release the showcase had, on which
// platforms, and which installer installs it.
#InstallVersion: {
	schema!: 1
	type!:   "install"
	// published: written by publish of this tag; derived: written by the
	// initial filling of the history.
	profile!: #Profile
	// Whose release; the card's.
	repository_id!: int & >0
	tag!:           #InstallTag
	sha!:           #SHA
	published_at!:  #Time
	// When the version came into the showcase; null when nobody knows.
	listed_at!: #Time | null
	slogan!:    #Slogan | null
	links!: {
		release!: #URL
	}
	// The release note the publication passed; null without one.
	notes!:      #Notes | null
	written_by!: #WrittenBy
	// The platforms of the version, os/arch, sorted.
	platforms!: #InstallPlatforms
	// The layout of the version, as in the card.
	layout!: =~"^[0-9a-f]{64}$"
	// The installer of the layout, from the root of the showcase: the
	// current one, catalog/<name>/install.sh, or the saved installer of an
	// earlier layout, history/<name>/install.<layout>.sh.
	installer!: =~"^catalog/[a-z0-9]+(-[a-z0-9]+)*/install\\.sh$" | =~"^history/[a-z0-9]+(-[a-z0-9]+)*/install\\.[0-9a-f]{64}\\.sh$"
}

// The link to an install channel.
#InstallRef: {
	#RefCore...
	type!: "install"
	name!: #InstallName
	// The oldest release the installer is said to install; null when the
	// publisher passed none.
	since!: #InstallTag | null
	// The platforms of the release, os/arch, sorted.
	platforms!: #InstallPlatforms
}
