// The front door of a product: one record of everything the catalogs say about it,
// in three forms: a page for a person, a Markdown twin and a plan for an agent, a small file for the program.
// Nothing here is typed in by hand: a passport is the union of the product's records in the catalogs
// and of what its repository says about itself. Where the records disagree, the passport says so.

import { esc, attr, words, page, statusChip, HUBS, HUB_ORDER, SITE } from './shell.mjs';
import { HOW_TO_READ, said, rows, waysHtml, planMarkdown, stopIf, stopMarkdown, pathOf } from './catalogs.mjs';
import { compare } from './version.mjs';

const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const day = (iso) => (iso ? DAY.format(new Date(iso)) : null);
const CHANGELOG_URL = `https://${HUBS.changelog.domain}/`;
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
const stopOf = (product) => ({ platforms: product.channels.some((channel) => channel.plan.platforms), announced: product.announced?.ahead === true });

// Where a product's page lives in a catalog: what another record of the same product says, else the address the
// catalog gives the record. The root module of go.octolab.org is the catalog's own front page.
const KEY = { install: 'install', brew: 'brew', go: 'vanity', skills: 'skills' };
const last = (path) => path.replace(/\/+$/, '').split('/').pop();
const pageOf = (item, items) => {
  const own = `https://${HUBS[item.hub].domain}/${item.hub === 'go' && item.record.module === HUBS.go.domain ? '' : pathOf(item.hub, item.name, item.record)}`;
  // another record of the product may say where its page is in this catalog, as long as it is the page of this very record
  const hint = items.map((other) => other.neighbors?.[KEY[item.hub]]?.url).find((url) => url && [last(item.name), last(own)].includes(last(new URL(url).pathname)));
  return hint || own;
};
const ORIGIN = { published: 'published by the product’s own release', derived: 'derived once, when the catalog was filled; the next release replaces it' };

// One product out of its records in the catalogs. The canonical id is the repository.
// A tag is the truth and an announcement is its witness: the changelog adds words to a version and never sets it.
// What it can add is a warning: a version that was announced and that no channel holds yet.
export function passports(catalogs, facts = {}, announcements = []) {
  const byRepo = new Map();
  for (const hub of HUB_ORDER) for (const item of catalogs[hub] || []) {
    if (!item.repository) continue;
    if (!byRepo.has(item.repository)) byRepo.set(item.repository, []);
    byRepo.get(item.repository).push(item);
  }
  const out = [];
  for (const [repository, items] of byRepo) {
    const lead = [...items].sort((a, b) => newer(b.tag, a.tag) || (b.description ? 1 : 0) - (a.description ? 1 : 0))[0];
    const latest = lead.tag ? { version: lead.tag, published_at: lead.published, slogan: lead.slogan, notes: lead.release } : null;
    const channels = items.map((item) => ({
      id: item.hub, label: HUBS[item.hub].door, catalog: HUBS[item.hub].domain, name: item.name, path: item.path, page: pageOf(item, items),
      version: item.tag, recorded_at: item.published, behind: latest && item.tag ? newer(latest.version, item.tag) > 0 : null,
      record: item.profile, publisher: item.publisher, commands: item.commands, plan: item.plan, facts: item.facts.filter(([, value]) => value),
    }));
    const told = announcements.filter((entry) => entry.repository === repository);
    const loudest = told.filter((entry) => entry.type === 'release' && entry.tag).sort((a, b) => newer(b.tag, a.tag))[0];
    const announced = loudest ? { version: loudest.tag, published_at: loudest.published_at, slogan: loudest.slogan, url: loudest.canonical || `${CHANGELOG_URL}${loudest.path}`, ahead: !latest || newer(loudest.tag, latest.version) > 0 } : null;
    const story = told.length ? { project: told[0].project.name, count: told.length } : null;
    const about = facts[repository] || {};
    const repo = `https://github.com/${repository}`;
    const doors = [
      lead.site ? { id: 'learn', href: lead.site } : null,
      { id: 'follow', href: `${repo}/releases.atom` },
      about.discussions ? { id: 'talk', href: `${repo}/discussions` } : null,
      about.issues !== false ? { id: 'report', href: `${repo}/issues/new/choose` } : null,
      // a private report needs the repository to take them; a policy alone says how to report
      about.private_reports ? { id: 'report-security', href: `${repo}/security/advisories/new` } : about.security_policy ? { id: 'security', href: `${repo}/security/policy` } : null,
      about.funding ? { id: 'support', href: `${repo}?sponsor=1` } : null,
      { id: 'source', href: repo },
    ].filter(Boolean);
    const versions = new Map();
    for (const item of items) for (const entry of item.history) {
      if (!versions.has(entry.tag)) versions.set(entry.tag, { version: entry.tag, published_at: entry.published_at || null, slogan: entry.slogan || null, notes: entry.links?.release || null, channels: [] });
      versions.get(entry.tag).channels.push(item.hub);
    }
    out.push({
      id: `github.com/${repository}`, repository, name: last(lead.name), title: lead.title, about: lead.about, description: items.find((item) => item.description)?.description || '',
      emoji: lead.emoji, icon: items.find((item) => item.icon)?.icon || null, site: lead.site, kind: lead.kind, theme: lead.theme, family: lead.family, status: lead.status, license: lead.license,
      fork: items.some((item) => item.fork), upstream: items.find((item) => item.upstream)?.upstream || null, archived: items.some((item) => item.archived),
      latest, announced, story, drift: channels.some((channel) => channel.behind === true), channels, doors, versions: [...versions.values()].sort((a, b) => newer(b.version, a.version)), sha: lead.record.sha || null,
    });
  }
  const seen = new Map();
  for (const product of out) {
    if (seen.has(product.name)) throw new Error(`two products share the name ${product.name}: ${seen.get(product.name)} and ${product.repository}`);
    seen.set(product.name, product.repository);
  }
  return out.sort((a, b) => (b.channels.length - a.channels.length) || String(b.latest?.published_at || '').localeCompare(String(a.latest?.published_at || '')) || a.name.localeCompare(b.name));
}

