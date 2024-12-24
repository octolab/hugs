// The type changelog: announcements, without a card.
// history/<project>/<day>-<key>.json is one announcement, its picture next
// to it under the same name with .png: <day> is the UTC day of
// published_at, <key> the tag, the milestone or "revived".
//
//   cue vet -c -d '#ChangelogVersion' schema/*.cue history/<project>/<day>-<key>.json
package hugs

import "strings"

#ChangelogTag: =~"^v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"

#ChangelogName: =~"^[a-z0-9]+(-[a-z0-9]+)*$"

// One line of text, trimmed, with single spaces.
#ChangelogLine: string & =~"^\\S" & =~"\\S$" & !~"[\\p{Cc}\\x{2028}\\x{2029}]" & !~"\\s{2}"

// The headline of an announcement: one line of at most 48 characters,
// without a closing period; an ellipsis stays.
#ChangelogSlogan: #ChangelogLine & strings.MaxRunes(48) & !~"[^.]\\.$"

// The slogan in a link: no white space but U+0020, and not a lone period.
#ChangelogLinkSlogan: #ChangelogSlogan & !~"[\\x{00A0}\\x{1680}\\x{2000}-\\x{200A}\\x{202F}\\x{205F}\\x{3000}]" & !="."

// One announcement.
#ChangelogVersion: {
	schema!: 1
	type!:   "changelog"
	// What happened: a stable release; a milestone, a step without a
	// release (a research milestone closed, a site redesigned, a project
	// started); a revival, a project brought back to life.
	kind!: "release" | "milestone" | "revival"
	// The project, as it was at the time of the announcement.
	project!: #ChangelogProject
	// The repository the announcement is about, as it was named then.
	repository!: #Repository
	// Its GitHub id, which survives a transfer or a rename.
	repository_id!: int & >0
	// The stable tag of a release; null for another kind.
	tag!: #ChangelogTag | null
	// The commit the tag points to; null without a tag.
	sha!: #SHA | null
	// The key of a milestone, in kebab-case: "redesign", "started"; never
	// "revived", the key of a revival. Null for another kind.
	milestone!: (#ChangelogName & !="revived") | null
	// When it happened, in UTC to the second.
	published_at!: #Time
	// The headline in the feed.
	slogan!: #ChangelogSlogan
	// One or two sentences of what it brings.
	description!: (#ChangelogLine & strings.MaxRunes(400)) | null
	links!: {
		// The GitHub release of a release.
		release!: #URL | null
		// The release note on the project's own site, if it has one.
		notes!: #URL | null
		// Where to read about a milestone or a revival.
		page!: #URL | null
	}
	// The picture next to the announcement, <day>-<key>.png, or null.
	thumb!: "\(_day)-\(_key).png" | null
	// Who wrote it: the action and its version, or manual.
	written_by!: #WrittenBy
	// The channels of the same release into other showcases: an announcement
	// links to the script, the Homebrew package, the Go module, the agent
	// skills and another changelog of the same release.
	neighbors!: [...(#InstallRef | #BrewRef | #VanityRef | #SkillsRef | #ChangelogRef)]
	_neighbors: (#OnePerShowcase & {in: neighbors}).ok

	_day: strings.SliceRunes(published_at, 0, 10)
	_key: string
	if kind == "release" {
		tag!:       string
		sha!:       string
		milestone!: null
		links: {
			release!: "https://github.com/\(repository)/releases/tag/\(tag)"
			page!:    null
		}
		_key: tag
	}
	if kind == "milestone" {
		tag!:       null
		sha!:       null
		milestone!: string
		links: {
			release!: null
			notes!:   null
		}
		_key: milestone
	}
	if kind == "revival" {
		tag!:       null
		sha!:       null
		milestone!: null
		links: {
			release!: null
			notes!:   null
		}
		_key: "revived"
	}
}

// The short card of the project an announcement keeps.
#ChangelogProject: {
	// The name in the path of the announcement.
	name!: #ChangelogName
	// The emoji the description of the repository starts with.
	emoji!: #Emoji | null
	// What the project is, from the description of the repository.
	about!: #ChangelogLine | null
	// The homepage of the repository, when it has an https one.
	url!:  #URL | null
	kind!: #Kind | null
}

// The link to a changelog channel.
#ChangelogRef: {
	#RefCore...
	type!: "changelog"
	name!: #ChangelogName
	// The note of the release on the site of the project; null when it has
	// none.
	notes!: #URL | null
	// The slogan of the announcement.
	slogan!: #ChangelogLinkSlogan | null
}
