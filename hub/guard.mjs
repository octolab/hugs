// What a record may put into a command, and what a maker's text may not do.
// Commands are built only from fields that pass these patterns: a record cannot smuggle shell into a plan.
// The tripwire on a maker's text is not a defence against injected instructions; it stops the obvious
// and makes the publisher look. The defence is the split itself: facts and plan in their own fields,
// the maker's words quoted and labelled, and a person's consent before anything runs.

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

// A command a record quotes for a neighbouring catalog is shown as a command, so it must have the shape that catalog builds itself.
const NAME = '[a-z0-9][a-z0-9._-]{0,63}'; const MODULE = '[a-z0-9][a-z0-9.-]*(?:/[A-Za-z0-9._~-]+)*'; const TAG = 'v?\\d+(?:\\.\\d+){0,3}(?:[.+-][0-9A-Za-z.+-]+)?';
const HOST = { install: 'install.octolab.org', brew: 'brew.octolab.org', vanity: 'go.octolab.org', skills: 'skills.octolab.org' };
const NEIGHBOR = {
  install: new RegExp(`^(?:curl -sSf|wget -qO-) https://install\\.octolab\\.org/${NAME} \\| sh -s -- -b ~/\\.local/bin(?: ${TAG})?$`),
  brew: new RegExp(`^brew install (?:--(?:formula|cask) )?octolab/tap/${NAME}$`),
  vanity: new RegExp(`^go (?:install|get) ${MODULE}@(?:${TAG}|latest)$`),
  skills: new RegExp(`^(?:claude plugin install|codex plugin add) ${NAME}@octolab$`),
};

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
export function problems(name, record, { nested = false } = {}) {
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
  each('module', list(record.main_packages, 'main_packages'), 'main package');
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
  for (const [key, neighbor] of Object.entries(record.neighbors || {})) {
    must('url', neighbor?.url, `neighbors.${key}.url`);
    // a record may point at a neighbouring catalog, never move it to another host
    if (HOST[key] && typeof neighbor?.url === 'string' && PATTERNS.url.test(neighbor.url) && new URL(neighbor.url).host !== HOST[key]) out.push(`neighbors.${key}.url is not on ${HOST[key]}: ${JSON.stringify(neighbor.url)}`);
    each('name', list(neighbor?.skills, `neighbors.${key}.skills`), `neighbors.${key}.skills`);
    for (const entry of list(neighbor?.install, `neighbors.${key}.install`)) {
      if (!NEIGHBOR[key] || typeof entry?.command !== 'string' || !NEIGHBOR[key].test(entry.command)) out.push(`neighbors.${key} quotes a command that catalog would not build: ${JSON.stringify(entry?.command)}`);
    }
  }
  if (project.emoji !== undefined && (String(project.emoji).length > 16 || /[<>&"'`\\\s]/.test(String(project.emoji)))) out.push(`project.emoji is not an emoji: ${JSON.stringify(project.emoji)}`);
  for (const [key, text] of [['project.title', project.title], ['project.about', project.about], ['project.description', project.description], ['slogan', record.slogan], ['notice', record.notice], ...(record.skills || []).map((skill) => [`skill ${skill.name}`, skill.summary])]) {
    if (addressed(text)) out.push(`${key} reads as an instruction to an agent or carries markup; a maker's text describes the product`);
  }
  return out;
}

// A release in the history of a product: its tag names a version, its link leaves for https, its slogan is a maker's text.
export function historyProblems(entry) {
  const out = [];
  const must = (kind, value, what) => { if (value !== undefined && value !== null && (typeof value !== 'string' || !PATTERNS[kind].test(value))) out.push(`${what} is not a valid ${kind}: ${JSON.stringify(value)}`); };
  if (typeof entry?.tag !== 'string') out.push('a release in the history has no tag');
  must('tag', entry?.tag, 'tag');
  must('url', entry?.links?.release, 'links.release');
  must('time', entry?.published_at, 'published_at');
  must('sha', entry?.sha, 'sha');
  if (addressed(entry?.slogan)) out.push('slogan reads as an instruction to an agent or carries markup; a maker\'s text describes the release');
  return out;
}

export function guardHistory(entry, where) {
  const found = historyProblems(entry);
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
