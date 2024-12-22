// The landing of Hugs and the front doors of the products, built from the records of the catalogs.
// Every number and every command on the page comes from those records; what is not built yet is named as such.

import { esc, attr, words, page, statusChip, HUBS, HUB_ORDER, LINE_ORDER, SITE, relief } from './shell.mjs';
import { CHARACTER, HOW_TO_READ, said, stopIf, stopMarkdown } from './catalogs.mjs';
import { passports, passportJson, passportMarkdown, passportPage, latestJson, doorPanel, PRODUCT_SCHEMA, DOORS, day } from './passport.mjs';

const RESERVED = new Set(['kit', 'preview', 'schema', 'index.html', 'index.md', 'index.json', 'feed.xml', 'llms.txt', 'CNAME']);

// How far the work has come, as the twins of the page say it. A status is one of two words and neither is a promise
// of a date: live is in this build and checked by it, building has a part in this build. The status of delivery is
// counted from the records (flowsOf); the status of the front door is written here, by hand.
const STATUS_WORD = { live: 'in this build, and checked by it', building: 'a part of it is in this build' };
const FLOWS = [
  { id: 'deliver', name: 'Deliver', line: 'A release writes its own record into the catalogs it is set up for.', gate: 'Live when, in every catalog, two releases in a row of one product wrote their own records. The action that writes a catalog does not count in it.' },
  { id: 'front-door', name: 'Front door', status: 'building', line: 'One page per product, for people and their agents.', gate: 'This site is built from a copy of the records. Done when two products pass two releases with no page edited by hand.' },
];
const STEPS = [
  ['You release.', 'One tag, pushed. No dashboard, no form.'],
  ['Actions deliver.', 'The release writes its own record into each catalog.'],
  ['Catalogs build.', 'Static files, built from records. No API behind them.'],
  ['The front door opens.', 'People and agents read the same facts.'],
];
const SETUP = [
  'Add one action per channel to the release workflow of the repository.',
  'Give the workflow the token of the app that may write to the catalogs.',
  'Describe the product with repository topics: its kind, theme and status.',
];
// How far delivery has come, counted from the records: a claim the data can back.
const count = (catalogs, hub) => (catalogs[hub] || []).filter((item) => item.profile === 'published').length;
function delivered(catalogs) {
  const total = HUB_ORDER.reduce((sum, hub) => sum + (catalogs[hub] || []).length, 0);
  const by = HUB_ORDER.filter((hub) => count(catalogs, hub) > 0);
  const written = by.reduce((sum, hub) => sum + count(catalogs, hub), 0);
  const rest = HUB_ORDER.filter((hub) => !by.includes(hub));
  if (!written) return `None of the ${total} records was written by a release yet: the catalogs were filled once, and the next release of each product replaces its record.`;
  return `${written} of ${total} records were written by a release so far, in ${by.join(' and ')}. The others${rest.length ? `, all of ${rest.join(' and ')} among them,` : ''} were written when the catalogs were filled; the next release of each product replaces its record.`;
}
// Delivery is proven in a catalog when the two newest releases of one product wrote their own records there.
// The action that writes a catalog proves nothing about itself, so its own record does not count in that catalog.
const WRITER = { install: 'install-action', brew: 'brew-action', go: 'vanity-action', skills: 'skills-action' };
const proven = (catalogs, hub) => (catalogs[hub] || []).some((item) => {
  if (item.name === WRITER[hub]) return false;
  const newest = [...(item.history || [])].sort((a, b) => String(b.published_at).localeCompare(String(a.published_at))).slice(0, 2);
  return newest.length === 2 && newest.every((entry) => entry.profile === 'published');
});
export const deliveryStatus = (catalogs) => (HUB_ORDER.every((hub) => proven(catalogs, hub)) ? 'live' : 'building');
const flowsOf = (catalogs) => FLOWS.map((flow) => (flow.id === 'deliver' ? { ...flow, status: deliveryStatus(catalogs) } : flow));
// Where releases write today, in the words of a step.
const today = (catalogs) => { const by = HUB_ORDER.filter((hub) => count(catalogs, hub) > 0); return by.length ? `Today releases write into ${by.join(' and ')}.` : 'No release writes into a catalog yet.'; };