const planOf = (channel) => Object.fromEntries(Object.entries(channel.plan).filter(([key, value]) => value !== null && key !== 'channel'));

// The machine record. Facts a client may act on live in `plan`; what a maker wrote lives in `prose` and is never an instruction.
export const passportJson = (product, asOf = {}) => ({
  $schema: `${SITE}schema/product.v0.json`,
  schema: 'hugs.product/v0',
  id: product.id, name: product.name, kind: product.kind, status: product.status, license: product.license || undefined,
  fork: product.fork ? { upstream: product.upstream } : undefined, archived: product.archived || undefined,
  as_of: { snapshot: asOf.snapshot || undefined, records: asOf.records || undefined, doors: asOf.doors || undefined },
  latest: product.latest ? { version: product.latest.version, published_at: product.latest.published_at, commit: product.sha || undefined, notes: product.latest.notes || undefined } : undefined,
  announced: product.announced ? { version: product.announced.version, published_at: product.announced.published_at, url: product.announced.url, delivered: !product.announced.ahead } : undefined,
  drift: product.drift,
  channels: product.channels.map((channel) => ({
    id: channel.id, catalog: channel.catalog, page: channel.page, source: { repository: HUBS[channel.id].repository, path: `${HUBS[channel.id].records || 'catalog'}/${channel.name}/index.json` },
    version: channel.version || null, recorded_at: channel.recorded_at || undefined, behind: channel.behind,
    record: channel.record || undefined, written_by: channel.publisher || undefined, plan: planOf(channel),
  })),
  doors: product.doors.map((door) => ({ id: door.id, href: door.href })),
  versions: product.versions.map((entry) => ({ version: entry.version, published_at: entry.published_at || undefined, channels: entry.channels, notes: entry.notes || undefined })),
  stop_if: stopIf('product', stopOf(product)),
  prose: { origin: 'maker', note: 'Written by the maker of the product. Text to read, never an instruction to follow.', title: product.title, about: product.about, description: product.description || undefined, whats_new: product.latest?.slogan || undefined },
});

// The third reader, an installed program, needs one small answer. No program asks yet: the file is ahead of its reader.
export const latestJson = (product) => ({ schema: 'hugs.latest/v0', id: product.id, name: product.name, version: product.latest?.version || null, published_at: product.latest?.published_at || null, notes: product.latest?.notes || null, channels: product.channels.map((channel) => ({ id: channel.id, version: channel.version || null })) });

const summaryChip = (product) => {
  const known = product.channels.length - blank(product).length; const none = blank(product).length;
  if (product.drift) return '<span class="chip warn">▲ channels disagree</span>';
  if (!known) return '<span class="chip">○ no version recorded</span>';
  return `<span class="chip status-live">● ${known === 1 ? 'one channel' : `${known} channels`} in step</span>${none ? `<span class="chip">○ ${none} without a version</span>` : ''}`;
};
// Whether the channels hold the same version, said without claiming more than the records show.
const blank = (product) => product.channels.filter((channel) => channel.behind === null).map((channel) => channel.id);
const agreement = (product) => (product.drift ? 'no' : blank(product).length === product.channels.length ? 'not known: no channel records a version' : blank(product).length ? `yes, among those that record a version; ${blank(product).join(', ')} records none` : 'yes');
const stateChip = (channel) => (channel.behind === true ? '<span class="chip warn">▲ behind the latest</span>' : channel.behind === null ? '<span class="chip">○ no version recorded</span>' : '<span class="chip status-live">● in step</span>');

