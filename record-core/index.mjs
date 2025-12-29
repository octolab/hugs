// Project facts shared by the publisher actions. Media, releases and I/O belong to the channel.
import { axes, decodeReadme, describe, homepage, licenseId, readme } from './fields.mjs'
import { additions } from './guides.mjs'

export * from './fields.mjs'
export { additions, resolveGuides } from './guides.mjs'

// Callers can project these fields onto their own record type. The changelog
// does not carry a README, license or guide config, so it reads only the
// individual fields it writes.
export function projectCard(repo, { readme: bytes, guideFile } = {}) {
  const { diagnostics: topicNotes, ...topics } = axes(repo.topics, Boolean(repo.is_template))
  const { diagnostics: descriptionNotes, ...description } = describe(repo.description)
  const { diagnostics: siteNotes, url } = homepage(repo.homepage)
  const { diagnostics: readmeNotes, ...document } = readme(bytes == null ? null : decodeReadme(bytes))
  const project = { ...topics, ...description, ...document, url, license: licenseId(repo.license) }
  return {
    project: { ...project, ...additions(project, repo.topics, guideFile) },
    diagnostics: [...topicNotes, ...descriptionNotes, ...siteNotes, ...readmeNotes],
  }
}
