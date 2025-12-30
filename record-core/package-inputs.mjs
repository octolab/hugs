// A tree comparison may skip a rebuild only for a known package layout.
// Keep this list in sync with package.json. npm also includes top-level
// README and LICENSE automatically, which the pack test exercises.
const files = ['record-core/', 'schema/*.cue']

export function knownPackageFiles(value) {
  return Array.isArray(value) && value.length === files.length
    && files.every((entry) => value.includes(entry))
}

export function packageInput(path) {
  return ['package.json', 'LICENSE', 'README.md', 'record-core'].includes(path)
    || path.startsWith('record-core/')
    || /^schema\/[^/]+\.cue$/.test(path)
}
