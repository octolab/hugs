// The type changelog: announcements, without cards. The page of a project is <site>/catalog/<project>/ and the page of
// an announcement <site>/catalog/<project>/<day>-<key>/, its picture next to it. Nothing is installed from it.

import { OWN, at, catalogPath } from './common.mjs';

// The key of an announcement in its name: the tag of a release, the name of a milestone, or revived.
export const keyOf = (record) => (record.kind === 'release' ? record.tag : record.kind === 'milestone' ? record.milestone : 'revived');
// <day>-<key>: the name of the file of an announcement, of its picture and of its page.
export const nameOf = (record) => `${record.published_at.slice(0, 10)}-${keyOf(record)}`;

export default {
  type: 'changelog',
  view: 'changelog',
  cards: false,
  own: OWN,
  path: (project) => catalogPath(project),
  takes: () => [],
  ways: () => [],
  pins: () => null,
  neighbor: (ref, { site }) => ({ url: at(site, catalogPath(ref.name)), install: [], notes: ref.notes }),
};
