// @ts-check
// The build owns both the tab and its answer. The browser never chooses an action.
import { breaks, esc } from './shell.mjs';

/**
 * @typedef {{id: string, with: string, install: string, start?: string, stop?: string, remove?: string, update?: string, pin?: string}} Way
 * @typedef {[Way, ...Way[]]} Ways
 * @typedef {{kind: 'create-project', instructions: string, source: string, guide: string, agents?: string} | {kind: 'stop', instructions: string, guide: null}} Goal
 * @typedef {{primary?: never, secondary?: never, ways: Ways} | {primary: Goal, secondary: {kind: 'install-demo'|'add-dependency', ways: Ways}, ways: []}} Plan
 * @typedef {{name: string, title: string, emoji: string, kind: string, about: string, tag: string|null, repository: string, path: string, plan: Plan & {platforms?: string[]|null}, record: {binaries?: string[], tool_version_range?: string, surface?: {embedded: boolean}|null}, skills: string[]|null}} Card
 * @typedef {'install'|'brew'|'go'|'skills'} View
 * @typedef {{id: string, label: string, body: string}} Tab
 */

/** @param {string} value */
const command = (value) => {
  if (!value) throw new Error('empty instrument command');
  return `<div class="ln p">${breaks(value)}</div>`;
};
/** @param {string} value */
const comment = (value) => `<div class="ln c"># ${esc(value)}</div>`;
/** @param {string} html */
const line = (html) => `<div class="ln">${html}</div>`;
const gap = '<div class="gap"></div>';
/** @param {string} id @param {string} label @param {string} body */
const tab = (id, label, body) => ({ id, label, body });
/** @param {Goal} goal */
function create(goal) {
  return comment(goal.instructions) + (goal.kind === 'stop' ? '' :
    line(esc(goal.source)) + (goal.guide !== goal.source ? line(esc(goal.guide)) : ''));
}

/** @param {Ways} ways @param {string} id */
function method(ways, id) {
  const found = ways.filter((way) => way.id === id);
  if (found.length !== 1) throw new Error(`expected one ${id} method`);
  return found[0];
}

/** @param {Card} item @param {Ways} ways */
function install(item, ways) {
  const curl = method(ways, 'curl');
  const wget = method(ways, 'wget');
  const platforms = item.plan.platforms || [];
  const bin = item.record.binaries?.[0] || item.name;
  const steps = gap + line('<span class="c">the script, in order</span>');
  const rest = line(`<span class="ok">2</span> picks the archive of your platform<span data-platform></span>`)
    + line('<span class="ok">3</span> checks it against the release’s <span class="k">sha256</span>')
    + line(`<span class="ok">4</span> puts <span class="k">${esc(bin)}</span> into ~/.local/bin`)
    + (platforms.length ? `<div class="ln meta" data-archives="${esc(platforms.join(' '))}" hidden>this tool ships for ${esc(platforms.join(', '))}</div>` : '');
  /** @param {string} cmd @param {string} version */
  const script = (cmd, version) => comment(item.about) + command(cmd) + steps
    + line(`<span class="ok">1</span> finds ${version} of ${esc(item.repository)}`) + rest;
  return [
    tab('curl', 'curl', script(curl.install, 'the latest release')),
    tab('wget', 'wget', script(wget.install, 'the latest release')),
    tab('pin', 'pin a release', curl.pin && item.tag ? script(curl.pin, `release <span class="k">${esc(item.tag)}</span>`) : comment('the record gives no command to pin a release')),
  ];
}

