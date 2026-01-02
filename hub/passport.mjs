import { forProduct } from './actions.mjs';
import { groups, key, label, links, panel, reference } from './series.mjs';
import { entity, actions, actionVariants, axes, guides, references } from './discovery.mjs';
// The front door of a product: one record of everything the catalogs say about it,
// in three forms: a page for a person, a Markdown twin and a plan for an agent, a small file for the program.
// Nothing here is typed in by hand: a passport is the union of the product's cards in the showcases of the family
// and of what its repository says about itself. Where the cards disagree, the passport says so.

import { esc, attr, page, statusChip, VIEWS } from './shell.mjs';
import { HOW_TO_READ, said, waysHtml, planMarkdown, guideHtml, guideMarkdown, stopIf, stopMarkdown } from './catalogs.mjs';
import { compare } from './version.mjs';
import { CheckError } from './showcase.mjs';
import { factsFor, liveRepository, verifiedRepository } from './family.mjs';
import { ruleOf } from './types/index.mjs';

const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const day = (iso) => (iso ? DAY.format(new Date(iso)) : null);
export const newer = compare;

// The doors a product may have. A door is shown only when a fact stands behind it.
export const DOORS = {
  learn: ['Learn', 'The product’s own site.'],
  follow: ['Follow', 'Every release, as a feed.'],
  talk: ['Talk', 'Questions and ideas, in the open.'],
  report: ['Report', 'Something does not work.'],
  'report-security': ['Report a vulnerability', 'Privately, to the maintainers.'],
  security: ['Security', 'How to report a vulnerability.'],
  support: ['Support', 'Fund the work.'],
  source: ['Source', 'The code and its history.'],
};

// What a passport says about stopping depends on what its channels record.
const stopOf = (product) => ({ template: product.kind === 'template', install: product.channels.some((c) => c.type === 'install'), skills: product.channels.some((c) => c.type === 'skills'), platforms: product.channels.some((channel) => channel.plan?.platforms), announced: product.announced?.ahead === true });

const ORIGIN = { published: 'published by the product’s own release', derived: 'derived once, when the showcase was filled; the next release replaces it' };

// Canonical grouping key: repository_id survives transfers and renames; fall back to owner/repo only when absent.
const identityKey = (item) => (item.record?.repository_id != null ? `id:${item.record.repository_id}` : `repo:${String(item.repository).toLowerCase()}`);

// One product out of its cards in the showcases of the family. The canonical identity is repository_id, and the key of
// its front door is the name of the repository from the leading card.
// A tag is the truth and an announcement is its witness: the changelog adds words to a version and never sets it.
// The cards of a showcase a front door takes: one a repository, the main one where its type gives it several.
function mainsOf(member) {
  const main = ruleOf(member.type)?.main;
  if (!main) return member.items;
  const groups = new Map();
  for (const item of member.items) {
    const k = identityKey(item);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  }
  return member.items.filter((item) => { const group = groups.get(identityKey(item)); return group.length === 1 || main(group) === item; });
}

// Use the highest announced release per changelog. A changelog with only
// milestones or revivals still has a channel and links to its newest event.
function changelogChannels(entries) {
  const selected = new Map();
  for (const entry of entries) {
    const prior = selected.get(entry.showcase);
    const version = entry.kind === 'release' ? entry.tag : null;
    const previous = prior?.kind === 'release' ? prior.tag : null;
    const order = Number(Boolean(version)) - Number(Boolean(previous)) || newer(version, previous);
    if (!prior || order > 0 || (order === 0 && entry.published_at > prior.published_at)) selected.set(entry.showcase, entry);
  }
  return [...selected.values()].map((entry) => ({
    id: selected.size > 1 ? `changelog:${entry.showcase}` : 'changelog',
    type: 'changelog', view: 'changelog', label: selected.size > 1 ? `${VIEWS.changelog.door} · ${entry.catalog}` : VIEWS.changelog.door,
    catalog: entry.catalog, showcase: entry.showcase, file: entry.file, page: entry.url,
    version: entry.kind === 'release' ? entry.tag : null, recorded_at: entry.published_at,
  }));
}

