// One order of versions for the whole build, by the rules of Semantic Versioning:
// build metadata does not count, a pre-release comes before its release, numbers compare as numbers.

const split = (tag) => {
  const text = String(tag || '').replace(/^v/, '').split('+')[0];
  const cut = text.indexOf('-');
  return {
    core: (cut < 0 ? text : text.slice(0, cut)).split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : 0)),
    pre: cut < 0 ? null : text.slice(cut + 1).split('.'),
  };
};

// 1 when a is newer than b, -1 when it is older, 0 when they name the same release.
export function compare(a, b) {
  const x = split(a); const y = split(b);
  for (let i = 0; i < Math.max(x.core.length, y.core.length); i += 1) {
    const step = (x.core[i] || 0) - (y.core[i] || 0);
    if (step) return step > 0 ? 1 : -1;
  }
  if (!x.pre || !y.pre) return x.pre ? -1 : y.pre ? 1 : 0;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i += 1) {
    const p = x.pre[i]; const q = y.pre[i];
    if (p === q) continue;
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p); const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) > Number(q) ? 1 : -1;
    if (pn !== qn) return pn ? -1 : 1;
    return p > q ? 1 : -1;
  }
  return 0;
}
