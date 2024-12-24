// The type brew: a Homebrew tap. The page of a card is <site>/catalog/<name>/. A command names the kind and the whole
// name of the package, <tap>/<name>: <tap> is the repository of the showcase without homebrew-, in lower case, as brew
// names it. Homebrew installs only the current file of a tap, so a version pins nothing.

import { OWN, at, catalogPath } from './common.mjs';

export const tapOf = (repository) => repository.toLowerCase().replace(/\/homebrew-/, '/');

// The way of a package: its install and the rest of its life; a Formula with a service starts and stops.
export function wayOf(tap, name, kind, service) {
  const full = `${tap}/${name}`;
  return {
    id: 'brew', install: `brew install --${kind} ${full}`,
    update: `brew upgrade --${kind} ${full}`, remove: `brew uninstall --${kind} ${full}`,
    ...(service && kind === 'formula' ? { start: `brew services start ${full}`, stop: `brew services stop ${full}` } : {}),
  };
}

export default {
  type: 'brew',
  view: 'brew',
  cards: true,
  own: OWN,
  path: (key) => catalogPath(key),
  takes: () => [],
  ways: (record, { repository }) => [wayOf(tapOf(repository), record.project.name, record.package, record.service !== null)],
  pins: () => null,
  neighbor: (ref, { site, repository }) => ({ url: at(site, catalogPath(ref.name)), install: [{ id: 'brew', command: wayOf(tapOf(repository), ref.name, ref.package, ref.service).install }] }),
};
