// Project facts shared by the publisher actions. Media, releases and I/O belong to the channel.
import { axes, decodeReadme, describe, formError, homepage, licenseId, readme } from './fields.mjs'
import { additions, DeclarationError } from './guides.mjs'

export * from './fields.mjs'
export { additions, DeclarationError, resolveGuides } from './guides.mjs'

// Callers can project these fields onto their own record type. The changelog
// does not carry a README, license or guide config, so it reads only the
// individual fields it writes.
export function projectCard(repo, { readme: input, guideFile, previewGuide } = {}) {
  if (guideFile !== undefined && previewGuide !== undefined) {
    throw new TypeError('pass either guideFile or previewGuide')
  }
  if (previewGuide !== undefined && typeof previewGuide !== 'function') {
    throw new TypeError('previewGuide must be a function')
  }

  const { diagnostics: topicNotes, ...topics } = axes(repo.topics, Boolean(repo.is_template))
  const { diagnostics: descriptionNotes, ...description } = describe(repo.description)
  const { diagnostics: siteNotes, url } = homepage(repo.homepage)
  const text = input == null || typeof input === 'string' ? input : decodeReadme(input)
  const { diagnostics: readmeNotes, ...document } = readme(text)
  const project = { ...topics, ...description, ...document, url, license: licenseId(repo.license) }
  const diagnostics = [...topicNotes, ...descriptionNotes, ...siteNotes, ...readmeNotes]

  if (previewGuide) {
    try {
      Object.assign(project, additions(project, repo.topics, previewGuide()))
    } catch (error) {
      if (!(error instanceof DeclarationError)) throw error
      diagnostics.push(formError(error.field, 'invalid-declaration', error.message))
    }
  } else {
    Object.assign(project, additions(project, repo.topics, guideFile))
  }
  return { project, diagnostics }
}