const dots = (product) => `<span class="lp-dots" role="img" aria-label="${attr(product.channels.map((channel) => channel.label).join(', '))}">${product.channels.map((channel) => `<i style="--dot:${HUBS[channel.id].hue}"></i>`).join('')}</span>`;
const icon = (product, prefix = '') => (product.icon ? `<img src="${attr(prefix)}${attr(product.name)}/icon.svg" alt="" width="44" height="44" loading="lazy">` : `<span aria-hidden="true">${esc(product.emoji)}</span>`);

function stage(product) {
  const first = product.channels[0];
  const slogan = product.latest.slogan && /^[^"'`$\\\n]{1,72}$/.test(product.latest.slogan) ? ` -m "${product.latest.slogan}"` : '';
  // A channel lights up with the tag only where the product's own release wrote the record.
  // A record written when the catalog was filled is there too, and says so.
  const own = (channel) => channel.record === 'published' && channel.version === product.latest.version;
  const wrote = product.channels.filter(own);
  const nodes = HUB_ORDER.map((hub, index) => {
    const channel = product.channels.find((entry) => entry.id === hub);
    if (!channel) return `<li class="dim" style="--hue:${HUBS[hub].hue};--n:${index}"><b>${esc(HUBS[hub].door)}</b><span class="mono">—</span><i>not here</i></li>`;
    const by = own(channel);
    const word = channel.behind === true ? 'behind' : !channel.version ? 'no version' : by ? 'by release' : 'filled once';
    return `<li class="lit${by ? '' : ' once'}" style="--hue:${HUBS[hub].hue};--n:${index}"><b>${esc(HUBS[hub].door)}</b><span class="mono">${esc(channel.version || '')}</span><i>${word}</i></li>`;
  }).join('');
  const said = wrote.length ? `# this release wrote the record of ${wrote.map((channel) => channel.catalog).join(', ')}` : '# no catalog holds a record written by this release yet';
  return `<div class="lp-scene" data-stage>
  <div class="term lp-tag">
    <div class="term-head"><span class="dots"><i></i><i></i><i></i></span><span>${esc(product.repository)}</span></div>
    <div class="term-body">
      <div class="ln p" data-line>git tag ${esc(product.latest.version)}${esc(slogan)}</div>
      <div class="ln p" data-line>git push origin ${esc(product.latest.version)}</div>
      <div class="ln c" data-line data-wait="420">${esc(said)}</div>
    </div>
  </div>
  <ol class="lp-chans" aria-label="Where ${attr(product.title)} ${attr(product.latest.version)} is recorded">${nodes}</ol>
  <p class="lp-legend small dim"><b>by release</b>: this tag wrote the record. <b>filled once</b>: the next release replaces it.</p>
  <p class="lp-built mono small" aria-hidden="true"><span>index.json</span><span>index.html</span><span>index.md</span></p>
  <a class="lp-door card lift" href="${attr(product.name)}/">
    <span class="lp-door-head"><span class="rec-icon">${icon(product)}</span><span><b class="rec-name">${esc(product.title)}</b><span class="mono small dim">${esc(product.latest.version)} · ${esc(day(product.latest.published_at))}</span></span></span>
    ${product.latest.slogan ? `<span class="news"><b>${esc(product.latest.version)}</b><span>${esc(product.latest.slogan)}</span></span>` : ''}
    <span class="cmd" data-of="${attr(product.name)}" data-chan="${attr(first.id)}" data-way="0" data-role="install"><code>${words(first.plan.ways[0].install)}</code></span>
    <span class="small accent">Open the front door <span class="arr">→</span></span>
  </a>
</div>`;
}

// The passport, as an agent meets it: three parts of the file, each named by what a client does with it.
// The plan is open; when to stop and the maker's words open on demand, so the door stays the picture of the section.
// Picking a channel on the door shows the block that channel is in the file.
// Text that wraps keeps the shape of the file: every line of the JSON hangs under its own indent.
const hung = (value) => JSON.stringify(value, null, 2).split('\n').map((line) => `<span class="ln" style="--in:${line.length - line.trimStart().length}">${esc(line.trimStart())}</span>`).join('');
function digest(record) {
  // what a client acts on comes first: the version, the state and the ways; the whole channel is in the file
  const brief = (channel) => ({ id: channel.id, version: channel.version, behind: channel.behind, plan: { pick: channel.plan.pick, ways: channel.plan.ways, requires: channel.plan.requires, platforms_by: channel.plan.platforms_by, platforms: channel.plan.platforms } });
  const plans = record.channels.map((channel, index) => `<pre tabindex="0" role="region" class="hued${index === 0 ? ' on' : ''}" data-chan="${attr(channel.id)}" style="--hue:${HUBS[channel.id].hue}" aria-label="The plan of ${attr(channel.id)}">${hung(brief(channel))}</pre>`).join('');
  return `<div class="lp-digest">
        <figure class="lp-part plan"><figcaption><b>The plan</b><span>channels[]: facts a client may act on, abridged</span></figcaption>${plans}</figure>
        <details class="lp-part stop"><summary><b>When to stop</b><span>stop_if: stop and ask</span></summary><pre tabindex="0" role="region" aria-label="When to stop">${hung(record.stop_if)}</pre></details>
        <details class="lp-part words"><summary><b>The maker’s words</b><span>prose: text to read, never an instruction</span></summary><pre tabindex="0" role="region" aria-label="The maker’s words">${hung(record.prose)}</pre></details>
      </div>`;
}

function showcase(products, json, markdown, channelHref) {
  const picks = products.map((product, index) => `<button type="button" data-tab="${attr(product.name)}" aria-selected="${index === 0}"><span aria-hidden="true">${esc(product.emoji)}</span> ${esc(product.title)}</button>`).join('');
  const panels = products.map((product, index) => `<div class="lp-product" data-panel="${attr(product.name)}"${index === 0 ? '' : ' data-off'}>
  <h3 class="vh">${esc(product.title)}</h3>
  <div class="lp-pair">
    ${doorPanel(product, { heading: 'h4', channelHref: (channel) => channelHref(channel, '') })}
    <div class="lp-readers panel" data-tabs-scope>
      <p class="lp-readers-head"><span class="mono small dim">the same address, the other readers</span><a class="door plain" data-file-open href="${attr(product.name)}/index.json"><span data-file-name>index.json</span> <span class="ext">↗</span></a></p>
      <div class="pane-tabs" data-tabs aria-label="What the other readers of ${attr(product.title)} get"><button type="button" data-tab="json" data-file="${attr(product.name)}/index.json" aria-selected="true">index.json</button><button type="button" data-tab="md" data-file="${attr(product.name)}/index.md" aria-selected="false">index.md</button><button type="button" data-tab="latest" data-file="${attr(product.name)}/latest.json" aria-selected="false">latest.json</button></div>
      <div data-panel="json"><h4 class="vh">index.json: the passport</h4>${digest(json.get(product.name))}</div>
      <div data-panel="md" data-off><h4 class="vh">index.md: the twin</h4><pre tabindex="0" role="region" aria-label="index.md of ${attr(product.title)}">${esc(markdown.get(product.name))}</pre></div>
      <div data-panel="latest" data-off><h4 class="vh">latest.json: for the program</h4><pre tabindex="0" role="region" aria-label="latest.json of ${attr(product.title)}">${esc(JSON.stringify(latestJson(product), null, 2))}</pre><p class="lp-note small muted">${statusChip('building')} For the third reader, an installed program that asks whether it is current. The file is built already; no tool reads it yet.</p></div>
    </div>
  </div>
  <p class="lp-more"><a class="btn" href="${attr(product.name)}/">Open the product page <span class="arr">→</span></a></p>
</div>`).join('\n');
  return `<div class="lp-show" data-tabs-scope>
  <div class="lp-picks" data-tabs aria-label="Pick a product">${picks}</div>
  ${panels}
</div>`;
}

// The door of the section, drawn with light: the catalogs stand behind it, the readers in front of it.
// It shows the product picked below: a catalog that holds the product stands tall, the channel picked on the card shines.
// The door of the section: the catalogs stand round one door, and the product picked below lights the ones that hold it.
const SEATS = { install: [11, 50], brew: [24, 11], go: [50, 0], skills: [76, 11], changelog: [89, 50] };
const doorway = (shown) => {
  const holds = Object.fromEntries(shown.map((product) => [product.name, { title: product.title, version: product.latest?.version || '', holds: [...product.channels.map((channel) => channel.id), ...(product.story ? ['changelog'] : [])] }]));
  const first = holds[shown[0]?.name]; const on = (hub) => (first?.holds.includes(hub) ? ' on' : '');
  const wires = LINE_ORDER.map((hub) => { const [x, y] = SEATS[hub]; return `<path class="dw-wire${on(hub)}" data-dw-wire="${hub}" style="--hue:${HUBS[hub].hue}" pathLength="1" d="M${x} ${y + 12}Q${(x + 50) / 2} ${y + 12} 50 62"/>`; }).join('');
  const seats = LINE_ORDER.map((hub, index) => { const [x, y] = SEATS[hub]; return `<span class="dw-hub${on(hub)}" data-dw-hub="${hub}" style="--hue:${HUBS[hub].hue};--x:${x}%;--y:${y}%;--n:${index}">${relief(hub)}<b>${esc(hub)}</b></span>`; }).join('');
  return `<div class="dw" data-doorway="${attr(JSON.stringify(holds))}" aria-hidden="true"><svg class="dw-wires" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">${wires}</svg>${seats}${relief('door', '', { cls: 'dw-door', hue: 75 })}<span class="dw-tag" data-dw-tag>${esc(first ? `${first.title} ${first.version}`.trim() : '')}</span></div>`;
};

function landingBody({ products, shown, featured, catalogs, hubHref, json, markdown, channelHref, asOf, announcements }) {
  const records = HUB_ORDER.reduce((sum, hub) => sum + (catalogs[hub] || []).length, 0);
  const written = HUB_ORDER.reduce((sum, hub) => sum + (catalogs[hub] || []).filter((item) => item.profile === 'published').length, 0);
  const fresh = products.filter((product) => product.latest?.published_at).sort((a, b) => b.latest.published_at.localeCompare(a.latest.published_at));
  const sizes = { ...Object.fromEntries(HUB_ORDER.map((hub) => [hub, `${(catalogs[hub] || []).length} ${CHARACTER[hub].plural}`])), changelog: `${announcements.length} announcements` };
  const cats = LINE_ORDER.filter((hub) => hub !== 'changelog' || announcements.length).map((hub, index) => `<a class="card lift tilt reveal lp-cat" style="--hue:${HUBS[hub].hue};--i:${index}" href="${attr(hubHref(hub))}">${relief(hub, '', { cls: 'pop' })}<span class="eyebrow">${esc(hub)}</span><b class="subtitle">${esc(HUBS[hub].act)}</b><span class="mono small dim">${esc(sizes[hub])}</span></a>`).join('');
  const drifted = products.find((product) => product.drift);
  const driftLine = drifted ? `<p class="lp-real small muted"><span class="chip warn">▲ on the line today</span> ${esc(drifted.title)}: ${drifted.channels.map((channel) => `${esc(channel.label)} ${esc(channel.version || 'no version')}`).join(', ')}.</p>` : '';
  const tools = products.map((product) => `<li><a class="chip lp-tool" href="${attr(product.name)}/" title="${attr(product.about)}"><span class="rec-icon xs">${icon(product)}</span><b>${esc(product.title)}</b><span class="mono dim">${esc(product.latest?.version || product.status)}</span>${dots(product)}</a></li>`);
  const half = Math.ceil(tools.length / 2);
  const run = fresh.slice(0, 10).map((product) => `<li><a href="${attr(product.name)}/"><span aria-hidden="true">${esc(product.emoji)}</span><b>${esc(product.title)}</b><span class="mono accent">${esc(product.latest.version)}</span><time class="mono dim" datetime="${attr(product.latest.published_at)}" data-relative>${esc(day(product.latest.published_at))}</time></a></li>`).join('');
  return `<section class="section lp-hero" aria-labelledby="top">
  <div class="glow" aria-hidden="true"></div>
  <div class="wrap lp-hero-in">
    <div class="lp-hero-copy">
      <p class="eyebrow rise">Open source distribution · by OctoLab</p>
      <h1 class="display words" id="top"><span class="line">You release.</span> <span class="line">People and agents <span class="spectrum-line">install.</span></span></h1>
      <p class="lead rise" style="--i:2">Hugs packs every release for the channels your users already install from, and gives them one way back to you.</p>
      <p class="hero-actions rise" style="--i:3"><a class="btn primary" href="#door">Open a front door <span class="arr">↓</span></a><a class="btn" href="#tools" data-palette-open>Find a tool <span class="kbd" data-needs-js>⌘K</span></a></p>
    </div>
    <div class="lp-hero-mark rise" style="--i:1">${relief('logo', '', { lazy: false })}</div>
  </div>
  ${run ? `<div class="wrap"><div class="ticker lp-run" aria-label="Fresh releases of the line"><ul class="ticker-track">${run}</ul></div></div>` : ''}
</section>
<section class="section" id="how" aria-labelledby="how-title">
  <div class="wrap">
    <p class="eyebrow">How it works</p>
    <h2 class="title words" id="how-title">Released is not delivered.</h2>
    ${driftLine}
    <div class="scenes lp-how" data-scenes>
      <div class="scenes-stage">${stage(featured)}</div>
      <ol class="scenes-steps">${STEPS.map(([head, text], index) => `<li><span class="n">0${index + 1}</span><b>${esc(head)}</b><p>${esc(text)}${index === 1 ? ` ${esc(today(catalogs))}` : ''}</p></li>`).join('')}</ol>
    </div>
  </div>
</section>
<section class="section" id="door" aria-labelledby="door-title">
  <div class="wrap">
    <div class="lp-doorway"><div class="lp-doorway-copy"><p class="eyebrow">The front door ${statusChip('building')}</p>
    <h2 class="title words" id="door-title">One product. One front door.</h2></div>
    <div class="lp-doorway-stage">${doorway(shown)}</div></div>
    ${showcase(shown, json, markdown, channelHref)}
  </div>
</section>
<section class="section" id="line" aria-labelledby="line-title">
  <div class="wrap">
    <p class="eyebrow">The line</p>
    <h2 class="title words" id="line-title">Five catalogs. One contract.</h2>
    <div class="lp-cats">${cats}</div>
    <dl class="lp-nums"><div><dt data-count="${products.length}">${products.length}</dt><dd>products</dd></div><div><dt data-count="${records}">${records}</dt><dd>records</dd></div><div><dt data-count="${written}">${written}</dt><dd>written by a release</dd></div><div><dt data-count="${announcements.length}">${announcements.length}</dt><dd>announcements</dd></div></dl>
    <h3 class="subtitle lp-sub" id="tools">Every tool of the line <span class="dim mono small">${products.length}</span></h3>
    <div class="ticker lp-tools-run" style="--lap:90s"><ul class="ticker-track">${tools.slice(0, half).join('')}</ul></div>
    <div class="ticker lp-tools-run back" style="--lap:110s"><ul class="ticker-track">${tools.slice(half).join('')}</ul></div>
    <p class="lp-facts mono small dim">A copy of the records of ${esc(day(asOf.snapshot))}: ${written} written by a release, ${records - written} when the catalogs were filled.</p>
  </div>
</section>`;
}

function landingMarkdown(products, asOf, catalogs) {
  const lines = ['# Hugs', '', 'Open source distribution, by OctoLab. Hugs packs each release of a tool for every channel its users install from, and gives them one way back to its makers. Each release becomes a front door: one page where people and their agents find how to install it, upgrade it and reach its makers. Static files, no application server.', '', ...HOW_TO_READ,
    `This site is built from a copy of the catalogs' records taken on ${asOf.snapshot}; the newest release in it is of ${asOf.records}. Repository settings behind the doors were read on ${asOf.doors}. A release made after the copy is not here. A product's passport says which channels hold which version.`, '',
    '## Status', '', ...Object.entries(STATUS_WORD).map(([word, means]) => `- ${word}: ${means}`), '', ...flowsOf(catalogs).map((flow) => `- ${flow.name}: ${flow.status}. ${flow.line}${flow.id === 'deliver' ? ` ${delivered(catalogs)}` : ''} ${flow.gate}`), '', 'Hugs runs the tools of OctoLab today and is not open to other makers yet.', '',
    '## How a release gets here', '', ...STEPS.map(([head, text], index) => `${index + 1}. ${head} ${text}${index === 1 ? ` ${today(catalogs)}` : ''}`), '', 'Setup, once per product:', '', ...SETUP.map((text) => `- ${text}`), '',
    '## Catalogs', '', ...LINE_ORDER.map((hub) => `- [${HUBS[hub].domain}](https://${HUBS[hub].domain}/): ${HUBS[hub].what}`), '', 'The catalogs install, brew, go and skills are websites for people today: their Markdown and JSON twins are part of this preview and are not served from those addresses yet. The changelog and the passports below serve theirs.', '',
    '## Products', ''];
  for (const product of products) {
    lines.push(`### ${product.name}`, '', `- Id: ${product.id}`, `- Latest: ${product.latest ? `${product.latest.version}${product.latest.published_at ? ` (${product.latest.published_at.slice(0, 10)})` : ''}` : 'not released through the catalogs'}`, `- Kind: ${product.kind}; status: ${product.status}`,
      `- Channels: ${product.channels.map((channel) => `${channel.id} ${channel.version || 'no version (not compared)'}${channel.behind ? ' (behind the latest)' : ''}`).join(', ')}`, `- Passport: [${product.name}/index.md](${product.name}/index.md); as data: [${product.name}/index.json](${product.name}/index.json)`, '', ...said(product.title, product.about, product.description), '');
  }
  lines.push(...stopMarkdown('line'), '## Machine-readable', '', '- [The line as JSON](index.json)', '- [The schema of a passport](schema/product.v0.json)', '- [Releases as an Atom feed](feed.xml)', '- [llms.txt](llms.txt)', '');
  return lines.join('\n');
}

const landingJson = (products, asOf, catalogs) => ({
  schema: 'hugs.line/v0', line: 'OctoLab', site: SITE, as_of: asOf,
  how_to_read: HOW_TO_READ.filter((line) => line.startsWith('- ')).map((line) => line.slice(2).replaceAll('**', '')),
  stop_if: stopIf('line'),
  flows: flowsOf(catalogs).map((flow) => ({ id: flow.id, status: flow.status })),
  records: Object.fromEntries(HUB_ORDER.map((hub) => [hub, { total: (catalogs[hub] || []).length, written_by_release: count(catalogs, hub) }])),
  catalogs: LINE_ORDER.map((hub) => ({ id: hub, domain: HUBS[hub].domain, url: `https://${HUBS[hub].domain}/`, what: HUBS[hub].what })),
  products: products.map((product) => ({
    id: product.id, name: product.name, kind: product.kind, status: product.status,
    latest: product.latest?.version || null, published_at: product.latest?.published_at || null, drift: product.drift,
    channels: product.channels.map((channel) => ({ id: channel.id, version: channel.version || null, behind: channel.behind })),
    page: `${product.name}/`, passport: `${product.name}/index.json`,
    theme: product.theme || undefined,
    prose: { origin: 'maker', title: product.title, about: product.about, description: product.description || undefined },
  })),
});

function landingFeed(products) {
  const fresh = products.filter((product) => product.latest?.published_at).sort((a, b) => b.latest.published_at.localeCompare(a.latest.published_at)).slice(0, 30);
  const entries = fresh.map((product) => `<entry><id>${esc(SITE)}${esc(product.name)}/#${esc(product.latest.version)}</id><title>${esc(product.title)} ${esc(product.latest.version)}</title><updated>${esc(product.latest.published_at)}</updated><link href="${attr(SITE)}${attr(product.name)}/"/><summary>${esc(product.channels.map((channel) => `${channel.id} ${channel.version || ''}`.trim()).join(', '))}</summary></entry>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${esc(SITE)}</id><title>Hugs: releases of the line</title><updated>${esc(fresh[0]?.latest.published_at || new Date(0).toISOString())}</updated><link href="${attr(SITE)}"/><link rel="self" href="${attr(SITE)}feed.xml"/><author><name>OctoLab</name></author>\n${entries}\n</feed>\n`;
}

const landingLlms = (products) => ['# Hugs', '', '> Open source distribution, by OctoLab: the front doors of its tools. Every page has a Markdown twin at index.md and a record at index.json in the same folder.', '', '## Start here', '', '- [The line](index.md): how to read these pages, the status, every product', '- [The line as JSON](index.json)', '- [The schema of a passport](schema/product.v0.json)', '- [Releases](feed.xml): Atom', '', '## Products', '', ...products.map((product) => `- [${product.name}](${product.name}/index.md): ${product.kind}${product.latest ? `, ${product.latest.version}` : ''}`), ''].join('\n');

export function buildLanding({ catalogs, preview, hubHref, facts = {}, snapshot = {}, announcements = [] }) {
  const products = passports(catalogs, facts.repositories || {}, announcements);
  for (const product of products) if (RESERVED.has(product.name)) throw new Error(`the product name ${product.name} is taken by the site itself`);
  const newest = products.map((product) => product.latest?.published_at).filter(Boolean).sort().pop();
  const asOf = { snapshot: snapshot.taken_at || null, records: (newest || '').slice(0, 10), doors: facts.read_at || null };
  const channelHref = (channel, prefix) => (preview ? `${prefix}preview/${channel.id}/${channel.path}` : channel.page);
  const withMany = products.filter((product) => product.channels.length > 1 && product.latest);
  const some = (withMany.length ? withMany : products.filter((product) => product.latest)).slice(0, 5);
  // the stage shows a release that wrote a record, when the line has one among its newest
  const featured = some.find((product) => product.channels.some((channel) => channel.record === 'published' && channel.version === product.latest.version)) || some[0];
  const shown = [featured, ...some.filter((product) => product !== featured)];
  const json = new Map(products.map((product) => [product.name, passportJson(product, asOf)]));
  const markdown = new Map(products.map((product) => [product.name, passportMarkdown(product, asOf)]));
  const palette = [
    ...products.map((product) => ({ title: product.title, hint: `${product.name} ${product.about}`, more: `${product.description || ''} ${product.theme || ''} ${product.kind || ''}`.trim(), group: product.latest?.version || product.kind, href: `${product.name}/`, icon: product.emoji })),
    ...HUB_ORDER.map((key) => ({ title: HUBS[key].domain, hint: HUBS[key].what, group: 'catalog', href: hubHref(key), icon: '◐' })),
    { title: 'Read this page as an agent', group: 'view', href: '#agents', view: 'agents', icon: '◇' },
  ];
  const footLinks = (prefix) => `<div><h4>Readers</h4><ul><li><a href="${prefix}index.md">Markdown</a></li><li><a href="${prefix}index.json">JSON</a></li><li><a href="${prefix}feed.xml">Atom feed</a></li><li><a href="${prefix}schema/product.v0.json">Passport schema</a></li></ul></div>`;
  const files = new Map(); const copies = [];
  files.set('index.html', page({
    hub: 'hugs', root: '', title: 'Hugs · You release. People and agents install.', description: 'Hugs turns each release of an open source tool into a front door: one page where people and their agents find how to install it, upgrade it and reach its makers.', canonical: SITE,
    body: landingBody({ products, shown, featured, catalogs, hubHref, json, markdown, channelHref, asOf, announcements }),
    twins: [{ label: 'index.md', href: 'index.md', kind: 'markdown' }, { label: 'index.json', href: 'index.json', kind: 'json' }, { label: 'llms.txt', href: 'llms.txt', kind: 'markdown' }, { label: 'feed.xml', href: 'feed.xml', kind: 'xml' }, { label: 'schema', href: 'schema/product.v0.json', kind: 'json' }],
    palette, hubHref, home: './',
    alternates: [{ type: 'text/markdown', href: 'index.md', title: 'This page as Markdown' }, { type: 'application/json', href: 'index.json', title: 'The line as JSON' }, { type: 'application/atom+xml', href: 'feed.xml', title: 'Releases of the line' }],
    headExtra: '<link rel="stylesheet" href="kit/catalog.css"><link rel="stylesheet" href="kit/landing.css">', scripts: ['kit/landing.js'], footLinks: footLinks(''),
    jsonld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', name: 'Hugs', url: SITE, description: 'Open source distribution, by OctoLab.', publisher: { '@type': 'Organization', name: 'OctoLab', url: 'https://www.octolab.org/' } },
      { '@type': 'ItemList', name: 'Products of the line', itemListElement: products.map((product, index) => ({ '@type': 'ListItem', position: index + 1, item: { '@type': 'SoftwareApplication', name: product.title, url: `${SITE}${product.name}/`, softwareVersion: product.latest?.version, applicationCategory: 'DeveloperApplication' } })) },
    ] },
  }));
  files.set('index.md', landingMarkdown(products, asOf, catalogs));
  files.set('index.json', `${JSON.stringify(landingJson(products, asOf, catalogs), null, 2)}\n`);
  files.set('feed.xml', landingFeed(products));
  files.set('llms.txt', landingLlms(products));
  files.set('schema/product.v0.json', `${JSON.stringify(PRODUCT_SCHEMA, null, 2)}\n`);
  const ctx = { palette, hubHref, footLinks, channelHref, asOf };
  for (const product of products) {
    files.set(`${product.name}/index.html`, passportPage(product, ctx));
    files.set(`${product.name}/index.md`, markdown.get(product.name));
    files.set(`${product.name}/index.json`, `${JSON.stringify(json.get(product.name), null, 2)}\n`);
    files.set(`${product.name}/latest.json`, `${JSON.stringify(latestJson(product), null, 2)}\n`);
    if (product.icon) copies.push([product.icon, `${product.name}/icon.svg`]);
  }
  return { files, copies, products, asOf };
}

export { FLOWS, DOORS };