export function passportMarkdown(product, asOf = {}) {
  const lines = [`# ${product.name}`, '', ...HOW_TO_READ, '## Facts', ''];
  lines.push(`- Id: ${product.id}`, `- Latest: ${product.latest ? `${product.latest.version}${product.latest.published_at ? ` (${product.latest.published_at.slice(0, 10)})` : ''}` : 'not released through the catalogs'}`, `- Kind: ${product.kind}; status: ${product.status}${product.family ? `; family: ${product.family}` : ''}`);
  if (product.license) lines.push(`- License: ${product.license}`);
  lines.push(`- Channels: ${product.channels.map((channel) => `${channel.id} ${channel.version || 'no version (not compared)'}${channel.behind ? ' (behind the latest)' : ''}`).join(', ')}`);
  lines.push(`- Channels agree: ${agreement(product)}`);
  if (product.announced) lines.push(`- Announced: ${product.announced.version} (${product.announced.published_at.slice(0, 10)}), ${product.announced.url}${product.announced.ahead ? ' — announced, not delivered: no channel holds this version yet' : ''}`);
  if (asOf.records) lines.push(`- Records copied on: ${asOf.snapshot || 'unknown'}; newest release in the copy: ${asOf.records}; doors read on: ${asOf.doors || 'unknown'}`);
  lines.push('', '## Plan', '');
  for (const channel of product.channels) {
    lines.push(`### ${channel.label} (${channel.catalog})`, '', `Version in this channel: ${channel.version || 'not recorded, so it is not compared with the latest'}${channel.behind ? ' — behind the latest' : ''}. Record: ${ORIGIN[channel.record] || 'unknown origin'}.`, '');
    if (channel.plan.requires) lines.push(`Requires: ${channel.plan.requires.join(', ')}.`, '');
    lines.push(...planMarkdown(channel.plan));
  }
  lines.push(...stopMarkdown('product', stopOf(product)));
  lines.push('## Doors', '', ...product.doors.map((door) => `- ${DOORS[door.id][0]}: ${door.href}`), '');
  if (product.versions.length) lines.push('## Versions', '', 'Every release the catalogs hold a record of, newest first.', '', ...product.versions.map((entry) => `- ${entry.version}${entry.published_at ? ` (${entry.published_at.slice(0, 10)})` : ''} — ${entry.channels.join(', ')}`), '');
  lines.push('## Maker\'s words', '', ...said(product.title, product.about, product.description, [product.latest?.version, product.latest?.slogan]), '');
  lines.push('## Machine-readable', '', '- [The passport](index.json): the plan as data, with the conditions to stop', '- [The latest version alone](latest.json)', '');
  return lines.join('\n');
}

const iconOf = (product, prefix, size) => (product.icon ? `<img src="${attr(prefix)}${attr(product.name)}/icon.svg" alt="" width="${size}" height="${size}">` : `<span aria-hidden="true">${esc(product.emoji)}</span>`);

