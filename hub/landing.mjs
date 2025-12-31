import { groups, key, label, links, panel, reference } from './series.mjs';
import { entity } from './discovery.mjs';
// The site of a family: the landing of Hugs and the front doors of the products, built from the records of the
// showcases the family names. Every number and every command on the page comes from those records; what is not built
// yet is named as such. The showcases are not built here: the site links to them at the addresses of the lock.

import { esc, attr, words, page, statusChip, VIEWS, VIEW_OF, TYPE_ORDER, relief } from './shell.mjs';
import { CHARACTER, HOW_TO_READ, said, stopIf, stopMarkdown, releaseId } from './catalogs.mjs';
import { passports, passportJson, passportMarkdown, passportPage, latestJson, doorPanel, channelFacts, productSchema, DOORS, day } from './passport.mjs';
import { CheckError } from './showcase.mjs';
import { NOTES_PATH, buildNotes } from './notes.mjs';

const RESERVED = new Set(['kit', 'schema', 'changelog', 'robots.txt', 'sitemap.xml', '404.html', 'index.html', 'index.md', 'index.json', 'feed.xml', 'llms.txt', 'CNAME', '.nojekyll']);

// How far the work has come, as the twins of the page say it. A status is one of two words and neither is a promise
// of a date: live is in this build and checked by it, building has a part in this build. The status of delivery is
// counted from the records (flowsOf); the status of the front door is written here, by hand.
const STATUS_WORD = { live: 'in this build, and checked by it', building: 'a part of it is in this build' };
const FLOWS = [
  { id: 'deliver', name: 'Deliver', line: 'A release writes its own record into the catalogs it is set up for.', gate: 'Live when, in every catalog, two releases in a row of one product wrote their own records. The action that writes a catalog does not count in it.' },
  { id: 'front-door', name: 'Front door', status: 'building', line: 'One page per product, for people and their agents.', gate: 'This site is built from the records of the showcases as they were on the day of the build. Done when two products pass two releases with no page edited by hand.' },
];
const STEPS = [
  ['You release.', 'One tag, pushed. No dashboard, no form.'],
  ['Actions deliver.', 'The release writes its own record into each catalog.'],
  ['Catalogs build.', 'Static files, built from records. No API behind them.'],
  ['The front door opens.', 'People and agents read the same facts.'],
];
const SETUP = [
  'Add one action per channel to the release workflow of the repository.',
  'Give the workflow the token of the app that may write to the showcases.',
  'Describe the product with repository topics: its kind, theme and status.',
];
// How far delivery has come, counted from the records: a claim the data can back. members: the showcases of cards.
const count = (member) => member.items.filter((item) => item.profile === 'published').length;
const total = (members) => members.reduce((sum, member) => sum + member.items.length, 0);
function delivered(members) {
  const by = members.filter((member) => count(member) > 0);
  const written = by.reduce((sum, member) => sum + count(member), 0);
  const rest = members.filter((member) => !by.includes(member));
  if (!written) return `None of the ${total(members)} records was written by a release yet: the showcases were filled once, and the next release of each product replaces its record.`;
  return `${written} of ${total(members)} records were written by a release so far, in ${by.map((member) => member.host).join(' and ')}. The others${rest.length ? `, all of ${rest.map((member) => member.host).join(' and ')} among them,` : ''} were written when the showcases were filled; the next release of each product replaces its record.`;
}
// Delivery is proven in a showcase when the two newest releases of one product wrote their own records there.
// The action that writes a showcase proves nothing about itself, so a record it wrote of its own repository does
// not count there.
const writerOf = (entry) => String(entry.written_by || '').split('@')[0].toLowerCase();
const proven = (member) => member.items.some((item) => {
  const newest = [...(item.history || [])].sort((a, b) => String(b.published_at).localeCompare(String(a.published_at))).slice(0, 2);
  return newest.length === 2 && newest.every((entry) => entry.profile === 'published' && writerOf(entry) !== item.repository.toLowerCase());
});
export const deliveryStatus = (members) => (members.length && members.every(proven) ? 'live' : 'building');
const flowsOf = (members) => FLOWS.map((flow) => (flow.id === 'deliver' ? { ...flow, status: deliveryStatus(members) } : flow));
// Where releases write today, in the words of a step.
const today = (members) => { const by = members.filter((member) => count(member) > 0); return by.length ? `Today releases write into ${by.map((member) => member.host).join(' and ')}.` : 'No release writes into a showcase yet.'; };

