// The contract of the Hugs family, number 1: one CUE package, hugs, for the
// configuration of a showcase, the family and its lock, the card of a
// project, the file of a version and the link to a neighbour, of every type.
//
//   cue vet -c -d '#Showcase' schema/*.cue hugs.json
//
// Every definition is closed and every field of a record is required
// (name!): a value nobody knows is null, never a missing key. The next
// number of the package is only for a change that breaks a reader of the
// earlier number; a new optional field keeps the number. The one optional
// field is bundles of a showcase of skills: a showcase without bundles does
// not write the key, and the lock of a family does not hold it. A Hugs
// older than the field refuses it, so a showcase writes it only once it
// takes a Hugs that knows it.
//
// This file holds what is not a record: the types, the configuration of a
// showcase, the family and its lock.
package hugs

import (
	"list"
	"strings"
	"struct"
)

// The types of a showcase: the names of the schemas and of the actions.
#Type: "install" | "brew" | "vanity" | "skills" | "changelog"

// A site: https and a host in lower case, an optional port, no path and no
// final slash.
#Site: =~"^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:[0-9]+)?$"

// hugs.json at the root of a showcase repository. The repository itself is
// not written in it: it is the one that holds the file.
#Showcase: {
	// The highest number of the contract the showcase accepts.
	schema!: 1
	type!:   #Type
	site!:   #Site
	// The one parameter of a type: the marketplace of a skills showcase,
	// as its commands name it; no other type has it.
	if type == "skills" {
		marketplace!: #MarketplaceName
		// The bundles the showcase builds from the skills its tools
		// published (hugs bundle): a plugin plugins/<bundle>/ each.
		bundles?: [#BundleName]~(Bundle,_): {
			// One line for people and agents, as a skill's description.
			description!: #Line & strings.MaxRunes(1024)
			// The name of a skill in the bundle: the skill <plugin>:<skill>
			// of a tool of the showcase. The bundle's own name is its index.
			skills!: struct.MinFields(1) & {[#BundleName & !=Bundle]: #BundleSource}
		}
	}
}

#MarketplaceName: =~"^[a-z0-9]+(-[a-z0-9]+)*$"

// A bundle and a skill in it are named as a skill, and not by digits alone.
#BundleName: #SkillName & =~"[a-z]"

// A skill of a tool: <plugin>:<skill>, each a name of a skill.
#BundleSource: =~"^[a-z0-9]+(-[a-z0-9]+)*:[a-z0-9]+(-[a-z0-9]+)*$" & =~"^[a-z0-9-]{1,64}:[a-z0-9-]{1,64}$" & !~"^[0-9]+:" & !~":[0-9]+$"

// family.json: the members of a family, written by its owner.
#Family: {
	schema!: 1
	name!:   #Line
	// The site of the family.
	site!: #Site
	// The showcase repositories, owner/repo, without repeats.
	showcases!: [...#Repository] & list.UniqueItems()
}

// family.lock.json: the hugs.json of every member as it was taken, in the
// order of family.json. The lock command writes it; nobody edits it.
#Lock: {
	schema!: 1
	showcases!: [...{
		repository!: #Repository
		// without bundles: the neighbours of a showcase need only its
		// type and site
		config!: #Showcase & {bundles?: error("a lock holds no bundles")}
	}]
	_repositories: [for s in showcases {s.repository}] & list.UniqueItems()
}