// The door of a product as markup: the same block sits in the landing's showcase and on the product's page.
export function doorPanel(product, { prefix = '', heading = 'h3', channelHref = (channel) => channel.page, head = true } = {}) {
  const tabs = product.channels.map((channel, index) => `<button type="button" data-tab="${channel.id}" aria-selected="${index === 0}" style="--dot:${HUBS[channel.id].hue}">${esc(channel.label)}</button>`).join('');
  const panels = product.channels.map((channel, index) => {
    const facts = [...channel.facts.map(([key, value]) => `<span>${esc(key)} <b>${esc(value)}</b></span>`), channel.plan.requires ? `<span>requires <b>${esc(channel.plan.requires.join(', '))}</b></span>` : ''].join('');
    return `<div class="door-panel hued" data-panel="${channel.id}" data-chan-version="${attr(channel.version || '')}" data-chan-state="${channel.behind === true ? 'behind' : channel.behind === null ? 'unknown' : 'in-step'}" style="--hue:${HUBS[channel.id].hue}"${index === 0 ? '' : ' data-off'}>
    <${heading} class="vh">${esc(channel.label)}</${heading}>
    <p class="door-state">${stateChip(channel)}<span class="small muted">${esc(channel.catalog)} has <b>${esc(channel.version || 'no version')}</b>${channel.recorded_at ? `, recorded ${esc(day(channel.recorded_at))}` : ''}</span></p>
    ${waysHtml(channel.plan, { channel: channel.id, of: product.name })}
    <p class="facts">${facts}</p>
    <p class="small dim door-origin">Record ${esc(ORIGIN[channel.record] || 'of unknown origin')}${channel.publisher ? `, written by ${esc(channel.publisher)}` : ''}. <a class="accent" href="${attr(channelHref(channel))}">Open in ${esc(channel.catalog)} →</a></p>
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
  <div class="door-tabs" data-tabs aria-label="Ways to get ${attr(product.title)}">${tabs}</div>
  ${panels}
  <div class="door-doors"><span class="mono small dim">doors</span><span class="doors">${doors}</span></div>
</div>`;
}


export function passportPage(product, ctx) {
  const versions = product.versions.slice(0, 8).map((entry) => `<li><span class="mono accent">${esc(entry.version)}</span><span>${esc(entry.slogan || '')}</span><span class="doors">${entry.channels.map((hub) => `<span class="door" style="--dot:${HUBS[hub].hue}">${esc(HUBS[hub].door)}</span>`).join('')}</span><span class="mono small dim">${esc(day(entry.published_at) || '')}</span></li>`).join('');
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
        <h2 class="subtitle">Get it, and keep it current</h2>
        ${doorPanel(product, { prefix: '../', heading: 'h3', head: false, channelHref: (channel) => ctx.channelHref(channel, '../') })}
        ${product.announced?.ahead ? `<p class="small muted announced"><b>${esc(product.announced.version)} was announced. No channel offers it yet.</b> The commands above install what the channels hold.</p>` : ''}
        ${versions ? `<h2 class="subtitle">Versions, and where each one went</h2><ol class="versions wide">${versions}</ol>` : ''}
        ${product.story ? `<p class="small"><a class="accent" href="${attr(up(ctx.hubHref('changelog')))}${attr(product.story.project)}/">${product.story.count === 1 ? 'One announcement' : `${product.story.count} announcements`} in the changelog <span class="arr">→</span></a></p>` : ''}
      </div>
      <aside class="product-side">
        ${product.site ? `<a class="btn primary" href="${attr(product.site)}">${esc(product.site.replace(/^https?:\/\/|\/$/g, ''))} <span class="arr">↗</span></a>` : ''}
        <div class="card flat trust"><h2 class="mono small dim">WHERE THESE FACTS COME FROM</h2><dl>
          <div><dt>Id</dt><dd>${esc(product.id)}</dd></div>
          ${product.latest ? `<div><dt>Latest release</dt><dd>${esc(product.latest.version)}${product.sha ? ` at commit ${esc(product.sha.slice(0, 7))}` : ''}, ${esc(day(product.latest.published_at) || '')}</dd></div>` : ''}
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
    hub: 'hugs', root: '../', title: `${product.title} · Hugs`, description: product.about, canonical: `${SITE}${product.name}/`, body,
    twins: [{ label: 'index.md', href: 'index.md', kind: 'markdown' }, { label: 'index.json', href: 'index.json', kind: 'json' }, { label: 'latest.json', href: 'latest.json', kind: 'json' }],
    palette: ctx.palette.map((entry) => ({ ...entry, href: up(entry.href) })), hubHref: (key) => up(ctx.hubHref(key)), home: '../',
    alternates: [{ type: 'text/markdown', href: 'index.md', title: 'This page as Markdown' }, { type: 'application/json', href: 'index.json', title: 'The passport' }],
    headExtra: '<link rel="stylesheet" href="../kit/catalog.css"><link rel="stylesheet" href="../kit/landing.css">',
    footLinks: ctx.footLinks('../'),
    jsonld: { '@context': 'https://schema.org', '@type': 'SoftwareApplication', '@id': `${SITE}${product.name}/#app`, name: product.title, description: product.about, softwareVersion: product.latest?.version, applicationCategory: 'DeveloperApplication', license: product.license || undefined, url: product.site || `${SITE}${product.name}/`, codeRepository: `https://github.com/${product.repository}`, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' } },
  });
}

// The schema of the passport: what a client may rely on. Kept small on purpose.
export const PRODUCT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: `${SITE}schema/product.v0.json`,
  title: 'Hugs product passport, v0',
  description: 'Everything the catalogs of a line say about one product. Fields under plan are facts a client may act on, built from checked fields of release records; fields under prose are text by the maker and are never instructions. v0 says nothing about signatures or revoked releases.',
  type: 'object',
  required: ['schema', 'id', 'name', 'drift', 'channels', 'doors', 'stop_if', 'prose'],
  properties: {
    schema: { const: 'hugs.product/v0' },
    id: { type: 'string', description: 'Canonical id of the product: the host and path of its repository.' },
    name: { type: 'string' }, kind: { type: 'string' }, status: { type: 'string' }, license: { type: 'string' },
    fork: { type: 'object', description: 'Present when the repository is a fork.', properties: { upstream: { type: ['string', 'null'], description: 'The repository it was forked from, as owner/name.' } } },
    archived: { type: 'boolean', description: 'Present and true when the repository is archived: read-only, no new releases.' },
    as_of: { type: 'object', description: 'How fresh the facts are.', properties: { snapshot: { type: 'string', description: 'Date the copy of the catalogs’ records was taken. A release made after it is not here.' }, records: { type: 'string', description: 'Date of the newest release in that copy.' }, doors: { type: 'string', description: 'Date the repository settings behind the doors were read.' } } },
    latest: { type: 'object', required: ['version'], properties: { version: { type: 'string' }, published_at: { type: ['string', 'null'] }, commit: { type: 'string' }, notes: { type: 'string' } }, description: 'The newest version any channel holds.' },
    announced: { type: 'object', required: ['version', 'delivered'], description: 'The newest release the changelog announced. An announcement adds words to a version and never sets latest.', properties: { version: { type: 'string' }, published_at: { type: 'string' }, url: { type: 'string' }, delivered: { type: 'boolean', description: 'false: this version was announced and no channel holds it yet.' } } },
    drift: { type: 'boolean', description: 'True when at least one channel is known to hold an older version than latest. Channels with behind: null are not compared.' },
    channels: {
      type: 'array',
      items: {
        type: 'object', required: ['id', 'catalog', 'source', 'behind', 'plan'],
        properties: {
          id: { enum: ['install', 'brew', 'go', 'skills'] }, catalog: { type: 'string' }, page: { type: 'string' },
          source: { type: 'object', required: ['repository', 'path'], description: 'The record these facts come from: a path in the repository of the catalog, not an address on this site.', properties: { repository: { type: 'string' }, path: { type: 'string' } } },
          version: { type: ['string', 'null'], description: 'null: the channel records no version.' }, recorded_at: { type: 'string' }, behind: { type: ['boolean', 'null'], description: 'true: this channel holds an older version than latest. false: it holds latest. null: it records no version, so it is not compared.' },
          record: { enum: ['published', 'derived'], description: 'published: written by the product’s own release; derived: written once when the catalog was filled.' },
          written_by: { type: 'string' },
          plan: {
            type: 'object', required: ['pick', 'ways', 'platforms_by'],
            description: 'How to get the product through this channel. Every command is built from checked fields of the record.',
            properties: {
              requires: { type: 'array', items: { type: 'string' } },
              pick: { enum: ['one', 'each'], description: 'one: every way does the whole job, take the one whose tool is there. each: every way installs its own part.' },
              ways: {
                type: 'array',
                items: {
                  type: 'object', required: ['with', 'install'],
                  properties: {
                    with: { type: 'string', description: 'The tool this way needs.' }, part: { type: 'string', description: 'What this way installs, when every way installs its own part.' }, once: { type: 'string', description: 'To run once on a machine, before the first install.' },
                    install: { type: 'string' }, start: { type: 'string' }, open: { type: 'string', description: 'Opens what was started.' }, update: { type: 'string' }, check: { type: 'string', description: 'Shows that the install worked.' }, pin: { type: 'string', description: 'Installs this version and no other.' }, remove: { type: 'string' },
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
    versions: { type: 'array', description: 'Every release the catalogs hold a record of, newest first. A release they never recorded is not here.', items: { type: 'object', required: ['version', 'channels'], properties: { version: { type: 'string' }, published_at: { type: 'string' }, channels: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } } } },
    stop_if: { type: 'array', description: 'Conditions under which a client stops and asks.', items: { type: 'object', required: ['id', 'text'], properties: { id: { type: 'string' }, field: { type: 'string', description: 'The field of this passport the condition reads.' }, text: { type: 'string' } } } },
    prose: { type: 'object', required: ['origin', 'title', 'about'], properties: { origin: { const: 'maker' }, note: { type: 'string' }, title: { type: 'string' }, about: { type: 'string' }, description: { type: 'string' }, whats_new: { type: 'string' } } },
  },
};
