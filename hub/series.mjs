import { attr, esc } from './shell.mjs';

export const key = ({ family, series }) => `${family}--${series}`;
export const label = ({ family, series }) => `${family} / ${series}`;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
export function groups(products) {
  const grouped = new Map();
  for (const p of products.filter((p) => p.series)) {
    if (!grouped.has(key(p))) grouped.set(key(p), { family: p.family, series: p.series, members: [] });
    grouped.get(key(p)).members.push(p);
  }
  for (const group of grouped.values()) group.members.sort((a, b) => compare(a.id, b.id));
  return [...grouped.values()].sort((a, b) => compare(key(a), key(b)));
}

export const reference = ({ id, name, title, about }, prefix = '') => ({
  id, passport: `${prefix}${name}/index.json`, prose: { origin: 'maker', title, about },
});

export function panel(members, prefix = '') {
  if (!members.length) return '';
  return `<ul class="series-list">${members.map((p) =>
    `<li><a class="accent" href="${attr(prefix + p.name)}/">${esc(p.title)}</a><p class="small muted">${esc(p.about)}</p></li>`).join('')}</ul>`;
}
export const links = (members, prefix = '') => members.flatMap((p) => [
  `- [${p.name}](${prefix}${p.name}/index.md)`, `  > ${p.about}`,
]);