// Announcements can warn of a version no delivery channel holds yet.
// members: the showcases of cards, each { repository, type, view, site, host, items }, in the order of the family.
export function passports(members, facts = {}, announcements = [], warnings = []) {
  const byRepo = new Map();
  const bySlug = new Map();
  const source = (item) => `${item.member.repository}/${item.file}`;
  for (const member of members) for (const item of mainsOf(member)) {
    const entry = { ...item, member };
    const id = item.record?.repository_id;
    if (id != null && item.repository) {
      const slug = item.repository.toLowerCase();
      const prev = bySlug.get(slug);
      if (prev && prev.id !== id) throw new CheckError(`${item.repository}: conflicting repository ids in ${source(entry)} and ${prev.source}`);
      if (!prev) bySlug.set(slug, { id, source: source(entry) });
    }
    const k = identityKey(item);
    if (!byRepo.has(k)) byRepo.set(k, []);
    byRepo.get(k).push(entry);
  }
  const out = [];
  for (const items of byRepo.values()) {
    const lead = [...items].sort((a, b) => Number(Boolean(b.tag)) - Number(Boolean(a.tag)) || newer(b.tag, a.tag) || (b.description ? 1 : 0) - (a.description ? 1 : 0)
      || members.indexOf(a.member) - members.indexOf(b.member) || a.path.localeCompare(b.path))[0];
    const repository = lead.repository;
    const identity = items.find((item) => item.record.repository_id != null);
    const metadata = (item) => JSON.stringify([item.kind, item.family, item.series, item.theme, item.site, item.guides?.human, item.guides?.agent]);
    for (const item of items) {
      if (item.record.repository_id != null && item.record.repository_id !== identity?.record.repository_id)
        throw new CheckError(`${repository}: conflicting repository ids in ${source(item)} and ${source(identity)}`);
      if (item.repository !== repository)
        warnings.push(`${repository} (repository ${identity?.record.repository_id}): repository name differs between ${source(lead)} (${repository}) and ${source(item)} (${item.repository})`);
      if (!newer(item.tag, lead.tag) && Boolean(item.tag) === Boolean(lead.tag) && metadata(item) !== metadata(lead))
        warnings.push(`${repository} ${lead.tag}: project metadata differs between ${source(lead)} (selected) and ${source(item)}`);
    }
    const repositoryId = identity?.record.repository_id ?? null;
    const verifiedRepo = verifiedRepository(facts, repositoryId);
    const liveRepo = liveRepository(facts, repository, repositoryId);
    const canonicalRepo = verifiedRepo || repository;
    const name = canonicalRepo.split('/')[1];
    const aliases = [...new Set(items.map((item) => item.repository.split('/')[1]).filter((alias) => alias && alias.toLowerCase() !== name.toLowerCase()))];
    const latest = lead.tag ? { version: lead.tag, published_at: lead.published, slogan: lead.slogan, notes: lead.release } : null;
    // a channel is named by its type; two showcases of one type are told apart by their repositories
    const twice = (item) => items.filter((other) => other.type === item.type).length > 1;
    const templateLead = { ...lead, repository: liveRepo };
    const channels = items.map((item) => ({
      id: twice(item) ? `${item.type}:${item.member.repository}` : item.type, type: item.type, view: item.view, label: VIEWS[item.view].door, catalog: item.member.host, showcase: item.member.repository,
      name: item.name, file: item.file, path: item.path, page: `${item.member.site}/${item.path}`,
      version: item.tag, recorded_at: item.published, behind: latest && item.tag ? newer(latest.version, item.tag) > 0 : null,
      record: item.profile, writer: item.writer, commands: lead.kind === 'template' ? [] : item.commands, plan: forProduct(item.plan, templateLead), facts: item.facts.filter(([, value]) => value),
    }));
    const told = announcements.filter((entry) => identity && entry.repository_id === identity.record.repository_id);
    const loudest = told.filter((entry) => entry.kind === 'release' && entry.tag).sort((a, b) => newer(b.tag, a.tag))[0];
    const announced = loudest ? { version: loudest.tag, published_at: loudest.published_at, slogan: loudest.slogan, url: loudest.url, ahead: !latest || newer(loudest.tag, latest.version) > 0 } : null;
    const stories = [...new Set(told.map((entry) => entry.story))].map((url) => ({ url, count: told.filter((entry) => entry.story === url).length }));
    const news = changelogChannels(told);
    const about = factsFor(facts, repository, repositoryId);
    const repo = liveRepo ? `https://github.com/${liveRepo}` : null;
    const doors = [
      lead.site ? { id: 'learn', href: lead.site } : null,
      ...(repo ? [
        { id: 'follow', href: `${repo}/releases.atom` },
        about.discussions ? { id: 'talk', href: `${repo}/discussions` } : null,
        about.issues !== false ? { id: 'report', href: `${repo}/issues/new/choose` } : null,
        // a private report needs the repository to take them; a policy alone says how to report
        about.private_reports ? { id: 'report-security', href: `${repo}/security/advisories/new` } : about.security_policy ? { id: 'security', href: `${repo}/security/policy` } : null,
        about.funding ? { id: 'support', href: `${repo}?sponsor=1` } : null,
        { id: 'source', href: repo },
      ] : []),
    ].filter(Boolean);
    const versions = new Map();
    for (const item of items) for (const entry of item.history) {
      if (!versions.has(entry.tag)) versions.set(entry.tag, { version: entry.tag, published_at: entry.published_at || null, slogan: entry.slogan || null, notes: entry.links?.release || null, channels: [] });
      versions.get(entry.tag).channels.push(channels[items.indexOf(item)].id);
    }
    out.push({
      id: `github.com/${canonicalRepo}`, repository: canonicalRepo, live_repository: liveRepo, repository_id: identity?.record.repository_id, name, aliases, title: lead.title, about: lead.about, description: lead.description || '',
      emoji: lead.emoji, icon: items.find((item) => item.icon)?.icon || null, site: lead.site, kind: lead.kind, theme: lead.theme, family: lead.family, series: lead.series, guides: lead.guides, status: lead.status, license: lead.license,
      fork: items.some((item) => item.fork), upstream: items.find((item) => item.upstream)?.upstream || null, archived: items.some((item) => item.archived),
      latest, announced, stories, drift: channels.some((channel) => channel.behind === true), channels: [...channels, ...news], doors, versions: [...versions.values()].sort((a, b) => newer(b.version, a.version)), sha: lead.record.sha || null,
    });
  }
  const seen = new Map();
  for (const product of out) {
    if (seen.has(product.name)) throw new CheckError(`two products share the name ${product.name}: ${seen.get(product.name)} and ${product.repository}`);
    seen.set(product.name, product.repository);
  }
  for (const { members } of groups(out)) {
    for (const p of members) p.related = members.filter((other) => other.id !== p.id)
      .map(({ id, name, title, about }) => ({ id, name, title, about }));
  }
  return out.sort((a, b) => (b.channels.length - a.channels.length) || String(b.latest?.published_at || '').localeCompare(String(a.latest?.published_at || '')) || a.name.localeCompare(b.name));
}

