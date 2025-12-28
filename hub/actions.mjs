import guides from '../family.guides.json' with { type: 'json' };

// Only the type rules can produce commands. A history entry alone proves no capability.
export function exactWays(item, show) {
  return item.history.flatMap((entry) => {
    const ways = show.rule.pins(item.record, entry, show.ctx);
    if (!ways?.length) return [];
    return [{
      version: entry.tag,
      ways: ways.map((way) => way.id === 'go-install'
        ? { ...way, part: way.command.split('@')[0].split('/').pop() }
        : way),
      ...(entry.platforms ? { platforms: entry.platforms } : {}),
      ...(item.type === 'skills' ? { ref: entry.ref, supports: entry.tool_version_range ?? null } : {}),
    }];
  });
}

export const CREATE = 'Choose a new directory and confirm the source. Copy main for current development, or verify and clone the requested release tag and start a fresh history. Preserve nested modules. Confirm owner and visibility before creating a remote repository.';
export const EXACT = 'For an exact install use only a matching version, method, component and platform in exact in index.json. Never substitute latest. Homebrew installs only the current formula or cask.';
export const SKILLS = 'Check the tool version against supports for the chosen release. Ask if either is unknown, the range is unclear or the version falls outside it.';
export const REVIEW = 'Read the downloaded script before running it. Verify the binary in the selected directory, adjusting the check if you change -b.';
export const effects = {
  install: 'Install or change files', update: 'Update files', remove: 'Remove files', start: 'Start service', stop: 'Stop service',
  open: 'Open service', check: 'Run version check', pin: 'Install this release',
};
export function intent(item, ways, pick, exact) {
  if (item.kind !== 'template') return { ways, pick, exact };
  const repo = item.repository;
  const site = item.site?.replace(/\/?$/, '/');
  const known = site && Object.hasOwn(guides, repo) && guides[repo] === site;
  const source = repo ? `https://github.com/${repo}` : null;
  const primary = {
    kind: source ? 'create-project' : 'stop', source, guide: known ? `${site}docs/` : source,
    agents: known ? `${site}docs/agents/` : null, instructions: source ? CREATE : 'Stop and ask for the template source.',
  };
  const kind = ways[0]?.id === 'go-get' ? 'add-dependency' : 'install-demo';
  return { primary, ways: [], pick, secondary: { kind, ways, pick, exact, stop_if: [{ id: 'wrong-goal', text: 'Use only on explicit request. This does not create a project.' }] } };
}
export const actionOf = (plan) => plan.secondary ?? plan;
export const advice = (plan) => [EXACT, ...(plan.channel === 'skills' ? [SKILLS] : []), ...(plan.channel === 'install' ? [REVIEW] : [])].join(' ');
export const alternative = (plan) => plan.secondary.kind === 'add-dependency' ? 'Add a dependency' : 'Install a demo';

// Kind is a property of the product. A stale channel still owns its version,
// commands and supported platforms, but cannot choose a different primary goal.
export function forProduct(plan, lead) {
  const { primary, secondary, ways, pick, exact, ...facts } = plan;
  const action = secondary ?? { ways, pick, exact };
  return { ...facts, ...intent(lead, action.ways, action.pick, action.exact) };
}