const dots = (product) => `<span class="lp-dots" role="img" aria-label="${attr(product.channels.map((channel) => channel.label).join(', '))}">${product.channels.map((channel) => `<i style="--dot:${VIEWS[channel.view].hue}"></i>`).join('')}</span>`;
const icon = (product, prefix = '') => (product.icon ? `<img src="${attr(prefix)}${attr(product.name)}/icon.svg" alt="" width="44" height="44" loading="lazy">` : `<span aria-hidden="true">${esc(product.emoji)}</span>`);

function stage(product, members) {
  // A channel lights up with the tag only where the product's own release wrote the record.
  // A record written when the catalog was filled is there too, and says so.
  const version = product.latest?.version || '';
  const own = (channel) => Boolean(version) && channel.record === 'published' && channel.version === version;
  const wrote = product.channels.filter(own);
  const nodes = members.map((member, index) => {
    const channel = product.channels.find((entry) => entry.showcase === member.repository);
    const { hue, door } = VIEWS[member.view];
    if (!channel) return `<li class="dim" style="--hue:${hue};--n:${index}"><b>${esc(door)}</b><span class="mono">—</span><i>not here</i></li>`;
    const by = own(channel);
    const word = channel.type === 'changelog' ? 'announced' : channel.behind === true ? 'behind' : !channel.version ? 'no version' : by ? 'by release' : 'filled once';
    return `<li class="lit${by ? '' : ' once'}" style="--hue:${hue};--n:${index}"><b>${esc(door)}</b><span class="mono">${esc(channel.version || '')}</span><i>${word}</i></li>`;
  }).join('');
  const said = wrote.length ? `# this release wrote the record of ${wrote.map((channel) => channel.catalog).join(', ')}` : '# no showcase holds a record written by this release yet';
  const stamped = [version, day(product.latest?.published_at)].filter(Boolean).join(' · ');
  return `<div class="lp-scene" data-stage>
  <div class="term lp-tag">
    <div class="term-head"><span class="dots"><i></i><i></i><i></i></span><span>${esc(product.repository)}</span></div>
    <div class="term-body">
      <div class="ln c" data-line>${esc(version ? `Release ${version}` : 'Release')} · distribution example</div>
      <div class="ln c" data-line data-wait="420">${esc(said)}</div>
    </div>
  </div>
  <ol class="lp-chans" aria-label="Where ${attr(product.title)}${version ? ` ${attr(version)}` : ''} is recorded">${nodes}</ol>
  <p class="lp-legend small dim"><b>by release</b>: this tag wrote the record. <b>filled once</b>: the next release replaces it.</p>
  <p class="lp-built mono small" aria-hidden="true"><span>index.json</span><span>index.html</span><span>index.md</span></p>
  <a class="lp-door card lift" href="${attr(product.name)}/">
    <span class="lp-door-head"><span class="rec-icon">${icon(product)}</span><span><b class="rec-name">${esc(product.title)}</b>${stamped ? `<span class="mono small dim">${esc(stamped)}</span>` : ''}</span></span>
    ${product.latest?.slogan ? `<span class="news"><b>${esc(version)}</b><span>${esc(product.latest.slogan)}</span></span>` : ''}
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
  const brief = (channel) => channel.type === 'changelog' ? { id: channel.id, version: channel.version, page: channel.page } : ({ id: channel.id, version: channel.version, behind: channel.behind, plan: { primary: channel.plan.primary, pick: channel.plan.pick, ways: channel.plan.ways, requires: channel.plan.requires, platforms_by: channel.plan.platforms_by, platforms: channel.plan.platforms } });
  const plans = record.channels.map((channel, index) => `<pre tabindex="0" role="region" class="hued${index === 0 ? ' on' : ''}" data-chan="${attr(channel.id)}" style="--hue:${VIEWS[VIEW_OF[channel.type]].hue}" aria-label="${channel.type === 'changelog' ? 'Announcement' : 'The plan'} of ${attr(channel.id)}">${hung(brief(channel))}</pre>`).join('');
  return `<div class="lp-digest">
        <figure class="lp-part plan"><figcaption><b>Channels</b><span>channels[]: delivery plans and announcements, abridged</span></figcaption>${plans}</figure>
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

// The door of the section: the showcases stand round one door, and the product picked below lights the ones that
// hold it. A seat stands for a kind of showcase, by its look.
const SEATS = { install: [11, 50], brew: [24, 11], go: [50, 0], skills: [76, 11], changelog: [89, 50] };
const doorway = (shown, views) => {
  const holds = Object.fromEntries(shown.map((product) => [product.name, { title: product.title, version: product.latest?.version || '', holds: [...new Set(product.channels.map((channel) => channel.view))] }]));
  const first = holds[shown[0]?.name]; const on = (view) => (first?.holds.includes(view) ? ' on' : '');
  const wires = views.map((view) => { const [x, y] = SEATS[view]; return `<path class="dw-wire${on(view)}" data-dw-wire="${view}" style="--hue:${VIEWS[view].hue}" pathLength="1" d="M${x} ${y + 12}Q${(x + 50) / 2} ${y + 12} 50 62"/>`; }).join('');
  const seats = views.map((view, index) => { const [x, y] = SEATS[view]; return `<span class="dw-hub${on(view)}" data-dw-hub="${view}" style="--hue:${VIEWS[view].hue};--x:${x}%;--y:${y}%;--n:${index}">${relief(view)}<b>${esc(view)}</b></span>`; }).join('');
  return `<div class="dw" data-doorway="${attr(JSON.stringify(holds))}" aria-hidden="true"><svg class="dw-wires" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">${wires}</svg>${seats}${relief('door', '', { cls: 'dw-door', hue: 75 })}<span class="dw-tag" data-dw-tag>${esc(first ? `${first.title} ${first.version}`.trim() : '')}</span></div>`;
};

function landingBody({ products, shown, featured, members, showcases, json, markdown, channelHref, asOf, announcements, ctx }) {
  const records = total(members);
  const written = members.reduce((sum, member) => sum + count(member), 0);
  const fresh = products.filter((product) => product.latest?.published_at).sort((a, b) => b.latest.published_at.localeCompare(a.latest.published_at));
  const sizeOf = (entry) => (entry.type === 'changelog' ? `${announcements.filter((item) => item.showcase === entry.repository).length} announcements` : `${members.find((member) => member.repository === entry.repository).items.length} ${CHARACTER[entry.view].plural}`);
  const cats = showcases.map((entry, index) => `<a class="card lift tilt reveal lp-cat" style="--hue:${VIEWS[entry.view].hue};--i:${index}" href="${attr(entry.href)}">${relief(entry.view, '', { cls: 'pop' })}<span class="eyebrow">${esc(entry.view)}</span><b class="subtitle">${esc(VIEWS[entry.view].act)}</b><span class="mono small dim">${esc(sizeOf(entry))}</span></a>`).join('');
  const views = TYPE_ORDER.map((type) => showcases.find((entry) => entry.type === type)?.view).filter(Boolean);
  const drifted = products.find((product) => product.drift);
  const driftLine = drifted ? `<p class="lp-real small muted"><span class="chip warn">▲ in the family today</span> ${esc(drifted.title)}: ${drifted.channels.filter((channel) => channel.type !== 'changelog').map((channel) => `${esc(channel.label)} ${esc(channel.version || 'no version')}`).join(', ')}.</p>` : '';
  const tools = products.map((product) => `<li><a class="chip lp-tool" href="${attr(product.name)}/" title="${attr(product.about)}"><span class="rec-icon xs">${icon(product)}</span><b>${esc(product.title)}</b><span class="mono dim">${esc(product.latest?.version || product.status)}</span>${dots(product)}</a></li>`);
  const half = Math.ceil(tools.length / 2);
  const run = fresh.slice(0, 10).map((product) => `<li><a href="${attr(product.name)}/"><span aria-hidden="true">${esc(product.emoji)}</span><b>${esc(product.title)}</b><span class="mono accent">${esc(product.latest.version)}</span><time class="mono dim" datetime="${attr(product.latest.published_at)}" data-relative>${esc(day(product.latest.published_at))}</time></a></li>`).join('');
  return `<section class="section lp-hero" aria-labelledby="top">
  <div class="glow" aria-hidden="true"></div>
  <div class="wrap lp-hero-in">
    <div class="lp-hero-copy">
      <p class="eyebrow rise">Open source distribution · by ${esc(ctx.name)}</p>
      <h1 class="display words" id="top">Hugs · Open source distribution</h1>
      <p class="spectrum-line">You build. Hugs distributes.</p>
      <p class="lead rise" style="--i:2">Tag a release and it shows up wherever people and their agents install.</p>
      <p class="hero-actions rise" style="--i:3"><a class="btn primary" href="#door">Open a front door <span class="arr">↓</span></a><a class="btn" href="#tools" data-palette-open>Find a tool <span class="kbd" data-needs-js>⌘K</span></a></p>
    </div>
    <div class="lp-hero-mark rise" style="--i:1">${relief('logo', '', { lazy: false })}</div>
  </div>
  ${run ? `<div class="wrap"><div class="ticker lp-run" aria-label="Fresh releases of the family"><ul class="ticker-track">${run}</ul></div></div>` : ''}
</section>
<section class="section" id="how" aria-labelledby="how-title">
  <div class="wrap">
    <p class="eyebrow">How it works</p>
    <h2 class="title words" id="how-title">Released is not delivered.</h2>
    ${driftLine}
    <div class="scenes lp-how" data-scenes>
      <div class="scenes-stage">${featured ? stage(featured, showcases) : ''}</div>
      <ol class="scenes-steps">${STEPS.map(([head, text], index) => `<li><span class="n">0${index + 1}</span><b>${esc(head)}</b><p>${esc(text)}${index === 1 ? ` ${esc(today(members))}` : ''}</p></li>`).join('')}</ol>
    </div>
  </div>
</section>
<section class="section" id="door" aria-labelledby="door-title">
  <div class="wrap">
    <div class="lp-doorway"><div class="lp-doorway-copy"><p class="eyebrow">The front door ${statusChip('building')}</p>
    <h2 class="title words" id="door-title">One product. One front door.</h2></div>
    <div class="lp-doorway-stage">${doorway(shown, views)}</div></div>
    ${showcase(shown, json, markdown, channelHref)}
  </div>
</section>
<section class="section" id="line" aria-labelledby="line-title">
  <div class="wrap">
    <p class="eyebrow">The family</p>
    <h2 class="title words" id="line-title">${esc(COUNT[showcases.length] || String(showcases.length))} ${showcases.length === 1 ? 'showcase' : 'showcases'}. One contract.</h2>
    <div class="lp-cats">${cats}</div>
    <dl class="lp-nums"><div><dt data-count="${products.length}">${products.length}</dt><dd>products</dd></div><div><dt data-count="${records}">${records}</dt><dd>records</dd></div><div><dt data-count="${written}">${written}</dt><dd>written by a release</dd></div><div><dt data-count="${announcements.length}">${announcements.length}</dt><dd>announcements</dd></div></dl>
    ${groups(products).map((group) => `<h3 class="subtitle lp-sub" id="series-${attr(key(group))}">Series · ${esc(label(group))}</h3>${panel(group.members)}`).join('')}
    <h3 class="subtitle lp-sub" id="tools">Every tool of the family <span class="dim mono small">${products.length}</span></h3>
    <div class="ticker lp-tools-run" style="--lap:90s"><ul class="ticker-track">${tools.slice(0, half).join('')}</ul></div>
    <div class="ticker lp-tools-run back" style="--lap:110s"><ul class="ticker-track">${tools.slice(half).join('')}</ul></div>
    <p class="lp-facts mono small dim">The records as of ${esc(day(asOf.snapshot))}: ${written} written by a release, ${records - written} when the showcases were filled.</p>
  </div>
</section>`;
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

function landingMarkdown(products, asOf, { members, showcases, ctx, notes }) {
  const lines = ['# Hugs', '', `Open source distribution, by ${ctx.name}. Hugs packs each release of a tool for every channel its users install from, and gives them one way back to its makers. Each release becomes a front door: one page where people and their agents find how to install it, upgrade it and reach its makers. Static files, no application server.`, '', ...HOW_TO_READ,
    `This site is built from the records of the showcases of the family as they were on ${asOf.snapshot}; the newest release in them is of ${asOf.records}. Repository settings behind the doors were read on ${asOf.doors}. A release made after the build is not here. A product's passport says which channels hold which version.`, '',
    '## Status', '', ...Object.entries(STATUS_WORD).map(([word, means]) => `- ${word}: ${means}`), '', ...flowsOf(members).map((flow) => `- ${flow.name}: ${flow.status}. ${flow.line}${flow.id === 'deliver' ? ` ${delivered(members)}` : ''} ${flow.gate}`), '', `Hugs runs the tools of ${ctx.name} today and is not open to other makers yet.`, '',
    '## How a release gets here', '', ...STEPS.map(([head, text], index) => `${index + 1}. ${head} ${text}${index === 1 ? ` ${today(members)}` : ''}`), '', 'Setup, once per product:', '', ...SETUP.map((text) => `- ${text}`), '',
    '## Showcases', '', ...showcases.map((entry) => `- [${entry.host}](${entry.href}): ${entry.what}`), '', 'Every showcase serves its own Markdown and JSON twins next to its pages, as the passports below do.', '',
    ...groups(products).flatMap((group) => [`## Series · ${label(group)}`, '', ...links(group.members), '']),
    '## Products', ''];
  for (const product of products) {
    lines.push(`### ${product.name}`, '', `- Id: ${product.id}`, `- Latest: ${product.latest ? `${product.latest.version}${product.latest.published_at ? ` (${product.latest.published_at.slice(0, 10)})` : ''}` : 'not released through the showcases'}`, `- Kind: ${product.kind}; status: ${product.status}`,
      `- Channels: ${channelFacts(product)}`, `- Passport: [${product.name}/index.md](${product.name}/index.md); as data: [${product.name}/index.json](${product.name}/index.json)`, '', ...said(product.title, product.about, product.description), '');
  }
  lines.push(...stopMarkdown('line'), '## Machine-readable', '', '- [The family as JSON](index.json)', '- [The schema of a passport](schema/product.v1.json)', '- [Releases as an Atom feed](feed.xml)', ...(notes.length ? [`- [The changelog of Hugs](${NOTES_PATH}index.md): its releases, newest first; the latest is ${notes[0].tag}`] : []), '- [llms.txt](llms.txt)', '');
  return lines.join('\n');
}

const landingJson = (products, asOf, { members, showcases, ctx, notes, shown = [] }) => ({
  schema: 1, document: 'line', line: ctx.name, site: `${ctx.site}/`, as_of: asOf,
  how_to_read: HOW_TO_READ.filter((line) => line.startsWith('- ')).map((line) => line.slice(2).replaceAll('**', '')),
  stop_if: stopIf('line'),
  changelog: notes.length ? { latest: notes[0].tag, page: NOTES_PATH, record: `${NOTES_PATH}index.json` } : null,
  flows: flowsOf(members).map((flow) => ({ id: flow.id, status: flow.status })),
  records: Object.fromEntries(members.map((member) => [member.repository, { type: member.type, total: member.items.length, written_by_release: count(member) }])),
  catalogs: showcases.map((entry) => ({ id: entry.type, repository: entry.repository, domain: entry.host, url: entry.href, what: entry.what })),
  series: groups(products).map(({ family, series, members }) => ({ family, slug: series, members: members.map((p) => reference(p)) })),
  ...(shown.length ? { featured: shown.map((product) => product.name) } : {}),
  products: products.map((product) => ({
    id: product.id, name: product.name, kind: product.kind, status: product.status,
    latest: product.latest?.version || null, published_at: product.latest?.published_at || undefined, drift: product.drift,
    channels: product.channels.map((channel) => ({ id: channel.id, version: channel.version || null, ...(channel.type === 'changelog' ? { page: channel.page } : { behind: channel.behind }) })),
    page: `${product.name}/`, passport: `${product.name}/index.json`,
    theme: product.theme || undefined, family: product.family || undefined, series: product.series,
    prose: { origin: 'maker', title: product.title, about: product.about, description: product.description || undefined },
  })),
});

function landingFeed(products, ctx) {
  const SITE = `${ctx.site}/`;
  const fresh = products.filter((product) => product.latest?.published_at).sort((a, b) => b.latest.published_at.localeCompare(a.latest.published_at)).slice(0, 30);
  const entries = fresh.map((product) => `<entry><id>${esc(releaseId('family', product.repository_id, product.latest.version))}</id><title>${esc(product.title)} ${esc(product.latest.version)}</title><updated>${esc(product.latest.published_at)}</updated><link href="${attr(SITE)}${attr(product.name)}/"/><summary>${esc(product.channels.map((channel) => `${channel.id} ${channel.version || ''}`.trim()).join(', '))}</summary></entry>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${esc(SITE)}</id><title>Hugs: releases of the family</title><updated>${esc(fresh[0]?.latest.published_at || new Date(0).toISOString())}</updated><link href="${attr(SITE)}"/><link rel="self" href="${attr(SITE)}feed.xml"/><author><name>${esc(ctx.name)}</name></author>\n${entries}\n</feed>\n`;
}

const landingLlms = (products, ctx, notes) => ['# Hugs', '', `> Open source distribution, by ${ctx.name}: the front doors of its tools. Every page has a Markdown twin at index.md and a record at index.json in the same folder.`, '', '## Start here', '', '- [The family](index.md): how to read these pages, the status, every product', '- [The family as JSON](index.json)', '- [The schema of a passport](schema/product.v1.json)', '- [Releases](feed.xml): Atom', ...(notes.length ? [`- [The changelog of Hugs](${NOTES_PATH}index.md): what each release of Hugs changed, newest first; the latest is ${notes[0].tag}`] : []), '', '## Products', '', ...products.map((product) => `- [${product.name}](${product.name}/index.md): ${product.kind}${product.latest ? `, ${product.latest.version}` : ''}`), ''].join('\n');

// members: the showcases of cards of the family, each { repository, type, view, site, host, items }; showcases: every
// showcase of the lock, as the bar names it; announcements: those of the changelogs of the family; family: { name, site };
// notes: the release notes of Hugs as readNotes gives them, or null.
export function buildLanding({ members, showcases, family, facts = {}, announcements = [], snapshot = null, notes = null, warnings = [] }) {
  const told = notes?.notes || [];
  const ctx = { name: family.name, site: family.site };
  const products = passports(members, facts, announcements, warnings);
  for (const product of products) if (RESERVED.has(product.name.toLowerCase())) throw new CheckError(`the product name ${product.name} is taken by the site itself`);
  const newest = products.map((product) => product.latest?.published_at).filter(Boolean).sort().pop();
  const asOf = { snapshot, records: (newest || '').slice(0, 10), doors: facts.read_at || null };
  const channelHref = (channel) => channel.page;
  let shown;
  let featured;
  if (Array.isArray(family.featured) && family.featured.length) {
    const byName = new Map(products.map((product) => [product.name, product]));
    shown = family.featured.map((name) => {
      const product = byName.get(name);
      if (!product) throw new CheckError(`family.json: featured names unknown product "${name}"`);
      return product;
    });
    featured = shown[0];
  } else {
    const withMany = products.filter((product) => product.channels.length > 1 && product.latest);
    const some = (withMany.length ? withMany : products.filter((product) => product.latest)).slice(0, 5);
    // the stage shows a release that wrote a record, when the family has one among its newest
    featured = some.find((product) => product.channels.some((channel) => channel.record === 'published' && channel.version === product.latest.version)) || some[0];
    shown = featured ? [featured, ...some.filter((product) => product !== featured)] : [];
  }
  const json = new Map(products.map((product) => [product.name, passportJson(product, asOf, ctx.site)]));
  const markdown = new Map(products.map((product) => [product.name, passportMarkdown(product, asOf)]));
  const line = showcases.map((entry) => ({ ...entry, current: false }));
  const palette = [
    ...products.map((product) => ({ title: product.title, hint: `${product.name} ${product.about}`, more: `${product.description || ''} ${product.theme || ''} ${product.kind || ''}`.trim(), group: product.latest?.version || product.kind, href: `${product.name}/`, icon: product.emoji })),
    ...showcases.map((entry) => ({ title: entry.host, hint: entry.what, group: 'showcase', href: entry.href, icon: '◐' })),
    ...(told.length ? [{ title: 'Changelog of Hugs', hint: 'What each release of Hugs changed', group: 'releases', href: NOTES_PATH, icon: '◷' }] : []),
    { title: 'Read this page as an agent', group: 'view', href: '#agents', view: 'agents', icon: '◇' },
  ];
  const hugsLinks = (prefix) => (told.length ? `<div><h4>Hugs</h4><ul><li><a href="${prefix}${NOTES_PATH}">Changelog</a></li><li><a href="https://github.com/${attr(notes.repository)}">Source</a></li></ul></div>` : '');
  const footLinks = (prefix) => `${hugsLinks(prefix)}<div><h4>Readers</h4><ul><li><a href="${prefix}index.md">Markdown</a></li><li><a href="${prefix}index.json">JSON</a></li><li><a href="${prefix}feed.xml">Atom feed</a></li><li><a href="${prefix}schema/product.v1.json">Passport schema</a></li></ul></div>`;
  const files = new Map(); const copies = [];
  const site = `${ctx.site}/`;
  const about = { members, showcases, ctx, notes: told, shown };
  files.set('index.html', page({
    hub: 'hugs', root: '', title: 'Hugs · Open source distribution', description: 'Hugs turns each release of an open source tool into a front door: one page where people and their agents find how to install it, upgrade it and reach its makers.', canonical: site,
    body: landingBody({ products, shown, featured, members, showcases, json, markdown, channelHref, asOf, announcements, ctx }),
    twins: [{ label: 'index.md', href: 'index.md', kind: 'markdown' }, { label: 'index.json', href: 'index.json', kind: 'json' }, { label: 'llms.txt', href: 'llms.txt', kind: 'markdown' }, { label: 'feed.xml', href: 'feed.xml', kind: 'xml' }, { label: 'schema', href: 'schema/product.v1.json', kind: 'json' }],
    palette, line, self: './', home: './',
    alternates: [{ type: 'text/markdown', href: 'index.md', title: 'This page as Markdown' }, { type: 'application/json', href: 'index.json', title: 'The family as JSON' }, { type: 'application/atom+xml', href: 'feed.xml', title: 'Releases of the family' }],
    headExtra: '<link rel="stylesheet" href="kit/catalog.css"><link rel="stylesheet" href="kit/landing.css">', scripts: ['kit/landing.js'], footLinks: footLinks(''),
    jsonld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', name: 'Hugs', url: site, description: `Open source distribution, by ${ctx.name}.`, publisher: { '@type': 'Organization', name: ctx.name } },
      { '@type': 'ItemList', name: 'Products of the family', itemListElement: products.map((product, index) => ({ '@type': 'ListItem', position: index + 1, item: entity({ ...product, repository: product.live_repository }, product.latest?.version, `${site}${product.name}/`, product.site, product.latest?.published_at) })) },
    ] },
  }));
  files.set('index.md', landingMarkdown(products, asOf, about));
  files.set('index.json', `${JSON.stringify(landingJson(products, asOf, about), null, 2)}\n`);
  files.set('feed.xml', landingFeed(products, ctx));
  files.set('llms.txt', landingLlms(products, ctx, told));
  files.set('schema/product.v1.json', `${JSON.stringify(productSchema(ctx.site), null, 2)}\n`);
  const pageCtx = { palette, line, footLinks, channelHref: (channel) => channel.page, asOf, site: ctx.site };
  for (const product of products) {
    files.set(`${product.name}/index.html`, passportPage(product, pageCtx));
    files.set(`${product.name}/index.md`, markdown.get(product.name));
    files.set(`${product.name}/index.json`, `${JSON.stringify(json.get(product.name), null, 2)}\n`);
    files.set(`${product.name}/latest.json`, `${JSON.stringify(latestJson(product), null, 2)}\n`);
    if (product.icon) copies.push([product.icon, `${product.name}/icon.svg`]);
  }
  // Safe redirects from prior project names when the old path is free and unambiguous.
  const taken = new Set([...RESERVED, ...products.map((product) => product.name.toLowerCase())]);
  const redirects = new Map();
  for (const product of products) {
    for (const alias of product.aliases || []) {
      const k = alias.toLowerCase();
      if (taken.has(k)) continue;
      if (redirects.has(k)) redirects.set(k, null);
      else redirects.set(k, { alias, target: product.name, title: product.title });
    }
  }
  for (const entry of redirects.values()) {
    if (!entry) continue;
    const to = `../${entry.target}/`;
    const canonical = `${ctx.site}/${entry.target}/`;
    files.set(`${entry.alias}/index.html`, `<!doctype html><meta charset="utf-8"><title>${esc(entry.title)} · Hugs</title><meta http-equiv="refresh" content="0; url=${attr(to)}"><link rel="canonical" href="${attr(canonical)}"><p>Moved to <a href="${attr(to)}">${esc(entry.target)}</a>.</p>\n`);
  }
  if (told.length) {
    const built = buildNotes(notes, { site: ctx.site, line, palette, footLinks });
    for (const [path, text] of built.files) files.set(path, text);
    copies.push(...built.copies);
  }
  const render = { site: ctx.site, line, palette, foot: { '../': footLinks('../'), '../../': footLinks('../../') } };
  return { files, copies, products, asOf, render };
}

export { FLOWS, DOORS };