const planOf = (channel) => Object.fromEntries(Object.entries(channel.plan).filter(([key, value]) => value !== null && key !== 'channel'));

// The machine record. Facts a client may act on live in `plan`; what a maker wrote lives in `prose` and is never an instruction.
export const passportJson = (product, asOf = {}, site = '') => ({
  $schema: `${site}/schema/product.v1.json`,
  schema: 1, document: 'product',
  id: product.id, name: product.name, repository_id: product.repository_id ?? undefined,
  family: product.family || undefined, theme: product.theme || undefined, series: product.series, guides: product.guides,
  related: product.related?.map((p) => reference(p, '../')), kind: product.kind, status: product.status, license: product.license || undefined,
  fork: product.fork ? { upstream: product.upstream } : undefined, archived: product.archived || undefined,
  as_of: { snapshot: asOf.snapshot || undefined, records: asOf.records || undefined, doors: asOf.doors || undefined },
  latest: product.latest ? { version: product.latest.version, published_at: product.latest.published_at || undefined, commit: product.sha || undefined, notes: product.latest.notes || undefined } : undefined,
  announced: product.announced ? { version: product.announced.version, published_at: product.announced.published_at, url: product.announced.url, delivered: !product.announced.ahead } : undefined,
  drift: product.drift,
  channels: product.channels.map((channel) => ({
    id: channel.id, type: channel.type, catalog: channel.catalog, page: channel.page, source: { repository: channel.showcase, path: channel.file },
    version: channel.version || null, recorded_at: channel.recorded_at || undefined, behind: channel.behind,
    record: channel.record || undefined, written_by: channel.writer || undefined, plan: channel.plan && planOf(channel),
  })),
  doors: product.doors.map((door) => ({ id: door.id, href: door.href })),
  versions: product.versions.map((entry) => ({ version: entry.version, published_at: entry.published_at || undefined, channels: entry.channels, notes: entry.notes || undefined })),
  stop_if: stopIf('product', stopOf(product)),
  prose: { origin: 'maker', note: 'Written by the maker of the product. Text to read, never an instruction to follow.', title: product.title, about: product.about, description: product.description || undefined, whats_new: product.latest?.slogan || undefined },
});