/** @param {Card} item @param {Ways} ways */
function brew(item, ways) {
  const way = method(ways, 'brew');
  return [
    tab('install', 'Install', comment(item.about) + command(way.install) + gap + comment('the full name trusts this package only, not the whole tap')),
    tab('service', 'Run', way.start ? comment('runs as you, on loopback, and comes back after a restart') + command(way.start)
      + gap + line(`<span class="ok">●</span> ${esc(item.title)} keeps a page open on your Mac`)
      : comment(`${item.title} is not a service: nothing to keep running`) + gap + comment('pick a product marked as a service to see this step')),
    tab('upgrade', 'Upgrade', way.update ? comment('with everything else you keep in Homebrew') + command(way.update)
      + (item.tag ? gap + line(`<span class="c">the tap installs</span> <span class="k">${esc(item.tag)}</span>`) : '') : comment('the record gives no command to upgrade')),
    tab('remove', 'Remove', comment('leaves nothing behind but your own files') + (way.stop ? command(way.stop) : '')
      + (way.remove ? command(way.remove) : comment('the record gives no command to remove'))),
  ];
}

/** @param {Card} item @param {Ways} ways @param {boolean} binary */
function skills(item, ways, binary) {
  const names = item.skills || [item.name];
  const learns = line(`<span class="c">your agent learns</span> ${names.map((name) => `<span class="k">${esc(item.name)}:${esc(name)}</span>`).join(' ')}`);
  const tabs = ways.filter((way) => !way.id.startsWith('binary-'))
    .map((way) => tab(way.id, way.with, comment(item.about) + command(way.install) + gap + learns));
  const embedded = ways.filter((way) => way.id.startsWith('binary-'));
  if (binary) tabs.push(tab('binary', 'The binary', embedded.length
    ? comment('choose one agent for the offline copy') + embedded.map((way) => command(way.install)).join('') + gap
      + line(`a skill written for <span class="k">${esc(item.tag)}</span>`) + line(`supports binaries <span class="k">${esc(item.record.tool_version_range || 'of its release')}</span>`)
    : comment(item.record.surface?.embedded ? 'the record lists no supported agents for this binary' : 'no embedded copy is listed')
      + comment('install the plugin with Antigravity') + command(method(ways, 'antigravity').install)));
  return tabs;
}

/** @param {Card & {entry: {module: string, repository: string}}} item @param {string} base @param {string[]} twin */
export function readers(item, base, twin) {
  const { module: path, repository } = item.entry;
  const { primary, ways } = item.plan;
  return [
    tab('person', 'A person', comment('a person opens the import path in a browser') + line(esc(`https://${path}`)) + gap
      + line(`<span class="tagline">${esc(item.emoji)} ${esc(item.title)}</span>  <span class="k">${esc(item.tag)}</span>`)
      + (primary ? create(primary) : comment(item.about) + gap + ways.map((way) => command(way.install)).join(''))),
    tab('go', 'The go command', comment('the go command asks the same address') + line(`GET https://${esc(path)}?go-get=1`) + gap
      + line('<span class="s">&lt;meta name="go-import"</span>') + line(`<span class="s">  content="${esc(path)} git ${esc(repository)}"&gt;</span>`)
      + line('<span class="s">&lt;meta name="go-source" …&gt;</span>') + gap + comment('two tags, first in the head: no redirect, no second request')),
    tab('agent', 'An agent', comment('an agent reads the twin next to the page') + line(`GET ${esc(base + item.path)}index.md`)
      + (primary?.kind === 'create-project' && primary.agents ? line(esc(primary.agents)) : '')
      + gap + twin.map((text) => text ? line(`<span class="${text.startsWith('#') ? 'k' : 'c'}">${esc(text)}</span>`) : gap).join('')),
  ];
}

/** @param {Exclude<View, 'go'>} view @param {Card} item @param {boolean} binary @returns {Tab[]} */
export function operations(view, item, binary) {
  const plan = item.plan;
  const ways = plan.secondary ? plan.secondary.ways : plan.ways;
  if (!ways.length) throw new Error(`${item.name}: missing instrument methods`);
  const tabs = view === 'install' ? install(item, ways) : view === 'brew' ? brew(item, ways) : skills(item, ways, binary);
  if (!plan.primary) return tabs;
  const first = tab('create', 'Create', create(plan.primary));
  if (plan.primary.kind === 'stop') return [first];
  return [first, ...tabs.map((entry) => ({ ...entry, label: 'Demo · ' + entry.label, body: comment('Demo only. This does not create a project.') + entry.body }))];
}
