// The type vanity: the Go modules behind the host of a showcase site. The
// card catalog/<name>/index.json lies next to its picture;
// modules/<module path>.json is the entry of a module, with or without a
// card; revoked/<name>.json marks a revoked module; history/<name>/<tag>.json
// is the file of a version.
//
//   cue vet -c -d '#VanityRecord'  schema/*.cue catalog/<name>/index.json
//   cue vet -c -d '#VanityVersion' schema/*.cue history/<name>/<tag>.json
//   cue vet -c -d '#VanityEntry'   schema/*.cue modules/<module path>.json
//   cue vet -c -d '#VanityRevoked' schema/*.cue revoked/<name>.json
//
// The schema names no host: the host of a module path is held to the site
// of the showcase by code, not here.
package hugs

import (
	"list"
	"regexp"
	"strings"
)

// A Go module path: a host name with a dot, then path elements.
#VanityModule: =~"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(/[a-z0-9]([a-z0-9._-]*[a-z0-9])?)*$"

// A full package path under such a host.
#VanityPackage: =~"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(/[A-Za-z0-9._~+-]+)*$"

// Kebab-case segments joined by "/", at most 64 characters: rocket,
// kit/gears.
#VanityName: =~"^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$" & strings.MaxRunes(64)

// A stable version: the showcase publishes stable releases only.
#VanityTag: =~"^v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"

// The packages main a user installs, full paths, sorted and unique.
#VanityMainPackages: [...#VanityPackage & !~"/cmd/(testdata|vendor)$"] & list.UniqueItems() & list.IsSorted(list.Ascending)

// The packages of a module, full paths, sorted and unique.
#VanityPackages: [#VanityPackage, ...#VanityPackage] & list.UniqueItems() & list.IsSorted(list.Ascending) & list.MaxItems(5000)

// The card: the core with the module and its packages.
#VanityRecord: {
	#Core...
	type!: "vanity"
	// The showcases a release of vanity links to: a script, a Homebrew package,
	// a Go module, agent skills and the announcement of the same release.
	neighbors!: [...(#InstallRef | #BrewRef | #VanityRef | #SkillsRef | #ChangelogRef)]
	// the core's, named here for the rules below
	profile!: #Profile
	// The version of the module's entry, a stable vX.Y.Z; null only in a
	// derived card of a module without a version.
	tag!: #VanityTag | null
	project!: name!: #VanityName
	// The picture of the module, next to the card. vanity carries no icon.
	thumb!: "thumb.png" | null
	// The module path, the key of its entry modules/<module>.json.
	module!: #VanityModule
	// The packages main of the module at the tag that a user installs: the
	// module root and cmd/<name>, full paths, sorted and unique. Empty
	// when there is none.
	main_packages!: #VanityMainPackages & [...=~"^\(regexp.QuoteMeta(module))(/cmd/[A-Za-z0-9~+-][A-Za-z0-9._~+-]*)?$"]
	// The packages of the module at the tag, full import paths, sorted and
	// unique, the module root first.
	packages!: #VanityPackages & [module, ...=~"^\(regexp.QuoteMeta(module))/"]

	if tag != null {
		// Go's major version rule: v0 and v1 on a path without a suffix,
		// vN (N >= 2) on a path ending in /vN.
		if regexp.Match("^v[01]\\.", tag) {
			module!: !~"/v[0-9]+$"
		}
		if !regexp.Match("^v[01]\\.", tag) {
			module!: =~"/v\(regexp.FindSubmatch("^v([0-9]+)\\.", tag)[1])$"
		}
	}

	// A published card is about a tag.
	if profile == "published" {
		tag!: string
		sha!: string
	}
}

// The file of a version.
#VanityVersion: {
	schema!:  1
	type!:    "vanity"
	profile!: #Profile
	// Whose release; equal to the card.
	repository_id!: int & >0
	tag!:           #VanityTag
	sha!:           #SHA
	published_at!:  #Time | null
	// When the version appeared in the showcase; null when unknown.
	listed_at!: #Time | null
	slogan!:    #Slogan | null
	links!: {
		release!: #URL | null
	}
	// The release note the publication passed; null without one.
	notes!:         #Notes | null
	written_by!:    #WrittenBy
	module!:        #VanityModule
	main_packages!: #VanityMainPackages & [...=~"^\(regexp.QuoteMeta(module))(/cmd/[A-Za-z0-9~+-][A-Za-z0-9._~+-]*)?$"]

	if published_at == null {
		slogan!: null
		links!: release!: null
	}
	if regexp.Match("^v[01]\\.", tag) {
		module!: !~"/v[0-9]+$"
	}
	if !regexp.Match("^v[01]\\.", tag) {
		module!: =~"/v\(regexp.FindSubmatch("^v([0-9]+)\\.", tag)[1])$"
	}
}

// The entry of a module, modules/<module path>.json: what the import pages
// of the module are made of.
#VanityEntry: {
	schema!: 1
	name!:   #VanityName
	module!: #VanityModule & !~"\\.\\." & !~"/v(0|1|0[0-9]*|[0-9]*\\.[0-9.]*)$"
	// The repository as it was named when the entry was written.
	repository!: =~"^https://github\\.com/[A-Za-z0-9-]+/[A-Za-z0-9._-]+$" & !~"\\.git$"
	branch!:     =~"^[A-Za-z0-9._/-]+$" & !~"^[-/]" & !~"\\.\\."
	visibility!: "public" | "private" | "internal"
	scope!:      "all" | "root"
	// Paths inside the module, the root "" first, sorted and unique.
	packages!: ["", ...=~"^(/[A-Za-z0-9._~+-]+)+$" & !~"/(\\.|_|testdata/|testdata$|vendor/|vendor$)"]
	packages!: list.UniqueItems() & list.IsSorted(list.Ascending) & list.MaxItems(5000)
	topics!:   [...=~"^[a-z0-9][a-z0-9-]{0,49}$"] & list.UniqueItems() & list.IsSorted(list.Ascending) & list.MaxItems(20)
	version!:  #VanityTag | null
	commit!:   #SHA

	if scope == "root" {
		packages!: [""]
	}
	if version != null {
		if regexp.Match("^v[01]\\.", version) {
			module!: !~"/v[0-9]+$"
		}
		if !regexp.Match("^v[01]\\.", version) {
			module!: =~"/v\(regexp.FindSubmatch("^v([0-9]+)\\.", version)[1])$"
		}
	}
}

// The mark of a revoked module, revoked/<name>.json: it keeps its entry for
// the import path and has neither a card nor files of history.
#VanityRevoked: {
	schema!: 1
	// The name of the entry and its module.
	name!:          #VanityName
	module!:        #VanityModule
	repository_id!: int & >0
	// Why, one line: the audit is the commit and this mark.
	reason!:     #Line
	revoked_at!: #Time
}

// The link to a vanity channel.
#VanityRef: {
	#RefCore...
	type!: "vanity"
	name!: #VanityName
	// The module path.
	module!: #VanityModule
	// The packages main a user installs, as in the card.
	main_packages!: #VanityMainPackages & [...=~"^\(regexp.QuoteMeta(module))(/cmd/[A-Za-z0-9~+-][A-Za-z0-9._~+-]*)?$"]
}
