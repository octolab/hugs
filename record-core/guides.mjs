import { AXIS_VALUE, isUrl } from './fields.mjs';

export const file = '.github/hugs.json';
export const limit = 4096;
export class DeclarationError extends Error {
  constructor(field, message) {
    super(message);
    this.name = 'DeclarationError';
    this.field = field;
  }
}

export const refuse = (reason) => { throw new DeclarationError('project.guides', `${file}: ${reason}`); };
const path = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*(\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*\/?$/;

const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);

export function directory(url) {
  if (typeof url !== 'string' || !isUrl(url)
    || !URL.canParse(url)) refuse('project.guides needs a valid project.url (HTTPS)');
  const base = new URL(url);
  base.search = base.hash = '';
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  return base;
}

export function resolveGuides({ url, guides }) {
  const base = directory(url);
  if (!plain(guides) || !Object.keys(guides).length) refuse('expected human and/or agent guide paths');
  return Object.fromEntries(Object.entries(guides).map(([key, value]) => {
    if (!['human', 'agent'].includes(key) || typeof value !== 'string' || !path.test(value)) refuse('expected simple relative human and/or agent guide paths');
    return [key, new URL(value, base).href];
  }));
}

// A missing file has no value. An empty file, null or unknown property is a mistake.
export function additions(project, topics = [], bytes) {
  const fields = {};
  const series = (topics ?? []).filter((t) => t.startsWith('series--')).map((t) => t.slice(8));
  if (series.length) {
    if (series.length !== 1 || !AXIS_VALUE.test(series[0]) || !project.family || !AXIS_VALUE.test(project.family))
      throw new DeclarationError('project.series', 'project.series needs one series--<slug> and one family--<slug> topic');
    fields.series = series[0];
  }
  if (bytes !== undefined) {
    const shared = typeof SharedArrayBuffer !== 'undefined' && bytes instanceof SharedArrayBuffer;
    if (!ArrayBuffer.isView(bytes) && !(bytes instanceof ArrayBuffer) && !shared) {
      throw new TypeError('guideFile must contain bytes');
    }
    if (bytes.byteLength > limit) refuse('over 4096 bytes');
    let config;
    try { config = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
    catch { refuse('invalid UTF-8 JSON'); }
    if (!plain(config) || Object.keys(config).join() !== 'guides') refuse('expected only guides');
    resolveGuides({ ...project, guides: config.guides });
    fields.guides = config.guides;
  }
  return fields;
}
