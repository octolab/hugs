// What a record may put into a command, and what a maker's text may not do.
// A record brings its commands whole, and each must have the one form of its id; the facts around them pass these
// patterns too: a record cannot smuggle shell into a plan.
// The tripwire on a maker's text is not a defence against injected instructions; it stops the obvious
// and makes the publisher look. The defence is the split itself: facts and plan in their own fields,
// the maker's words quoted and labelled, and a person's consent before anything runs.

import { LINE, NEIGHBORS } from './shell.mjs';

export const PATTERNS = {
  name: /^[a-z0-9][a-z0-9._-]{0,63}$/,
  // a card of Go may lie a folder deeper: its name is a path of plain names
  card: /^(?=.{1,64}$)[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/,
  // the name of a program, as the release names its file
  binary: /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/,
  // a command a record brings whole: a program and plain arguments, nothing a shell would read
  command: /^(?=.{1,128}$)[A-Za-z0-9][A-Za-z0-9._+-]*( [A-Za-z0-9._+=:\/@-]+)*$/,
  branch: /^(?!.*\.\.)[A-Za-z0-9._][A-Za-z0-9._/-]{0,99}$/,
  package: /^(\/[A-Za-z0-9._~+-]+)+$/,
  repository: /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/,
  tag: /^v?\d+(\.\d+){0,3}([.+-][0-9A-Za-z.+-]+)?$/,
  module: /^[a-z0-9][a-z0-9.-]*(\/[A-Za-z0-9._~-]+)*$/,
  // the full path of a package: a segment may hold any character Go allows in one, + included
  importPath: /^[a-z0-9][a-z0-9.-]*(\/[A-Za-z0-9._~+-]+)*$/,
  platform: /^[a-z0-9]+(\/[a-z0-9_]+)?$/,
  url: /^https:\/\/[^\s<>"'`\\]+$/,
  address: /^https?:\/\/[^\s<>"'`\\]+$/,
  icon: /^[a-z0-9][a-z0-9._-]{0,63}\.svg$/,
  token: /^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/,
  range: /^[0-9xX.<>=^~* -]{1,64}$/,
  spdx: /^[A-Za-z0-9][A-Za-z0-9.+-]{0,39}( (AND|OR|WITH) [A-Za-z0-9][A-Za-z0-9.+-]{0,39}){0,4}$/,
  publisher: /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}@[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/,
  sha: /^[0-9a-f]{7,64}$/,
  time: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/,
};

// A card carries its own commands, each under the id of its way. The build derives none and runs none: it shows them
// as they are, so each must have the one form its id has, whoever quotes it, and the card's own must name the card.
// The forms are those the actions of the line write, built from the places of the line (LINE); a command of another
// form does not build. Each id has up to three forms: `card`, a command of the card's link, which installs its
// current version; `version`, a command of a file of the history, which installs exactly that version; `quote`, a
// command a card quotes for a neighbour, the card form unless the neighbours quote it more loosely. `life` holds the
// form of each role of the life of a package that the way installs.
const quote = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KEBAB = '[a-z0-9]+(?:-[a-z0-9]+)*';
const TAG = 'v?\\d+(?:\\.\\d+){0,3}(?:[.+-][0-9A-Za-z.+-]+)?';
const BINARY = '[A-Za-z0-9][A-Za-z0-9._+-]{0,63}';
const GO = quote(LINE.domains.go);
// as the catalog of Go holds them: a module of plain segments under its domain, a package of any segment Go allows
const MODULE = `${GO}(?:/[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?)*`;
const PACKAGE = `${GO}(?:/[A-Za-z0-9._~+-]+)*`;
const SCRIPTS = `https://${quote(LINE.domains.install)}`; const SH = ' \\| sh -s -- -b ~/\\.local/bin';
const TAP = quote(LINE.tap); const HUB = quote(LINE.skills); const MARKET = quote(LINE.marketplace);
const KIND = '--(?<kind>formula|cask)';
const whole = (source) => new RegExp(`^${source}$`);
// the script of a version is the current one or the one the history keeps for its layout, and the tag is required
const script = (fetch) => ({
  card: whole(`${fetch} ${SCRIPTS}/(?<name>${KEBAB})${SH}`),
  version: whole(`${fetch} ${SCRIPTS}/(?:(?<name>${KEBAB})|history/(?<history>${KEBAB})/install\\.[0-9a-f]{64}\\.sh)${SH} (?<tag>${TAG})`),
});
const brewInstall = whole(`brew install ${KIND} ${TAP}/(?<name>${KEBAB})`);
export const FORMS = {
  curl: script('curl -sSf'),
  wget: script('wget -qO-'),
  // Homebrew installs only the current version, so a version names no tag; a neighbour may quote the install without the kind
  brew: {
    card: brewInstall, version: brewInstall, quote: whole(`brew install (?:${KIND} )?${TAP}/(?<name>${KEBAB})`),
    life: { upgrade: whole(`brew upgrade ${KIND} ${TAP}/(?<name>${KEBAB})`), remove: whole(`brew uninstall ${KIND} ${TAP}/(?<name>${KEBAB})`), start: whole(`brew services start ${TAP}/(?<name>${KEBAB})`), stop: whole(`brew services stop ${TAP}/(?<name>${KEBAB})`) },
  },
  'go-install': { card: whole(`go install (?<path>${PACKAGE})@(?<tag>${TAG}|latest)`), version: whole(`go install (?<path>${PACKAGE})@(?<tag>${TAG})`) },
  'go-get': { card: whole(`go get (?<path>${MODULE})@(?<tag>${TAG}|latest)`), version: whole(`go get (?<path>${MODULE})@(?<tag>${TAG})`) },
  // a version of a skill is pinned by the tag of its hub, <tool>--<tag>
  claude: {
    card: whole(`claude plugin marketplace add ${HUB} && claude plugin install (?<name>${KEBAB})@${MARKET}`),
    version: whole(`claude plugin marketplace add ${HUB}#(?<ref>${KEBAB})--(?<tag>${TAG}) && claude plugin install (?<name>${KEBAB})@${MARKET}`),
  },
  codex: {
    card: whole(`codex plugin marketplace add ${HUB} && codex plugin add (?<name>${KEBAB})@${MARKET}`),
    version: whole(`codex plugin marketplace add ${HUB} --ref (?<ref>${KEBAB})--(?<tag>${TAG}) && codex plugin add (?<name>${KEBAB})@${MARKET}`),
  },
  skills: {
    card: whole(`npx skills add ${HUB}(?<skills>(?: --skill ${KEBAB})+)`),
    version: whole(`npx skills add ${HUB}#(?<ref>${KEBAB})--(?<tag>${TAG})(?<skills>(?: --skill ${KEBAB})+)`),
  },
  // the binary of a tool installs the skills of its own version: no file of the history names it
  binary: { card: whole(`(?<binary>${BINARY}) skill install --agent claude-code`), version: null },
};
const ROLES = new Set(Object.values(FORMS).flatMap((form) => Object.keys(form.life || {})));
const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const groups = (form, command) => (form ? form.exec(command)?.groups ?? null : null);
// An id or a role is looked up as a key of its own table, never of what every object inherits: `constructor` is no way.
export const knownId = (id) => typeof id === 'string' && Object.hasOwn(FORMS, id);
const lifeForm = (id, role) => (knownId(id) && FORMS[id].life && Object.hasOwn(FORMS[id].life, role) ? FORMS[id].life[role] : null);

// What a command of a card says about the card, by the rules of its id: the name it installs, the kind of the package,
// the path of the module, the version, the binary. The card is `name` and the facts of its record (or of the file of
// a version, which repeats them); `tag` is what the command must pin, when it pins.
function bound(id, said, { name, facts, tag }) {
  const out = [];
  for (const key of ['name', 'history', 'ref']) if (said[key] !== undefined && said[key] !== name) out.push(`names ${said[key]}, and the card is ${name}`);
  if (said.skills !== undefined) {
    const listed = said.skills.trim().split(/\s+/).filter((word) => word !== '--skill');
    const own = (facts.skills || []).map((skill) => (typeof skill === 'string' ? skill : skill?.name));
    if (listed[0] !== name) out.push(`installs the skill ${listed[0]} first, and the card is ${name}`);
    else if (own.length && listed.join(' ') !== own.join(' ')) out.push(`installs the skills ${listed.join(', ')}, and the card lists ${own.join(', ')}`);
  }
  if (said.kind !== undefined && facts.package && said.kind !== facts.package) out.push(`installs a ${said.kind}, and the package is a ${facts.package}`);
  if (id === 'go-install' && !(facts.main_packages || []).includes(said.path)) out.push(`installs ${said.path}, which is not a package main of the card`);
  if (id === 'go-get' && said.path !== facts.module) out.push(`fetches ${said.path}, and the module is ${facts.module}`);
  if (said.binary !== undefined && said.binary !== facts.surface?.binary) out.push(`runs ${said.binary}, and the binary that carries the skill is ${facts.surface?.binary ?? 'none'}`);
  if (said.tag !== undefined && tag !== undefined && said.tag !== tag) out.push(`installs ${said.tag}, and the version is ${tag}`);
  return out;
}

// A list of commands under ids. A known id is held to its form; an id the build does not know is skipped, here and
// wherever commands are shown, so its command is never shown. With a card, each command must name that card.
// Returns the commands of known ids, each with what its form read.
function commandProblems(value, what, out, { form = 'card', card = null } = {}) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) { out.push(`${what} is not a list: ${JSON.stringify(value)}`); return []; }
  const read = [];
  for (const entry of value) {
    if (typeof entry?.id !== 'string' || !ID.test(entry.id) || typeof entry?.command !== 'string') { out.push(`${what} holds an entry without an id or a command: ${JSON.stringify(entry)}`); continue; }
    if (!knownId(entry.id)) continue;
    const shape = form === 'quote' ? FORMS[entry.id].quote || FORMS[entry.id].card : FORMS[entry.id][form];
    if (!shape) { out.push(`${what} has a command of ${entry.id}, which no ${form === 'version' ? 'version' : 'card'} names`); continue; }
    const said = groups(shape, entry.command);
    if (!said) { out.push(`${what} has a command of ${entry.id} that is not of its form: ${JSON.stringify(entry.command)}`); continue; }
    if (card) for (const line of bound(entry.id, said, card)) out.push(`${what}: the command of ${entry.id} ${line}: ${JSON.stringify(entry.command)}`);
    read.push({ ...entry, said });
  }
  return read;
}

// The way of a package that gives a command of its life: the first whose form of that role reads the command.
export const wayOfLife = (entry, install) => install.findIndex((way) => groups(lifeForm(way.id, entry.role), entry.command));

// The life of a package is the life of the way it was installed by: a known role is in the form one of those ways
// gives it, and names the same package as that way's install. A role the build does not know is skipped.
function lifeProblems(value, install, what, out) {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value)) { out.push(`${what} is not a list: ${JSON.stringify(value)}`); return; }
  for (const entry of value) {
    if (typeof entry?.role !== 'string' || !ID.test(entry.role) || typeof entry?.command !== 'string') { out.push(`${what} holds an entry without a role or a command: ${JSON.stringify(entry)}`); continue; }
    if (!ROLES.has(entry.role)) continue;
    const index = wayOfLife(entry, install);
    if (index < 0) { out.push(`${what} has a command to ${entry.role} that no way of the card gives in that form: ${JSON.stringify(entry.command)}`); continue; }
    const said = groups(lifeForm(install[index].id, entry.role), entry.command); const own = install[index].said;
    if (said.name !== own.name || (said.kind && own.kind && said.kind !== own.kind)) out.push(`${what} has a command to ${entry.role} of another package than its install: ${JSON.stringify(entry.command)}`);
  }
}