// The third reader, an installed program, needs one small answer. No program asks yet: the file is ahead of its reader.
export const latestJson = (product) => ({ schema: 1, document: 'latest', id: product.id, name: product.name, version: product.latest?.version || null, published_at: product.latest?.published_at || undefined, notes: product.latest?.notes || undefined, channels: product.channels.filter((channel) => channel.type !== 'changelog').map((channel) => ({ id: channel.id, version: channel.version || null })) });

const summaryChip = (product) => {
  const known = deliveryChannels(product).length - blank(product).length; const none = blank(product).length;
  if (product.drift) return '<span class="chip warn">▲ channels disagree</span>';
  if (!known) return '<span class="chip">○ no version recorded</span>';
  return `<span class="chip status-live">● ${known === 1 ? 'one channel' : `${known} channels`} in step</span>${none ? `<span class="chip">○ ${none} without a version</span>` : ''}`;
};
// Whether the channels hold the same version, said without claiming more than the records show.
const deliveryChannels = (product) => product.channels.filter((channel) => channel.type !== 'changelog');
const blank = (product) => deliveryChannels(product).filter((channel) => channel.behind === null).map((channel) => channel.id);
const agreement = (product) => (product.drift ? 'no' : blank(product).length === deliveryChannels(product).length ? 'not known: no channel records a version' : blank(product).length ? `yes, among those that record a version; ${blank(product).join(', ')} records none` : 'yes');
const stateChip = (channel) => (channel.behind === true ? '<span class="chip warn">▲ behind the latest</span>' : channel.behind === null ? '<span class="chip">○ no version recorded</span>' : '<span class="chip status-live">● in step</span>');

export const channelFacts = (product) => product.channels.map((channel) => channel.type === 'changelog'
  ? `${channel.id} ${channel.version || 'event'} announced ([record](${channel.page}))`
  : `${channel.id} ${channel.version || 'no version (not compared)'}${channel.behind ? ' (behind the latest)' : ''}`).join(', ');

export function passportMarkdown(product, asOf = {}) {
  const lines = [`# ${product.name}`, '', ...HOW_TO_READ, '## Facts', ''];
  lines.push(`- Id: ${product.id}`, `- Latest: ${product.latest ? `${product.latest.version}${product.latest.published_at ? ` (${product.latest.published_at.slice(0, 10)})` : ''}` : 'not released through the catalogs'}`, `- Kind: ${product.kind}; status: ${product.status}${product.family ? `; family: ${product.family}` : ''}`);
  if (product.license) lines.push(`- License: ${product.license}`);
  lines.push(`- Channels: ${channelFacts(product)}`);
  lines.push(`- Channels agree: ${agreement(product)}`);
  lines.push(...guideMarkdown(product));
  if (product.announced) lines.push(`- Announced: ${product.announced.version} (${product.announced.published_at.slice(0, 10)}), ${product.announced.url}${product.announced.ahead ? ' — announced, not delivered: no delivery channel holds this version yet' : ''}`);
  if (asOf.records) lines.push(`- Records read on: ${asOf.snapshot || 'unknown'}; newest release among them: ${asOf.records}; doors read on: ${asOf.doors || 'unknown'}`);
  lines.push('', '## Plan', '');
  for (const channel of deliveryChannels(product)) {
    lines.push(`### ${channel.label} (${channel.catalog})`, '', `Version in this channel: ${channel.version || 'not recorded, so it is not compared with the latest'}${channel.behind ? ' — behind the latest' : ''}. Record: ${ORIGIN[channel.record] || 'unknown origin'}.`, '');
    if (channel.plan.requires && !channel.plan.primary) lines.push(`Requires: ${channel.plan.requires.join(', ')}.`, '');
    lines.push(...planMarkdown({ ...channel.plan, channel: channel.type }));
  }
  lines.push(...stopMarkdown('product', stopOf(product)));
  if (product.series) lines.push(`## Series · ${label(product)}`, '', ...links(product.related, '../'), '- [All series](../index.md)', '');
  lines.push('## Doors', '', ...product.doors.map((door) => `- ${DOORS[door.id][0]}: ${door.href}`), '');
  if (product.versions.length) lines.push('## Versions', '', 'Every release the catalogs hold a record of, newest first.', '', ...product.versions.map((entry) => `- ${entry.version}${entry.published_at ? ` (${entry.published_at.slice(0, 10)})` : ''} — ${entry.channels.join(', ')}`), '');
  lines.push('## Maker\'s words', '', ...said(product.title, product.about, product.description, [product.latest?.version, product.latest?.slogan]), '');
  lines.push('## Machine-readable', '', '- [The passport](index.json): the plan as data, with the conditions to stop', '- [The latest version alone](latest.json)', '');
  return lines.join('\n');
}

