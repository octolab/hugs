// The plugin name belongs to the tool. The ordered skill names may occur in other plugins too, so Antigravity
// and the skills CLI must take a plugin path. Only history entries with a showcase tag can pin a version.
import { OWN, at, catalogPath } from './common.mjs';

export const PLUGIN_METHODS = {
  antigravity: { label: 'Antigravity', tool: 'agy', agent: 'antigravity' },
  codex: { label: 'Codex', tool: 'codex', agent: 'codex' },
  claude: { label: 'Claude Code', tool: 'claude', agent: 'claude-code' },
  skills: { label: 'skills CLI', tool: 'npx' },
};

// Use the same plugin commands for a card, a neighbour and a bundle (all skills).
export function versionOf(hub, marketplace, tool, ref, skills) {
  const own = `${tool}@${marketplace}`;
  const suffix = ref ? `#${ref}` : '';
  const select = skills ? skills.map((skill) => `--skill ${skill}`).join(' ') : "--skill '*'";
  return [
    { id: 'antigravity', command: `agy plugin install https://github.com/${hub}/tree/${ref ?? 'main'}/plugins/${tool}` },
    { id: 'codex', command: `codex plugin marketplace add ${hub}${ref ? ` --ref ${ref}` : ''} && codex plugin add ${own}` },
    { id: 'claude', command: `claude plugin marketplace add ${hub}${suffix} && claude plugin install ${own}` },
    { id: 'skills', command: `npx skills add ${hub}/plugins/${tool}${suffix} ${select}` },
  ];
}

// An embedded copy alone says nothing about the --agent values its binary accepts.
export function installOf(hub, marketplace, tool, skills, surface = null) {
  const ways = versionOf(hub, marketplace, tool, null, skills);
  if (surface?.embedded === true && Array.isArray(surface.agents)) {
    for (const { agent } of Object.values(PLUGIN_METHODS)) {
      if (agent && surface.agents.includes(agent)) ways.push({ id: `binary-${agent}`, command: `${surface.binary} skill install --agent ${agent}` });
    }
  }
  return ways;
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