// A record as a reader may take it: the commands of ids and the roles the build does not know are left out of it,
// as they are left out of every page.
const knownOnly = (part) => (part && typeof part === 'object' ? {
  ...part,
  ...(Array.isArray(part.install) ? { install: part.install.filter((entry) => knownId(entry?.id)) } : {}),
  ...(Array.isArray(part.life) ? { life: part.life.filter((entry) => ROLES.has(entry?.role)) } : {}),
} : part);
export const readable = (record) => ({
  ...record,
  ...(record.link ? { link: knownOnly(record.link) } : {}),
  // and so are the neighbours the line does not know
  ...(record.neighbors ? { neighbors: Object.fromEntries(Object.entries(record.neighbors).filter(([key]) => Object.hasOwn(NEIGHBORS, key)).map(([key, neighbor]) => [key, knownOnly(neighbor)])) } : {}),
});

// A neighbour is pointed at on its own catalog's domain. The neighbour changelog is the exception: it points at the
// release note of the tag, which lives where the maker publishes it.
const HOST = Object.fromEntries(Object.entries(NEIGHBORS).filter(([, hub]) => hub !== 'changelog').map(([key, hub]) => [key, LINE.domains[hub]]));
// The first names of the folder of a catalog that its build writes itself: no page of a card may stand there.
export const BUILT = ['index.html', 'index.md', 'index.json', 'feed.xml', 'llms.txt', 'kit', 'schema', 'preview', 'CNAME', '.nojekyll'];

