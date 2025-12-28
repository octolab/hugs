// The core of a card, catalog/<key>/index.json, the same for the types
// install, brew, vanity and skills; the project; the link to a neighbour;
// the strings, the time and the key every file of the contract shares.
//
// A card is checked with the definition of its type, which embeds #Core:
//
//   cue vet -c -d '#InstallRecord' schema/*.cue catalog/<key>/index.json
//
// A record holds facts, never addresses or commands: Hugs makes the pages
// and the commands from the facts, the configuration of the showcase and
// the lock of the family.
package hugs

import (
	"encoding/hex"
	"list"
	"strings"
	"struct"
	"time"
)

#Core: {
	// The number of the contract.
	schema!: 1
	// The type of the showcase the card lies in; the card of a type
	// narrows it to its own.
	type!: #Type
	// published: written by publish in the workflow of the publisher;
	// derived: written by describe in the showcase for a project without a
	// record of this contract.
	profile!: #Profile
	// The GitHub id of the repository: who the record is about, through
	// renames and transfers.
	repository_id!: int & >0
	// The current name of the repository.
	repository!: #Repository
	// The tag of the release, as git has it; its form is the type's.
	tag!: =~"^[^\\s]+$" | null
	// The commit the tag points to, after an annotated tag is dereferenced.
	sha!: #SHA | null
	// published_at of the GitHub release of the tag, in UTC to the second.
	published_at!: #Time | null
	// The slogan of the release: its name "<tag> — <Slogan>." less the tag
	// and the final period.
	slogan!: #Slogan | null
	links!: {
		// https://github.com/<repository>/releases/tag/<tag>
		release!: #URL | null
	}
	// Who wrote the record: the action and its version, or manual.
	written_by!: #WrittenBy
	project!:    #Project
	// The channels of the same release into other showcases, as the
	// publisher passed them: each type names the links it takes in its own
	// record, at most one for a pair of type and showcase.
	neighbors!: [...]
	_neighbors: (#OnePerShowcase & {in: neighbors}).ok

	// The tag goes into the URL percent-encoded: every byte of its UTF-8
	// but A-Z a-z 0-9 . _ ~ - / is %XX, upper case.
	if tag != null && links.release != null {
		links: release!: "https://github.com/\(repository)/releases/tag/\((#Escape & {in: tag}).out)"
	}

	// The states of the release fields: a tag with a GitHub release, a tag
	// without one (published_at, links.release and slogan null), no version
	// (all five null; derived only).
	if tag == null {
		sha!:          null
		published_at!: null
		slogan!:       null
		links: release!: null
	}
	if tag != null {
		sha!: string
	}
	if published_at == null {
		slogan!: null
		links: release!: null
	}
	if published_at != null {
		links: release!: string
	}
	if profile == "published" {
		tag!: string
	}
}

#Profile: "published" | "derived"

// The action that wrote a record and its version, owner/repo@vX.Y.Z, or
// manual for a record written by hand.
#WrittenBy: "manual" | =~"^[A-Za-z0-9-]+/[A-Za-z0-9._-]+@v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"

// A guide belongs to the project site, including its base path. Plain path
// segments keep the reference independent of the domain and the reader.
#GuidePath: =~"^[A-Za-z0-9_~-][A-Za-z0-9._~-]*(/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*/?$"
#Guides: struct.MinFields(1) & {
	human?: #GuidePath
	agent?: #GuidePath
}

#Project: {
	// The key of the card in its showcase; its form is the type's.
	name!: #Key
	// The heading of README.md, cleaned; null for a generic heading.
	title!: #Line | null
	// The description of the repository less its leading emoji.
	about!: #Line | null
	// The first paragraph of prose of README.md under its heading.
	description!: #Line & strings.MaxRunes(400) | null
	// The emoji the description of the repository starts with.
	emoji!: #Emoji | null
	// The homepage of the repository, when it is an https URL.
	url!: #URL | null
	// Each path is relative to the homepage, treated as a directory.
	guides?: #Guides
	if guides != _|_ {
		url!: #URL
	}

	// The axes, from the topics kind--*, theme--*, family--*, status--*:
	// null when the topics declare the axis with an error.
	kind!:   #Kind | null
	theme!:  #Theme | null
	family!: #ProjectFamily | null
	series?: #AxisValue
	if series != _|_ {
		family!: #ProjectFamily
	}
	status!: #Status | null
	// The flags of the repository.
	archived!: bool
	fork!:     bool
	// The repository a fork was made from.
	upstream!: #Repository | null
	// license.spdx_id, null for none and for NOASSERTION.
	license!: (#Line & !="NOASSERTION") | null

	if fork == false {
		upstream!: null
	}
}