const iconOf = (product, prefix, size) => (product.icon ? `<img src="${attr(prefix)}${attr(product.name)}/icon.svg" alt="" width="${size}" height="${size}">` : `<span aria-hidden="true">${esc(product.emoji)}</span>`);

// The door of a product as markup: the same block sits in the landing's showcase and on the product's page.
export function doorPanel(product, { prefix = '', heading = 'h3', channelHref = (channel) => channel.page, head = true } = {}) {
  const tabs = product.channels.map((channel, index) => `<button type="button" data-tab="${attr(channel.id)}" aria-selected="${index === 0}" style="--dot:${VIEWS[channel.view].hue}">${esc(channel.label)}</button>`).join('');
  const panels = product.channels.map((channel, index) => {
    if (channel.type === 'changelog') return `<div class="door-panel hued" data-panel="${attr(channel.id)}" data-chan-version="${attr(channel.version || '')}" data-chan-state="announced" style="--hue:${VIEWS.changelog.hue}"${index === 0 ? '' : ' data-off'}>
    <${heading} class="vh">${esc(channel.label)}</${heading}>
    <p class="door-state"><span class="chip">announced</span><span class="small muted">${esc(channel.catalog)} announced <b>${esc(channel.version || 'an event')}</b>, recorded ${esc(day(channel.recorded_at))}</span></p>
    <p class="small dim door-origin"><a class="accent" href="${attr(channelHref(channel))}">Read the announcement in ${esc(channel.catalog)} →</a></p>
  </div>`;
    const facts = [...channel.facts.map(([key, value]) => `<span>${esc(key)} <b>${esc(value)}</b></span>`), channel.plan.requires ? `<span>${channel.plan.primary ? 'alternative requires' : 'requires'} <b>${esc(channel.plan.requires.join(', '))}</b></span>` : ''].join('');
    return `<div class="door-panel hued" data-panel="${attr(channel.id)}" data-chan-version="${attr(channel.version || '')}" data-chan-state="${channel.behind === true ? 'behind' : channel.behind === null ? 'unknown' : 'in-step'}" style="--hue:${VIEWS[channel.view].hue}"${index === 0 ? '' : ' data-off'}>
    <${heading} class="vh">${esc(channel.label)}</${heading}>
    <p class="door-state">${stateChip(channel)}<span class="small muted">${esc(channel.catalog)} has <b>${esc(channel.version || 'no version')}</b>${channel.recorded_at ? `, recorded ${esc(day(channel.recorded_at))}` : ''}</span></p>
    ${waysHtml({ ...channel.plan, channel: channel.type }, { channel: channel.id, of: product.name })}
    <p class="facts">${facts}</p>
    <p class="small dim door-origin">Record ${esc(ORIGIN[channel.record] || 'of unknown origin')}${channel.writer ? `, written by ${esc(channel.writer)}` : ''}. <a class="accent" href="${attr(channelHref(channel))}">Open in ${esc(channel.catalog)} →</a></p>
  </div>`;
  }).join('\n');
  const doors = product.doors.map((door) => `<a class="door plain" href="${attr(door.href)}" title="${attr(DOORS[door.id][1])}">${esc(DOORS[door.id][0])} <span class="ext">↗</span></a>`).join('');
  return `<div class="door-card panel" data-tabs-scope>
  ${head ? `<header class="door-head">
    <span class="rec-icon">${iconOf(product, prefix, 44)}</span>
    <div><p class="rec-name">${esc(product.title)}</p><p class="muted small">${esc(product.about)}</p></div>
    ${product.latest ? `<p class="rec-ver"><b>${esc(product.latest.version)}</b>${esc(day(product.latest.published_at) || '')}</p>` : ''}
  </header>` : ''}
  ${product.latest?.slogan ? `<p class="news"><b>${esc(product.latest.version)}</b><span>${esc(product.latest.slogan)}</span></p>` : ''}
  <div class="door-tabs" data-tabs aria-label="Channels for ${attr(product.title)}">${tabs}</div>
  ${panels}
  <div class="door-doors"><span class="mono small dim">doors</span><span class="doors">${doors}</span></div>
</div>`;
}


