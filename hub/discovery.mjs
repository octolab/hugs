// Public twins have a common envelope. This is distinct from the publisher's input contract.
export function entity(item, version, url, sameAs, published) {
  const code = ['template', 'library', 'action', 'module', 'research'].includes(item.kind);
  const repository = item.repository && `https://github.com/${item.repository}`;
  return {
    ...(code ? { '@type': 'SoftwareSourceCode', version: version || undefined, codeRepository: repository || undefined }
      : { '@type': 'SoftwareApplication', softwareVersion: version || undefined, applicationCategory: 'DeveloperApplication' }),
    name: item.title || item.name, url: url || undefined, sameAs: sameAs || repository || undefined, datePublished: published || undefined,
    description: item.about || undefined, license: item.license || undefined,
  };
}

const string = { type: 'string' };
const optional = { type: ['string', 'null'] };
const array = (items) => ({ type: 'array', items });
const object = (properties) => ({ type: 'object', required: Object.keys(properties), properties });
const axis = { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' };
export const axes = { family: axis, theme: axis, series: axis };
const guide = { type: 'string', pattern: '^https://' };
export const guides = { type: 'object', minProperties: 1, additionalProperties: false, properties: { human: guide, agent: guide } };
export const references = { ...array(object({ id: string, passport: string, prose: object({ origin: { const: 'maker' }, title: string, about: string }) })), uniqueItems: true };
const grouped = (required, options) => {
  const shape = object(required);
  Object.assign(shape.properties, options);
  return shape;
};
const stop_if = array(object({ id: string, text: string }));
const ways = array(grouped({ id: string, with: string, install: string },
  { start: string, stop: string, update: string, remove: string, pin: string }));
const exact = array(object({ version: string, ways: array(object({ id: string, command: string })) }));
export const actions = {
  primary: {
    ...grouped({ kind: { enum: ['create-project', 'stop'] }, instructions: string, guide: optional }, { source: guide, agents: guide }),
    oneOf: [
      { required: ['source'], properties: { kind: { const: 'create-project' }, guide } },
      { properties: { kind: { const: 'stop' }, guide: { const: null }, source: false, agents: false } },
    ],
  },
  secondary: object({ kind: { enum: ['install-demo', 'add-dependency'] }, pick: string, ways: { ...ways, minItems: 1 }, exact, stop_if: { ...stop_if, minItems: 1 } }),
  exact,
};
// The default action and an opt-in alternative never compete for a reader's first command.
export const actionVariants = [
  { required: ['exact'], properties: { ways: { minItems: 1 }, primary: false, secondary: false } },
  { required: ['primary', 'secondary'], properties: { ways: { maxItems: 0 }, exact: false } },
];
const plan = { ...object({ ways, pick: string, platforms_by: string }), oneOf: actionVariants };
Object.assign(plan.properties, actions);
const listing = array(object({ page: string, record: string }));
const types = {
  catalog: { catalog: string, items: array(grouped({ page: string, record: string }, { ...axes, family: optional })), stop_if },
  record: { name: string, catalog: string, channel: string, version: optional, versions: array(string), plan, stop_if },
  line: { line: string, site: string, products: array(grouped({ name: string, passport: string }, axes)), stop_if },
  latest: { name: string, version: optional, channels: array(object({ id: string, version: optional })) },
  changelog: { url: string, items: listing, stop_if },
  'changelog-project': { project: object({ name: string }), items: listing, stop_if },
  announcement: { id: string, kind: string, tag: optional, project: object({ name: string }), published_at: string, stop_if },
  'release-notes': { repository: string, latest: string, items: listing, stop_if },
  'release-note': { tag: string, slogan: string, release: string, latest: { type: 'boolean' }, stop_if },
};

export function discover(texts, site, write) {
  const prefix = texts.has('_hub/feed.xml') ? '_hub/' : '';
  const urls = [];
  const docs = new Set();
  for (const [path, body] of texts) {
    if (!/(^|\/)(index|latest)\.json$/.test(path)) continue;
    const record = JSON.parse(body);
    const type = record.document;
    const schema = `${prefix}schema/${type}.v1.json`;
    if (!docs.has(type) && type !== 'product') {
      const shape = object({ schema: { const: 1 }, document: { const: type }, ...types[type] });
      if (type === 'line') shape.properties.series = array(object({ family: axis, slug: axis, members: references }));
      if (type === 'record') Object.assign(shape.properties, axes, { family: optional, guides });
      write(schema, `${JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', $id: `${site}/${schema}`, ...shape }, null, 2)}\n`);
    }
    docs.add(type);
    texts.set(path, `${JSON.stringify({ $schema: `${site}/${schema}`, ...record }, null, 2)}\n`);
    if (path.endsWith('index.json')) urls.push(`${site}/${path.slice(0, -10)}`);
  }
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.sort().map((url) => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`);
}

// The output schemas use this small subset. Check the emitted bytes, including nested
// requirements, without adding a package or fetching remote references during a build.
function validate(schema, value, field, fail) {
  if (schema === false) return fail(`${field} is forbidden`);
  if (schema.oneOf) {
    const matches = schema.oneOf.filter((option) => {
      let valid = true;
      validate(option, value, field, () => { valid = false; });
      return valid;
    });
    if (matches.length !== 1) fail(`${field} must match exactly one variant`);
  }
  const type = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (schema.type && ![schema.type].flat().includes(type) && !(schema.type === 'integer' && Number.isInteger(value))) return fail(`${field} has type ${type}`);
  if (Object.hasOwn(schema, 'const') && value !== schema.const) fail(`${field} must be ${schema.const}`);
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(`${field} has an invalid format`);
  if (schema.enum && !schema.enum.includes(value)) fail(`${field} has an unknown value`);
  if (type === 'object') {
    if (Object.keys(value).length < schema.minProperties) fail(`${field} has too few fields`);
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) {
      if (!Object.hasOwn(schema.properties, key)) fail(`${field} has unknown field ${key}`);
    }
    for (const key of schema.required || []) if (!Object.hasOwn(value, key)) fail(`${field} lacks ${key}`);
    for (const [key, child] of Object.entries(schema.properties || {})) {
      if (Object.hasOwn(value, key)) validate(child, value[key], `${field}.${key}`, fail);
    }
  }
  if (type === 'array') {
    if (value.length > schema.maxItems) fail(`${field} has too many entries`);
    if (value.length < schema.minItems) fail(`${field} has too few entries`);
    if (schema.items) value.forEach((v, i) => validate(schema.items, v, `${field}[${i}]`, fail));
  }
}

export function checkDiscovery(texts, files, say) {
  const site = texts.get('robots.txt')?.match(/Sitemap: (https?:\/\/[^/]+)\//)?.[1];
  if (!site) {
    if (texts.has('sitemap.xml')) say('robots.txt', 'missing sitemap directive');
    return;
  }
  if (!texts.has('llms.txt')) say('llms.txt', 'missing root discovery file');
  const map = texts.get('sitemap.xml') || '';
  const local = (path, target) => {
    // URL would silently clamp traversal above the site root.
    if (!/^(?:[a-z]+:|\/)/i.test(target)) {
      let depth = path.split('/').length - 1;
      for (const part of target.split(/[?#]/)[0].split('/')) {
        if (part === '..') depth--;
        else if (part && part !== '.') depth++;
        if (depth < 0) return say(path, `link escapes the site: ${target}`);
      }
    }
    const url = new URL(target, `${site}/${path}`);
    if (url.origin !== site) return;
    const file = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
    if (!files.has(file)) say(path, `missing local target ${target}`);
  };
  for (const [path, body] of texts) {
    if (path.endsWith('.md')) {
      const prose = body.replace(/^(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '');
      for (const [, href] of prose.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) local(path, href);
    }
    if (path.endsWith('llms.txt')) for (const [, href] of body.matchAll(/\]\(([^)]+)\)/g)) local(path, href);
    if (path.endsWith('feed.xml')) for (const [, href] of body.matchAll(/<link[^>]+href="([^"]+)"/g)) local(path, href);
    if (path.endsWith('index.html')) {
      for (const [, href] of body.matchAll(/<link rel="(?:alternate|describedby)"[^>]+href="([^"]+)"/g)) local(path, href);
      for (const [, src] of body.matchAll(/<meta property="og:image" content="([^"]+)"/g)) local(path, src);
      const url = `${site}/${path.slice(0, -10)}`;
      const listed = texts.has(`${path.slice(0, -10)}index.json`);
      if (map.includes(`<loc>${url}</loc>`) !== listed) say(path, 'wrong sitemap membership');
      if (listed && (!body.includes(`rel="canonical" href="${url}"`) || !body.includes(`rel="describedby" href="${site}/llms.txt"`))) say(path, 'missing canonical or discovery link');
    }
    if (!/(^|\/)(index|latest)\.json$/.test(path)) continue;
    let doc;
    try { doc = JSON.parse(body); } catch { say(path, 'invalid JSON'); continue; }
    if (!doc.$schema?.startsWith(`${site}/`)) say(path, 'no local schema');
    else {
      local(path, doc.$schema);
      const target = texts.get(doc.$schema.slice(site.length + 1));
      if (target) {
        const schema = JSON.parse(target);
        if (schema.$id !== doc.$schema) say(path, 'schema identity mismatch');
        validate(schema, doc, doc.document, (why) => say(path, why));
      }
    }
    for (const rule of doc.stop_if || []) {
      if (!rule.field) continue;
      // Changelogs carry announcements; plan and version-comparison stops
      // refer to delivery channels. They still apply to every delivery plan.
      const delivery = doc.document === 'product' && /^channels\[\]\.(plan\.|behind$)/.test(rule.field);
      let values = [delivery ? { ...doc, channels: doc.channels.filter((channel) => channel.type !== 'changelog') } : doc];
      for (const step of rule.field.split('.')) {
        const key = step.replace(/\[\]$/, '');
        if (values.some((value) => !Object.hasOwn(value || {}, key))) say(path, `unknown stop field ${rule.field}`);
        values = values.flatMap((value) => value?.[key] ?? []);
      }
    }
  }
  const seen = new Set();
  for (const [, url] of map.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (!url.startsWith(`${site}/`) || !texts.has(`${url.slice(site.length + 1)}index.json`) || seen.has(url)) say('sitemap.xml', `unexpected URL ${url}`);
    seen.add(url);
    local('sitemap.xml', url);
  }
}
