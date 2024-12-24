// The contract of the Hugs family, number 1: one CUE package, hugs, for the
// configuration of a showcase, the family and its lock, the card of a
// project, the file of a version and the link to a neighbour, of every type.
//
//   cue vet -c -d '#Showcase' schema/*.cue hugs.json
//
// Every definition is closed and every field is required (name!): a value
// nobody knows is null, never a missing key. Any change of any definition,
// a constraint included, is the next number of the package.
//
// This file holds what is not a record: the types, the configuration of a
// showcase, the family and its lock.
package hugs

import "list"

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
	}
}

#MarketplaceName: =~"^[a-z0-9]+(-[a-z0-9]+)*$"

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
		config!:     #Showcase
	}]
	_repositories: [for s in showcases {s.repository}] & list.UniqueItems()
}