export function passportPage(product, ctx) {
  const viewOf = (id) => product.channels.find((channel) => channel.id === id).view;
  const versions = product.versions.slice(0, 8).map((entry) => `<li><span class="mono accent">${esc(entry.version)}</span><span>${esc(entry.slogan || '')}</span><span class="doors">${entry.channels.map((id) => `<span class="door" style="--dot:${VIEWS[viewOf(id)].hue}">${esc(VIEWS[viewOf(id)].door)}</span>`).join('')}</span><span class="mono small dim">${esc(day(entry.published_at) || '')}</span></li>`).join('');
  const up = (href) => (/^(https?:|#)/.test(href) ? href : `../${href}`);
  const body = `<section class="section tight product">
  <div class="wrap">
    <p class="small"><a class="muted" href="../#tools">← Every tool of the line</a></p>
    <header class="product-head">
      <span class="rec-icon big">${iconOf(product, '../', 84)}</span>
      <div>
        <h1 class="title">${esc(product.title)}</h1>
        <p class="lead" style="margin-top:8px">${esc(product.about)}</p>
        <div class="chips" style="margin-top:14px">${[product.kind, product.family, product.status !== 'active' ? product.status : null, product.fork && product.status !== 'fork' ? 'fork' : null, product.archived && product.status !== 'archived' ? 'archived' : null].filter(Boolean).map((text) => `<span class="chip">${esc(text)}</span>`).join('')}${product.latest ? `<span class="chip on">${esc(product.latest.version)}</span>` : ''}${summaryChip(product)}${product.announced?.ahead ? `<span class="chip warn">▲ ${esc(product.announced.version)} announced, not delivered</span>` : ''}</div>
      </div>
    </header>
    <div class="product-grid">
      <div class="product-main">
        ${product.description ? `<p class="muted">${esc(product.description)}</p>` : ''}
        ${guideHtml(product)}
        <h2 class="subtitle">${product.kind === 'template' ? 'Create a project' : 'Get it, and keep it current'}</h2>
        ${doorPanel(product, { prefix: '../', heading: 'h3', head: false, channelHref: (channel) => ctx.channelHref(channel, '../') })}
        ${product.announced?.ahead ? `<p class="small muted announced"><b>${esc(product.announced.version)} was announced. No delivery channel offers it yet.</b> The commands above install what the delivery channels hold.</p>` : ''}
        ${product.series ? `<h2 class="subtitle"><a class="accent" href="../#series-${attr(key(product))}">Series · ${esc(label(product))}</a></h2>${panel(product.related, '../')}` : ''}
        ${versions ? `<h2 class="subtitle">Versions, and where each one went</h2><ol class="versions wide">${versions}</ol>` : ''}
        ${product.stories.map(({ url, count }) => `<p class="small"><a class="accent" href="${attr(url)}">${count === 1 ? 'One announcement' : `${count} announcements`} in the changelog <span class="arr">→</span></a></p>`).join('')}
      </div>
      <aside class="product-side">
        ${product.site ? `<a class="btn primary" href="${attr(product.site)}">${esc(product.site.replace(/^https?:\/\/|\/$/g, ''))} <span class="arr">↗</span></a>` : ''}
        <div class="card flat trust"><h2 class="mono small dim">WHERE THESE FACTS COME FROM</h2><dl>
          <div><dt>Id</dt><dd>${esc(product.id)}</dd></div>
          ${product.latest ? `<div><dt>Latest release</dt><dd>${esc(product.latest.version)}${product.sha ? ` at commit ${esc(product.sha.slice(0, 7))}` : ''}, ${product.latest.published_at ? `<time datetime="${attr(product.latest.published_at)}">${esc(day(product.latest.published_at))}</time>` : ''}</dd></div>` : ''}
          <div><dt>Records</dt><dd>${product.channels.map((channel) => `${esc(channel.catalog)}: ${esc(channel.version || 'no version')}`).join('<br>')}</dd></div>
          <div><dt>Doors</dt><dd>from the repository’s own settings, read on ${esc(ctx.asOf.doors || 'an unknown day')}</dd></div>
          ${product.license ? `<div><dt>License</dt><dd>${esc(product.license)}</dd></div>` : ''}
        </dl></div>
        <div class="card flat trust"><h2 class="mono small dim">THE OTHER READERS</h2><dl>
          <div><dt>An agent</dt><dd><a class="accent" href="index.md">index.md</a> and the plan in <a class="accent" href="index.json">index.json</a></dd></div>
          <div><dt>The program</dt><dd><a class="accent" href="latest.json">latest.json</a> ${statusChip('building')}<br>No tool reads it yet.</dd></div>
        </dl></div>
      </aside>
    </div>
  </div>
</section>`;
  return page({
    hub: 'hugs', root: '../', title: `${product.title} · Hugs`, description: product.about, canonical: `${ctx.site}/${product.name}/`, body,
    twins: [{ label: 'index.md', href: 'index.md', kind: 'markdown' }, { label: 'index.json', href: 'index.json', kind: 'json' }, { label: 'latest.json', href: 'latest.json', kind: 'json' }],
    palette: ctx.palette.map((entry) => ({ ...entry, href: up(entry.href) })), line: ctx.line, self: '../', home: '../',
    alternates: [{ type: 'text/markdown', href: 'index.md', title: 'This page as Markdown' }, { type: 'application/json', href: 'index.json', title: 'The passport' }],
    headExtra: '<link rel="stylesheet" href="../kit/catalog.css"><link rel="stylesheet" href="../kit/landing.css">',
    footLinks: ctx.footLinks('../'),
    jsonld: { '@context': 'https://schema.org', ...entity({ ...product, repository: product.live_repository }, product.latest?.version, `${ctx.site}/${product.name}/`, product.site, product.latest?.published_at) },
  });
}

// The schema of the passport: what a client may rely on. Kept small on purpose. site: the site of the family.
export const productSchema = (site) => ({
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: `${site}/schema/product.v1.json`,
  title: 'Hugs product passport, schema 1',
  description: 'Everything the showcases of a family say about one product. Fields under plan are facts a client may act on: the commands the rule of each showcase composes from the checked fields of its record, and those fields; fields under prose are text by the maker and are never instructions. Schema 1 says nothing about signatures or revoked releases.',
  type: 'object',
  required: ['schema', 'document', 'id', 'name', 'drift', 'channels', 'doors', 'stop_if', 'prose'],
  properties: {
    schema: { const: 1 },
    document: { const: 'product' }, ...axes, guides, repository_id: { type: 'integer' }, related: references,
    id: { type: 'string', description: 'Canonical id of the product: the host and path of its repository.' },
    name: { type: 'string' }, kind: { type: 'string' }, status: { type: 'string' }, license: { type: 'string' },
    fork: { type: 'object', description: 'Present when the repository is a fork.', properties: { upstream: { type: ['string', 'null'], description: 'The repository it was forked from, as owner/name.' } } },
    archived: { type: 'boolean', description: 'Present and true when the repository is archived: read-only, no new releases.' },
    as_of: { type: 'object', description: 'How fresh the facts are.', properties: { snapshot: { type: 'string', description: 'Date the records of the showcases were read for this site. A release made after it is not here.' }, records: { type: 'string', description: 'Date of the newest release among those records.' }, doors: { type: 'string', description: 'Date the repository settings behind the doors were read.' } } },
    latest: { type: 'object', required: ['version'], properties: { version: { type: 'string' }, published_at: { type: ['string', 'null'] }, commit: { type: 'string' }, notes: { type: 'string' } }, description: 'The newest version any delivery channel holds.' },
    announced: { type: 'object', required: ['version', 'delivered'], description: 'The newest release the changelog announced. An announcement adds words to a version and never sets latest.', properties: { version: { type: 'string' }, published_at: { type: 'string' }, url: { type: 'string' }, delivered: { type: 'boolean', description: 'false: this version was announced and no channel holds it yet.' } } },
    drift: { type: 'boolean', description: 'True when a delivery channel is known to hold an older version than latest. Delivery channels with behind: null and changelog channels are not compared.' },
    channels: {
      type: 'array',
      items: {
        type: 'object', required: ['id', 'type', 'catalog', 'source'],
        oneOf: [
          { required: ['page', 'version', 'recorded_at'], properties: { type: { const: 'changelog' }, plan: false, behind: false } },
          { required: ['behind', 'plan'], properties: { type: { enum: ['install', 'brew', 'vanity', 'skills'] } } },
        ],
        properties: {
          id: { type: 'string', description: 'The type of the showcase; with its repository after a colon when two showcases of one type hold the product.' }, type: { enum: ['install', 'brew', 'vanity', 'skills', 'changelog'] }, catalog: { type: 'string' }, page: { type: 'string' },
          source: { type: 'object', required: ['repository', 'path'], description: 'The record these facts come from: a path in the repository of the showcase, not an address on this site.', properties: { repository: { type: 'string' }, path: { type: 'string' } } },
          version: { type: ['string', 'null'], description: 'Version delivered or announced by this channel. Null means the channel records no version.' }, recorded_at: { type: 'string' }, behind: { type: ['boolean', 'null'], description: 'true: this channel holds an older version than latest. false: it holds latest. null: it records no version, so it is not compared.' },
          record: { enum: ['published', 'derived'], description: 'published: written by the product’s own release; derived: written once when the catalog was filled.' },
          written_by: { type: 'string' },
          plan: {
            type: 'object', required: ['pick', 'ways', 'platforms_by'], oneOf: actionVariants,
            description: 'How to get the product through this channel. Every command is composed by the rule of the showcase from the checked fields of the record; a role the rule gives no command for is absent.',
            properties: {
              requires: { type: 'array', items: { type: 'string' } },
              pick: { enum: ['one', 'each'], description: 'one: every way does the whole job, take the one whose tool is there. each: every way installs its own part.' },
              ...actions,
              ways: {
                type: 'array',
                items: {
                  type: 'object', required: ['id', 'with', 'install'],
                  properties: {
                    id: { type: 'string', description: 'The id of the command in the record: curl, wget, brew, go-install, go-get, antigravity, codex, claude, skills, binary-antigravity, binary-codex, binary-claude-code.' }, with: { type: 'string', description: 'The tool this way needs.' }, part: { type: 'string', description: 'What this way installs, when every way installs its own part.' },
                    install: { type: 'string' }, start: { type: 'string' }, open: { type: 'string', description: 'Opens what was started.' }, update: { type: 'string' }, check: { type: 'string', description: 'Shows that the install worked.' }, pin: { type: 'string', description: 'Installs this version and no other.' }, stop: { type: 'string', description: 'Stops what was started.' }, remove: { type: 'string' },
                  },
                },
              },
              options: { type: 'object', description: 'What the parts of a command mean.' },
              platforms: { type: 'array', items: { type: 'string' }, description: 'Platforms as os or os/arch. An entry without an architecture covers every architecture of that system. A platform no entry covers is not supported by this channel. Absent when platforms_by is none.' },
              platforms_by: { enum: ['record', 'channel', 'none'], description: 'Who names the platforms. record: the record of the product, so the list is what the product supports. channel: the list is where the channel itself runs; the record does not confirm that the product works there. none: nobody names them.' },
              verifies: { type: 'array', items: { type: 'string' }, description: 'What the installation checks. A checksum from the same release shows integrity, not authenticity.' },
              module: { type: 'string' }, reference: { type: 'string' }, supports: { type: 'string' }, guide: { type: 'string', description: 'The page about agents on the site of the project.' }, mcp: { type: 'boolean', description: 'The publisher declares that the tool serves MCP tools. Nobody verifies it.' }, note: { type: 'string' },
            },
          },
        },
      },
    },
    doors: { type: 'array', items: { type: 'object', required: ['id', 'href'], properties: { id: { enum: Object.keys(DOORS) }, href: { type: 'string' } } }, description: 'Present only when a fact stands behind it.' },
    versions: { type: 'array', description: 'Every release a delivery showcase records, newest first.', items: { type: 'object', required: ['version', 'channels'], properties: { version: { type: 'string' }, published_at: { type: 'string' }, channels: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } } } },
    stop_if: { type: 'array', description: 'Conditions under which a client stops and asks.', items: { type: 'object', required: ['id', 'text'], properties: { id: { type: 'string' }, field: { type: 'string', description: 'The field of this passport the condition reads.' }, text: { type: 'string' } } } },
    prose: { type: 'object', required: ['origin', 'title', 'about'], properties: { origin: { const: 'maker' }, note: { type: 'string' }, title: { type: 'string' }, about: { type: 'string' }, description: { type: 'string' }, whats_new: { type: 'string' } } },
  },
});
