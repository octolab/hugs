// The type brew: a Homebrew tap. The card catalog/<name>/index.json lies
// next to its picture and its icon; the package file is Formula/<name>.rb
// or Casks/<name>.rb; history/<name>/<tag>.json is the file of a version
// the tap has held.
//
//   cue vet -c -d '#BrewRecord'  schema/*.cue catalog/<name>/index.json
//   cue vet -c -d '#BrewVersion' schema/*.cue history/<name>/<tag>.json
package hugs

import (
	"list"
	"strings"
)

// v<version> of the package file, a pre-release allowed.
#BrewTag: =~"^v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?$"

// A stable release.
#BrewStable: =~"^v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"

// The package's name in the tap: Formula/<name>.rb or Casks/<name>.rb.
#BrewName: =~"^[a-z0-9]+(-[a-z0-9]+)*$" & strings.MaxRunes(100)

#BrewPackage: "formula" | "cask"

// The name of a command or an app, no path.
#BrewBinary: =~"^[A-Za-z0-9._+-]+$" & !="." & !=".."
#BrewApp:    #Line & strings.MaxRunes(256) & !~"/"

// The card: the core with the facts of the package file.
#BrewRecord: {
	#Core...
	type!: "brew"
	// The showcases a release of brew links to: a script, a Homebrew package,
	// a Go module, agent skills and the announcement of the same release.
	neighbors!: [...(#InstallRef | #BrewRef | #VanityRef | #SkillsRef | #ChangelogRef)]
	// the core's, named here for the rules below
	profile!: #Profile
	project!: name!: #BrewName
	// The tag is the version of the package file.
	tag!: #BrewTag

	// Which file of the tap installs it.
	package!: #BrewPackage
	// The local service the Formula runs with brew services: present when
	// the Formula has a service block, null otherwise.
	service!: #BrewService | null
	if package == "cask" {
		service!: null
	}

	// The platforms its downloads are for, os/arch with Go's names, sorted.
	platforms!: [...=~"^[a-z0-9]+/[a-z0-9]+$"] & list.MinItems(1) & list.UniqueItems() & list.IsSorted(list.Ascending)
	// The commands it puts on PATH, sorted; empty for a Cask of an app alone.
	binaries!: [...#BrewBinary] & list.UniqueItems() & list.IsSorted(list.Ascending)
	// The apps a Cask installs, sorted; empty for a Formula.
	apps!: [...#BrewApp] & list.UniqueItems() & list.IsSorted(list.Ascending)
	// The command that prints the installed version; null when there is
	// none, and for a Cask.
	version_command!: (=~"^[A-Za-z0-9._+-]+( [A-Za-z0-9._+=:/@-]+)*$" & strings.MaxRunes(128)) | null
	// The lowest macOS release the package asks for, as Homebrew names it;
	// null when it asks for none.
	macos!: =~"^[a-z]+(_[a-z]+)*$" | null
	// The icon and the picture of the project, next to the card.
	icon!:  "icon.svg" | null
	thumb!: "thumb.png" | null

	if package == "formula" {
		apps!: []
	}
	if package == "cask" {
		version_command!: null
	}
	if version_command != null {
		// the command is one of binaries
		_command: list.Contains(binaries, strings.Split(version_command, " ")[0]) & true
	}

	// A published card is about a stable release on GitHub, as the package
	// file's assets are the release's.
	if profile == "published" {
		tag!:          #BrewStable
		published_at!: #Time
	}
}

#BrewService: {
	// Where the service listens on the user's machine:
	// http://<name>.localhost:<port>/; null when nothing names it.
	url!: =~"^http://[a-z0-9]+(-[a-z0-9]+)*\\.localhost:[1-9][0-9]{0,4}/$" | null
	// The command that opens it when the plain address shows nothing; null
	// to open the address.
	open!: #Line | null
}

// The file of a version the tap has held.
#BrewVersion: {
	schema!: 1
	type!:   "brew"
	// published: written by publish of this tag; derived: by the initial
	// filling, from the tap's own past.
	profile!: #Profile
	// Whose release: the card's repository_id.
	repository_id!: int & >0
	// A tag of a derived file may be a pre-release, as the package file was.
	tag!: #BrewTag
	sha!: #SHA | null
	// When GitHub published the release; null without one, or when nobody
	// knows.
	published_at!: #Time | null
	// When the version came to the tap; null when nobody knows.
	listed_at!: #Time | null
	slogan!:    #Slogan | null
	links!: {
		release!: #URL | null
	}
	// The release note the publication passed; null without one.
	notes!:      #Notes | null
	written_by!: #WrittenBy
	// Which file of the tap installed it.
	package!: #BrewPackage

	if profile == "published" {
		tag!:          #BrewStable
		sha!:          string
		published_at!: #Time
	}

	// No release, no slogan and no page.
	if published_at == null {
		slogan!: null
		links!: release!: null
	}
}

// The link to a brew channel.
#BrewRef: {
	#RefCore...
	type!: "brew"
	name!: #BrewName
	// Which file of the tap installs it.
	package!: #BrewPackage
	// Whether the package runs a service with brew services.
	service!: bool
}
