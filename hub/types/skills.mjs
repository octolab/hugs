// The type skills: a marketplace of agent skills. The page of a card is <site>/catalog/<tool>/. The marketplace is the
// repository of the showcase, in lower case; its name is `marketplace` of its hugs.json. A tool installs through
// Claude Code, Codex and the skills CLI, and through its own binary when it carries its skills; a version is pinned by
// the tag of the showcase the action set for it, `ref` of the file of the version.

import { OWN, at, catalogPath } from './common.mjs';

// The commands that install the current version of a tool, in their order.
export function installOf(hub, marketplace, tool, skills, surface = null) {
  const own = `${tool}@${marketplace}`;
  return [
    { id: 'claude', command: `claude plugin marketplace add ${hub} && claude plugin install ${own}` },
    { id: 'codex', command: `codex plugin marketplace add ${hub} && codex plugin add ${own}` },
    { id: 'skills', command: `npx skills add ${hub}/plugins/${tool} ${skills.map((skill) => `--skill ${skill}`).join(' ')}` },
    ...(surface?.embedded === true ? [{ id: 'binary', command: `${surface.binary} skill install --agent claude-code` }] : []),
  ];
}

// The commands that install exactly one version, by the tag of the showcase; the binary pins no version of it.
export function versionOf(hub, marketplace, tool, ref, skills) {
  const own = `${tool}@${marketplace}`;
  return [
    { id: 'claude', command: `claude plugin marketplace add ${hub}#${ref} && claude plugin install ${own}` },
    { id: 'codex', command: `codex plugin marketplace add ${hub} --ref ${ref} && codex plugin add ${own}` },
    { id: 'skills', command: `npx skills add ${hub}/plugins/${tool}#${ref} ${skills.map((skill) => `--skill ${skill}`).join(' ')}` },
  ];
}

export default {
  type: 'skills',
  view: 'skills',
  cards: true,
  own: OWN,
  path: (key) => catalogPath(key),
  takes: () => [],
  ways: (record, { repository, config }) => installOf(repository.toLowerCase(), config.marketplace, record.project.name, record.skills.map((skill) => skill.name), record.surface)
    .map(({ id, command }) => ({ id, install: command })),
  pins: (record, version, { repository, config }) => (version.ref ? versionOf(repository.toLowerCase(), config.marketplace, record.project.name, version.ref, version.skills) : null),
  neighbor: (ref, { site, repository, config }) => ({ url: at(site, catalogPath(ref.name)), install: installOf(repository.toLowerCase(), config.marketplace, ref.name, ref.skills) }),
};
