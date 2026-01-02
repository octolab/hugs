// The type skills: a marketplace of agent skills. The card
// catalog/<tool>/index.json lies next to its picture; plugins/<tool>/ is
// the plugin, in the format of the action; history/<tool>/<tag>.json is the
// file of a version, installed by the showcase tag <tool>--<tag>.
//
//   cue vet -c -d '#SkillsRecord'  schema/*.cue catalog/<tool>/index.json
//   cue vet -c -d '#SkillsVersion' schema/*.cue history/<tool>/<tag>.json
package hugs

import (
	"list"
	"strings"
)

// A release of a tool, vX.Y.Z without leading zeros, never a pre-release.
#SkillsTag: =~"^v(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)$"

// The name of a tool or a skill, excluding digits alone.
#SkillName: =~"^[a-z0-9]+(-[a-z0-9]+)*$" & !~"^[0-9]+$" & strings.MaxRunes(64)

#SkillsPlatform: "macos" | "linux" | "windows"

// The digest of the main skill, octolab-skill-sha256-v1.
#SkillsDigest: =~"^sha256:[0-9a-f]{64}$"

// The card: the core with the skills of the tool.
#SkillsRecord: {
	#Core...
	type!: "skills"
	// The showcases a release of skills links to: a script, a Homebrew package,
	// a Go module, agent skills and the announcement of the same release.
	neighbors!: [...(#InstallRef | #BrewRef | #VanityRef | #SkillsRef | #ChangelogRef)]
	// the core's, named here for the rules below
	profile!: #Profile
	project!: name!: #SkillName
	// Every tool has a published version: no card without one.
	tag!: #SkillsTag
	// The picture, next to the card. skills carries no icon.
	thumb!: "thumb.png" | null
	// The skills of the tool, the main one first. project.name names the plugin.
	skills!: [#Skill, ...#Skill]
	_names:  [for skill in skills {skill.name}] & list.UniqueItems()
	// The versions of the tool the skills support.
	tool_version_range!: #Line
	// The platforms of the tool; null when not declared.
	platforms!: [#SkillsPlatform, ...#SkillsPlatform] | null
	// How the tool ships its skills besides the showcase: declared by the
	// publisher, never verified.
	surface!: #SkillsSurface | null
	// The page about agents on the site of the project.
	guide!: #URL | null
	// What the card installs: the digest of the main skill.
	digest!: #SkillsDigest

	if profile == "published" {
		// A published card is about a release.
		sha!:          string
		published_at!: string
		links: release!: string
		// The inputs were there to read: their defaults are written.
		surface!: #SkillsSurface
	}
	if profile == "derived" {
		// describe in the showcase has no inputs of the publisher to read.
		platforms!: null
		surface!:   null
		guide!:     null
	}
}

#Skill: {
	name!: #SkillName
	// metadata.summary of its SKILL.md: one line for people.
	summary!: (#Line & strings.MaxRunes(160)) | null
	// metadata.platforms of its SKILL.md.
	platforms!: [#SkillsPlatform, ...#SkillsPlatform] | null
}

#SkillsAgent: "antigravity" | "codex" | "claude-code"

#SkillsSurface: {
	// The binary installs the skills itself (`<binary> skill install`).
	embedded!: bool
	// The command that does it; null when not embedded.
	binary!: #SkillName | null
	// The tool serves MCP tools.
	mcp!: bool

	if embedded {
		binary!: #SkillName
		// Explicit --agent values for this binary. Older cards give no capabilities.
		agents?: [#SkillsAgent, ...#SkillsAgent] & list.UniqueItems()
	}
	if !embedded {
		binary!: null
	}
}

// The file of a version.
#SkillsVersion: {
	schema!:  1
	type!:    "skills"
	profile!: #Profile
	// Whose release; equal to the card's.
	repository_id!: int & >0
	tag!:           #SkillsTag
	sha!:           #SHA
	// When GitHub published the release; null for a derived version whose
	// release is not known.
	published_at!: #Time | null
	// When the version appeared in the showcase; null when not known.
	listed_at!: #Time | null
	slogan!:    #Slogan | null
	links!: {
		release!: #URL | null
	}
	// The release note the publication passed; null without one.
	notes!:      #Notes | null
	written_by!: #WrittenBy
	// The showcase tag the action set for this version, <tool>--<tag>; null
	// when it set none.
	ref!: string | null
	if ref != null {
		// The history directory supplies the actual plugin name at check time.
		_parts: strings.Split(ref, "--") & [#SkillName, tag]
	}

	// The skills of the version, the main one first.
	skills!: [#SkillName, ...#SkillName] & list.UniqueItems()
	// The versions of the tool the skills support; null when not known.
	tool_version_range!: #Line | null

	if published_at == null {
		slogan!: null
		links: release!: null
	}
	if profile == "published" {
		published_at!:       #Time
		tool_version_range!: #Line
	}
}

// The link to a skills channel.
#SkillsRef: {
	#RefCore...
	type!: "skills"
	name!: #SkillName
	// The names of the skills, the main one first.
	skills!: [#SkillName, ...#SkillName] & list.UniqueItems()
}
