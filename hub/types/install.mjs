// The type install: a showcase of installers. The page of a card is <site>/catalog/<name>/, its installer is served at
// <site>/<name> and the installer a version keeps for an earlier layout at <site>/<installer>. A command pipes the
// installer to sh, with curl or with wget, into ~/.local/bin; a version adds its tag.

import { OWN, at, catalogPath } from './common.mjs';
import { compare } from '../version.mjs';

const BINDIR = '~/.local/bin';

// The commands that run the installer served at url, curl first; tag, when given, is the release it installs.
export const installOf = (url, tag = '') => {
  const args = `sh -s -- -b ${BINDIR}${tag ? ` ${tag}` : ''}`;
  return [{ id: 'curl', command: `curl -sSf ${url} | ${args}` }, { id: 'wget', command: `wget -qO- ${url} | ${args}` }];
};

// Where the site serves an installer, from its path in the showcase: catalog/<name>/install.sh at /<name>, a saved
// installer of history/ at its own path; null for any other path.
export function servedAt(path) {
  const current = /^catalog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/install\.sh$/.exec(path || '');
  if (current) return current[1];
  if (/^history\/[a-z0-9]+(?:-[a-z0-9]+)*\/install\.[0-9a-f]{64}\.sh$/.test(path || '')) return path;
  return null;
}

// The main card of a repository that has several names here (builds of one project: an archive and a raw binary):
// the name that is the name of the repository, case aside; else the newest tag; a tie, the first name. A front door
// and the site of a family take this one; the link the action gives a release is of the same card.
export function mainOf(items) {
  const sorted = [...items].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const own = sorted.find((item) => item.name.toLowerCase() === String(item.repository).split('/')[1]?.toLowerCase());
  return own || sorted.reduce((best, item) => (compare(item.tag, best.tag) > 0 ? item : best));
}

export default {
  type: 'install',
  view: 'install',
  cards: true,
  // one repository may have several cards; its main one stands for it
  many: true,
  main: mainOf,
  // the history keeps the saved installers of earlier layouts, served at their paths
  own: [...OWN, 'history'],
  path: (key) => catalogPath(key),
  // the address the commands pipe to sh
  script: (record, { site }) => at(site, record.project.name),
  // a card takes /<name> for its installer
  takes: (key) => [key],
  ways: (record, { site }) => installOf(at(site, record.project.name)).map(({ id, command }) => ({ id, install: command })),
  pins: (record, version, { site }) => {
    const served = servedAt(version.installer);
    return served ? installOf(at(site, served), version.tag) : null;
  },
  neighbor: (ref, { site }) => ({ url: at(site, catalogPath(ref.name)), install: installOf(at(site, ref.name)) }),
};