// Axis values are open: any value of this form.
#AxisValue:     =~"^[a-z0-9]+(-[a-z0-9]+)*$"
#Kind:          #AxisValue
#Theme:         #AxisValue
#ProjectFamily: #AxisValue

// An archived project is declared by the Archived flag, never by status.
#Status: #AxisValue & !="archived"

// The key of a card: catalog/<key>/, history/<key>/. One segment, or
// several joined by "/" (a vanity module such as kit/gears).
#Key: =~"^[a-z0-9][a-z0-9._-]*(/[a-z0-9][a-z0-9._-]*)*$"

// ---------------------------------------------------------------------------
// The link to a neighbour: what a channel of the same release into another
// showcase tells, by the type of that showcase. Hugs makes its page and its
// commands from the site of that showcase in the lock of the family.

#RefCore: {
	type!: #Type
	// The showcase repository the channel publishes into, owner/repo.
	showcase!: #Repository
	// The key of the project in that showcase.
	name!: #Key
	// The version of the project in that channel when the link was written.
	tag!: =~"^[^\\s]+$" | null
}

// Any link of the contract: what an action takes in links before it writes a
// record. A record names the links its own type takes.
#Neighbor: #InstallRef | #BrewRef | #VanityRef | #SkillsRef | #ChangelogRef

#Neighbors: [...#Neighbor]

// At most one link for a pair of type and showcase.
#OnePerShowcase: {
	in: [...]
	ok: [for n in in {"\(n.type) \(n.showcase)"}] & list.UniqueItems()
}

// ---------------------------------------------------------------------------
// The release note of a version, the changelog link its publication passed.

#Notes: {
	url!:    #URL
	slogan!: #Line & strings.MaxRunes(48) | null
}

// ---------------------------------------------------------------------------
// Strings and time.

#Escape: {
	in: string
	out: strings.Join([for c in strings.Split(in, "") {
		if c =~ "^[A-Za-z0-9._~/-]$" {c}
		if c !~ "^[A-Za-z0-9._~/-]$" {
			strings.Join([for i, h in strings.Split(strings.ToUpper(hex.Encode(c)), "") {
				if mod(i, 2) == 0 {"%" + h}
				if mod(i, 2) == 1 {h}
			}], "")
		}
	}], "")
}

#Repository: =~"^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$"

#SHA: =~"^[0-9a-f]{40}$"

#Time: time.Format(time.RFC3339) & =~"^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$"

// https, a host, an optional port, a path of plain characters: no quotes,
// angle brackets, backslashes, spaces or user data.
#URL: =~"^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]+)?([/?#][A-Za-z0-9._~:/?#@!$&()*+,;=%-]*)?$"

// A line: not empty, no white space at its edges, no two spaces in a row,
// no white space but U+0020 and no controls. White space is Unicode
// White_Space; Cc covers U+0009–U+000D and U+0085.
#Line: string & !="" & !~"^ " & !~" $" & !~"  " & !~"[\\p{Cc}\\x{00A0}\\x{1680}\\x{2000}-\\x{200A}\\x{2028}\\x{2029}\\x{202F}\\x{205F}\\x{3000}]"

// What is new in a release: one line of at most 48 characters, without a
// closing period; an ellipsis stays.
#Slogan: #Line & strings.MaxRunes(48) & !~"(^|[^.])\\.$"

// One token of 1 to 8 code points, none ASCII, a letter, a number, a
// separator or a control.
#Emoji: string & strings.MinRunes(1) & strings.MaxRunes(8) & !~"[\\x00-\\x7f\\p{L}\\p{N}\\p{Z}\\p{Cc}]"