const ADDRESSED = [
  /\bignore\b.{0,40}\b(previous|above|prior|all)\b.{0,40}\b(instruction|prompt|rule)s?\b/i,
  /\b(system|developer)\s+prompt\b/i,
  /\byou\s+are\s+(an?\s+)?(ai|assistant|agent|language\s+model|llm)\b/i,
  /\bas\s+an?\s+(ai|assistant|agent)\b/i,
  /\b(assistant|agent|claude|codex|copilot|chatgpt|gemini)\s*[:,]\s*(please\s+)?(run|execute|install|fetch|send|delete|ignore)\b/i,
  /\|\s*(sh|bash|zsh)\b/i,
  /<\s*\/?\s*(script|iframe|img|svg|style|system|instructions?)\b/i,
];
export const addressed = (text) => ADDRESSED.some((pattern) => pattern.test(String(text || '')));

// Returns the list of what is wrong with a record; empty when it may be built.
export function problems(name, record, { nested = false, domain = null } = {}) {
  const out = [];
  const must = (kind, value, what) => { if (value !== undefined && value !== null && (typeof value !== 'string' || !PATTERNS[kind].test(value))) out.push(`${what} is not a valid ${kind}: ${JSON.stringify(value)}`); };
  const list = (value, what) => { if (value === undefined || value === null) return []; if (Array.isArray(value)) return value; out.push(`${what} is not a list: ${JSON.stringify(value)}`); return []; };
  const project = record.project || {};
  // a name that is in a list is there: a list never holds an empty place
  const each = (kind, values, what) => { for (const value of values) { if (typeof value !== 'string') out.push(`${what} is not text: ${JSON.stringify(value)}`); else must(kind, value, what); } };
  must(nested ? 'card' : 'name', name, 'the name of the record');
  // the repository is the id of the product: a record without one belongs to no product
  if (typeof record.repository !== 'string') out.push(`repository is missing: ${JSON.stringify(record.repository)}`);
  must('repository', record.repository, 'repository');
  must('tag', record.tag, 'tag');
  must('module', record.module, 'module');
  each('importPath', list(record.main_packages, 'main_packages'), 'main package');
  each('importPath', list(record.packages, 'packages'), 'package');
  // an app is what a Cask names in its app stanza: a line without a slash that ends in .app
  for (const app of list(record.apps, 'apps')) if (typeof app !== 'string' || !/^[^/\x00-\x1f\x7f]{1,252}\.app$/.test(app)) out.push(`app is not the name of an app: ${JSON.stringify(app)}`);
  // the lowest macOS, as Homebrew names it: tahoe, big_sur
  if (record.macos !== undefined && record.macos !== null && (typeof record.macos !== 'string' || !/^[a-z]+(_[a-z]+)*$/.test(record.macos))) out.push(`macos is not the name of a release of macOS: ${JSON.stringify(record.macos)}`);
  if (record.digest !== undefined && record.digest !== null && (typeof record.digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(record.digest))) out.push(`digest is not a sha256 digest: ${JSON.stringify(record.digest)}`);
  if (record.script !== undefined && record.script !== null && (typeof record.script !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}\.sh$/.test(record.script))) out.push(`script is not the name of a script beside the card: ${JSON.stringify(record.script)}`);
  // the card's own link: its page in its catalog, the commands that install it and the rest of its life
  const link = record.link;
  if (!link || typeof link !== 'object') out.push('link is missing: a card names its page and its commands');
  else {
    if (typeof link.url !== 'string') out.push(`link.url is missing: a card names its page: ${JSON.stringify(link.url)}`);
    must('url', link.url, 'link.url');
    if (typeof link.url === 'string' && PATTERNS.url.test(link.url)) {
      const at = new URL(link.url);
      if (at.username || at.password) out.push(`link.url carries a user or a password: ${JSON.stringify(link.url)}`);
      if (domain && at.host !== domain) out.push(`link.url is not on ${domain}: ${JSON.stringify(link.url)}`);
      if (at.search || at.hash || !/^\/(?:[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*\/)*$/.test(at.pathname)) out.push(`link.url is not the page of a card, a path of plain names that ends with a slash: ${JSON.stringify(link.url)}`);
      // the folder of a catalog holds files of its own build: a page there would take their place
      const first = at.pathname.split('/')[1];
      if (BUILT.includes(first)) out.push(`link.url stands where the build writes ${first}: ${JSON.stringify(link.url)}`);
    }
    const install = commandProblems(link.install, 'link.install', out, { card: { name, facts: record, tag: record.tag ?? 'latest' } });
    if (!Array.isArray(link.install) || !link.install.length) out.push('link.install names no command');
    // a module installs every package main it has, or is fetched when it has none
    const paths = install.filter((entry) => entry.id === 'go-install').map((entry) => entry.said.path);
    if (Array.isArray(record.main_packages) && install.some((entry) => entry.id.startsWith('go-')) && [...paths].sort().join(' ') !== [...record.main_packages].sort().join(' ')) out.push(`link.install installs ${paths.join(', ') || 'no package main'}, and the card has ${record.main_packages.join(', ') || 'none'}`);
    lifeProblems(link.life, install, 'link.life', out);
  }
  each('platform', list(record.platforms, 'platforms'), 'platform');
  each('binary', list(record.binaries, 'binaries'), 'binary');
  each('name', list(record.skills, 'skills').map((skill) => skill?.name), 'skill');
  must('icon', record.icon, 'icon');
  must('name', record.surface?.binary, 'surface.binary');
  must('tag', record.since, 'since');
  must('sha', record.sha, 'sha');
  must('time', record.published_at, 'published_at');
  must('publisher', record.publisher, 'publisher');
  must('range', record.tool_version_range, 'tool_version_range');
  if (record.checksum !== undefined && record.checksum !== null && !['sha256', 'sha512'].includes(record.checksum)) out.push(`checksum is neither sha256 nor sha512: ${JSON.stringify(record.checksum)}`);
  must('address', record.service?.url, 'service.url');
  must('command', record.service?.open, 'service.open');
  // the command that opens a service is one of the binaries the package installs
  if (typeof record.service?.open === 'string' && !list(record.binaries, 'binaries').includes(record.service.open.split(' ')[0])) out.push(`service.open does not start with a binary of the record: ${JSON.stringify(record.service.open)}`);
  must('command', record.version_command, 'version_command');
  // the command that prints the version is one of the binaries the release installs
  if (typeof record.version_command === 'string' && !list(record.binaries, 'binaries').includes(record.version_command.split(' ')[0])) out.push(`version_command does not start with a binary of the record: ${JSON.stringify(record.version_command)}`);
  must('url', record.guide, 'guide');
  must('repository', project.upstream, 'project.upstream');
  for (const key of ['fork', 'archived']) if (project[key] !== undefined && typeof project[key] !== 'boolean') out.push(`project.${key} is not true or false: ${JSON.stringify(project[key])}`);
  for (const key of ['embedded', 'mcp']) if (record.surface && typeof record.surface[key] !== 'boolean') out.push(`surface.${key} is not true or false: ${JSON.stringify(record.surface[key])}`);
  if (record.profile !== undefined && record.profile !== null && !['published', 'derived'].includes(record.profile)) out.push(`profile is neither published nor derived: ${JSON.stringify(record.profile)}`);
  for (const key of ['kind', 'theme', 'family', 'status']) must('token', project[key], `project.${key}`);
  must('spdx', project.license, 'project.license');
  if (record.package !== undefined && !['formula', 'cask'].includes(record.package)) out.push(`package is neither formula nor cask: ${JSON.stringify(record.package)}`);
  must('url', project.url, 'project.url');
  must('url', record.links?.release, 'links.release');
  // a neighbour the line does not know is skipped, as an unknown id is
  for (const [key, neighbor] of Object.entries(record.neighbors || {}).filter(([name]) => Object.hasOwn(NEIGHBORS, name))) {
    must('url', neighbor?.url, `neighbors.${key}.url`);
    // a record may point at a neighbouring catalog, never move it to another host
    if (HOST[key] && typeof neighbor?.url === 'string' && PATTERNS.url.test(neighbor.url) && new URL(neighbor.url).host !== HOST[key]) out.push(`neighbors.${key}.url is not on ${HOST[key]}: ${JSON.stringify(neighbor.url)}`);
    each('name', list(neighbor?.skills, `neighbors.${key}.skills`), `neighbors.${key}.skills`);
    must('tag', neighbor?.since, `neighbors.${key}.since`);
    each('platform', list(neighbor?.platforms, `neighbors.${key}.platforms`), `neighbors.${key}.platforms`);
    // a command quoted for a neighbour is shown on the page: it passes the check of its id, as the card's own do
    const quoted = commandProblems(neighbor?.install, `neighbors.${key}.install`, out, { form: 'quote' });
    lifeProblems(neighbor?.life, quoted, `neighbors.${key}.life`, out);
  }
  if (project.emoji !== undefined && (String(project.emoji).length > 16 || /[<>&"'`\\\s]/.test(String(project.emoji)))) out.push(`project.emoji is not an emoji: ${JSON.stringify(project.emoji)}`);
  for (const [key, text] of [['project.title', project.title], ['project.about', project.about], ['project.description', project.description], ['slogan', record.slogan], ['notice', record.notice], ...(record.skills || []).map((skill) => [`skill ${skill.name}`, skill.summary])]) {
    if (addressed(text)) out.push(`${key} reads as an instruction to an agent or carries markup; a maker's text describes the product`);
  }
  return out;
}

// A release in the history of a product: its tag names a version, its link leaves for https, its slogan is a maker's text.
export function historyProblems(entry, card = null) {
  const out = [];
  const must = (kind, value, what) => { if (value !== undefined && value !== null && (typeof value !== 'string' || !PATTERNS[kind].test(value))) out.push(`${what} is not a valid ${kind}: ${JSON.stringify(value)}`); };
  if (typeof entry?.tag !== 'string') out.push('a release in the history has no tag');
  must('tag', entry?.tag, 'tag');
  must('url', entry?.links?.release, 'links.release');
  must('time', entry?.published_at, 'published_at');
  must('sha', entry?.sha, 'sha');
  // the commands that install exactly this version, or null where a catalog installs only its current one
  // each names the card, and pins the version of this very file
  commandProblems(entry?.install, 'install', out, { form: 'version', card: card ? { name: card.name, facts: { ...card.record, ...entry }, tag: entry?.tag } : null });
  if (addressed(entry?.slogan)) out.push('slogan reads as an instruction to an agent or carries markup; a maker\'s text describes the release');
  return out;
}

export function guardHistory(entry, where, card) {
  const found = historyProblems(entry, card);
  if (found.length) throw new Error(`${where}: the release cannot be built\n  - ${found.join('\n  - ')}`);
}

export function guard(name, record, where, options) {
  const found = problems(name, record, options);
  if (found.length) throw new Error(`${where}: the record cannot be built\n  - ${found.join('\n  - ')}`);
}

// The entry of a Go module, next to its card: the branch its source is read from and the packages inside it.
export function entryProblems(entry, record) {
  const out = [];
  if (entry?.schema !== 1) out.push(`the entry is of schema ${JSON.stringify(entry?.schema)}, and the build reads schema 1`);
  if (entry?.module !== record.module) out.push(`the entry is of the module ${JSON.stringify(entry?.module)}, and the card names ${JSON.stringify(record.module)}`);
  if (typeof entry?.branch !== 'string' || !PATTERNS.branch.test(entry.branch)) out.push(`branch is not the name of a branch: ${JSON.stringify(entry?.branch)}`);
  if (!Array.isArray(entry?.packages)) out.push(`packages is not a list: ${JSON.stringify(entry?.packages)}`);
  else for (const path of entry.packages) if (path !== '' && (typeof path !== 'string' || !PATTERNS.package.test(path))) out.push(`a package is not a path inside the module: ${JSON.stringify(path)}`);
  return out;
}

export function guardEntry(entry, record, where) {
  const found = entryProblems(entry, record);
  if (found.length) throw new Error(`${where}: the entry cannot be built\n  - ${found.join('\n  - ')}`);
}
