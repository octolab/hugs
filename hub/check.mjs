// What the build promises about itself, checked on what it has just written.
// A page, its Markdown twin and its record are three renderings of one set of facts.
// Every command a page offers says whose it is: the product, the channel, the way and the role; it must be that
// very command of the record, and every command of a record must be offered. A twin names the same commands,
// channel by channel. Outside a block to copy, a page of a product shows no other command: text set as code that has
// more than one word is a command of the plan or a command the record quotes for a neighbouring catalog.
// Each channel of a passport shows its own version and state, in its data and in its words. An index agrees with what it lists;
// every local link of a page or a twin leads somewhere; and no page loads anything from another origin.
// An announcement of the changelog is one record whatever edition shows it: its page, its twin and the index of
// each edition name the same day, the same words of the maker and the same canonical address, and a feed names
// the id the record carries. A passport warns of a version that was announced and not delivered, in all three forms.
// A page about what comes next says its status and the status of each of its steps in all three forms too:
// the page in plain sight, next to the words of the step, the twin in the line of the step, the record in its fields.

import { posix } from 'node:path';
import { HUBS } from './shell.mjs';

const plain = (html) => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const text = (html) => plain(html.replace(/<[^>]+>/g, ''));
const literal = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// a version as a whole word: v0.1.0 is not found inside v0.1.0-rc1 or v10.1.0
const says = (where, word) => new RegExp(`(?<![\\w.+-])${literal(word)}(?![\\w+-]|\\.\\w)`).test(where);
const fenced = (markdown) => [...markdown.matchAll(/```sh\n([\s\S]*?)\n```/g)].map((match) => match[1]);
const shown = (html) => [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((match) => text(match[1]));
// a block to copy, whatever other classes it carries
const BLOCK = /<(?:div|span) class="cmd(?: [^"]*)?"([^>]*)><code[^>]*>([\s\S]*?)<\/code>/g;
// text set as code or as preformatted text outside the blocks to copy
const loose = (html) => { const rest = html.replace(BLOCK, ''); return [...rest.matchAll(/<(code|pre)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((match) => text(match[2]).trim()).filter(Boolean); };
const hubOf = (domain) => Object.keys(HUBS).find((hub) => HUBS[hub].domain === domain);
const WORDS = { 'in-step': 'in step', behind: 'behind the latest', unknown: 'no version recorded' };
// a command a reader can copy, with what it says about itself
const offers = (html) => [...html.matchAll(BLOCK)].map((match) => {
  const of = (name) => (match[1].match(new RegExp(` data-${name}="([^"]*)"`)) || [])[1];
  return { product: of('of'), record: of('rec'), channel: of('chan'), way: of('way'), role: of('role'), command: text(match[2]) };
});
const stateOf = (behind) => (behind === true ? 'behind' : behind === null || behind === undefined ? 'unknown' : 'in-step');
const structured = (html) => { const data = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); return data ? JSON.parse(data[1]) : null; };
// the part of a twin that speaks for one channel: from its heading to the next one
const section = (markdown, catalog) => {
  const head = markdown.match(new RegExp(`^### .*\\(${literal(catalog)}\\)$`, 'm'));
  if (!head) return null;
  const rest = markdown.slice(head.index + head[0].length);
  const end = rest.search(/^##+ /m);
  return end < 0 ? rest : rest.slice(0, end);
};

const ROLES = ['install', 'start', 'open', 'update', 'check', 'pin', 'stop', 'remove'];
const commandsOf = (plan) => [...new Set((Array.isArray(plan?.ways) ? plan.ways : []).flatMap((way) => ROLES.map((role) => way[role]).filter(Boolean)))];

export function verify(texts, written = [...texts.keys()]) {
  const out = [];
  const all = new Set(written);
  const say = (path, what) => out.push(`${path}: ${what}`);
  const parsed = new Map();
  const json = (path) => {
    if (!parsed.has(path)) { let value = null; try { value = texts.has(path) ? JSON.parse(texts.get(path)) : null; } catch { value = null; } parsed.set(path, value); }
    return parsed.get(path);
  };

  for (const [path, body] of texts) {
    if (!path.endsWith('index.json')) continue;
    let record;
    try { record = JSON.parse(body); } catch { say(path, 'is not JSON'); continue; }
    const product = record.schema === 'hugs.product/v0';
    if (!product && record.schema !== 'hugs.record/v0') continue;
    const dir = posix.dirname(path);
    const markdown = texts.get(posix.join(dir, 'index.md')); const html = texts.get(posix.join(dir, 'index.html'));
    if (!markdown || !html) { say(path, 'has no page or no Markdown twin next to it'); continue; }
    const plans = product ? record.channels.map((channel) => [channel.id, channel.catalog, channel.version, channel.plan]) : [[null, record.catalog, record.version, record.plan]];
    const inMarkdown = fenced(markdown);
    const onPage = offers(html).filter((entry) => (product ? entry.product === record.name : entry.record === record.name));
    const version = product ? record.latest?.version : record.version;
    if (version) {
      if (!says(markdown, version)) say(path, `version ${version} is not in index.md`);
      if (!says(text(html), version)) say(path, `version ${version} is not in index.html`);
    }
    for (const [id, catalog, channelVersion, plan] of plans) {
      const name = id || catalog;
      if (!Array.isArray(plan?.ways) || !plan.ways.length) { say(path, `plan of ${name} names no way to install`); continue; }
      if (product && channelVersion && !says(markdown, `${id} ${channelVersion}`)) say(path, `index.md does not say that ${id} holds ${channelVersion}`);
      const planned = commandsOf(plan);
      // the page: every command of the plan is offered under this very channel
      const here = onPage.filter((entry) => !product || entry.channel === id).map((entry) => entry.command);
      for (const command of planned) if (!here.includes(command)) say(path, `command of ${name} is not on the page: ${command}`);
      // the twin: the part that speaks for this channel names the commands of its plan, and no others
      const part = product ? section(markdown, catalog) : markdown;
      if (part === null) { say(path, `index.md has no part for ${name}`); continue; }
      const there = fenced(part);
      for (const command of planned) if (!there.includes(command)) say(path, `command of ${name} is not in index.md: ${command}`);
      for (const command of there) if (!planned.includes(command)) say(path, `index.md has a command the record does not plan for ${name}: ${command}`);
    }
    const everything = new Set(plans.flatMap(([, , , plan]) => commandsOf(plan)));
    for (const command of inMarkdown) if (!everything.has(command)) say(path, `index.md has a command the record does not plan: ${command}`);
    // text that reads as a command is a command: outside the plan it may only quote a neighbouring catalog, as the record does
    const quoted = new Set(Object.values(record.record?.neighbors || {}).flatMap((neighbor) => (neighbor?.install || []).map((entry) => entry?.command)));
    for (const piece of loose(html)) if (/\s/.test(piece) && !everything.has(piece) && !quoted.has(piece)) say(posix.join(dir, 'index.html'), `the page shows a command the record does not plan: ${piece}`);
    if (product) {
      // each channel says its own version and state: in the words of its panel, in its attributes, and in the twin
      for (const channel of record.channels) {
        const panel = html.match(new RegExp(`data-panel="${channel.id}" data-chan-version="([^"]*)" data-chan-state="([^"]*)"[\\s\\S]*?class="door-state">([\\s\\S]*?)</p>`));
        if (!panel) { say(path, `the page has no panel for ${channel.id}`); continue; }
        if (plain(panel[1]) !== (channel.version || '')) say(path, `the page says ${channel.id} holds ${panel[1] || 'no version'}, the passport says ${channel.version || 'no version'}`);
        const visible = text(panel[3]).match(/ has (\S+?)(?:,|$| version)/);
        if (!visible || (channel.version ? visible[1] !== channel.version : visible[1] !== 'no')) say(path, `the page says in words that ${channel.id} holds ${visible ? visible[1] : 'nothing'}, the passport says ${channel.version || 'no version'}`);
        if (panel[2] !== stateOf(channel.behind)) say(path, `the page says ${channel.id} is ${panel[2]}, the passport says ${stateOf(channel.behind)}`);
        const chip = text((panel[3].match(/<span class="chip[^"]*">([\s\S]*?)<\/span>/) || [])[1] || '').replace(/^\W+/, '').trim();
        if (chip !== WORDS[stateOf(channel.behind)]) say(path, `the page says in words that ${channel.id} is "${chip}", the passport says "${WORDS[stateOf(channel.behind)]}"`);
        if (channel.behind === true && !markdown.includes(`${channel.id} ${channel.version} (behind the latest)`)) say(path, `index.md does not say that ${channel.id} is behind`);
      }
      if (/^- Channels agree: no$/m.test(markdown) !== record.drift) say(path, 'index.md and the passport disagree about drift');
      const waiting = record.announced?.delivered === false;
      if (waiting !== /announced, not delivered/.test(markdown)) say(path, 'index.md and the passport disagree about a version that was announced and not delivered');
      if (waiting !== /announced, not delivered/.test(text(html))) say(path, 'the page and the passport disagree about a version that was announced and not delivered');
      if (waiting && !says(text(html), record.announced.version)) say(path, `the page does not name the announced version ${record.announced.version}`);
      if (record.announced && record.latest && !waiting && !record.versions.some((entry) => entry.version === record.announced.version) && record.announced.version !== record.latest.version) say(path, `the passport calls ${record.announced.version} delivered, and no channel holds it`);
      const latest = texts.get(posix.join(dir, 'latest.json'));
      if (!latest) say(path, 'has no latest.json next to it');
      else if (JSON.parse(latest).version !== (record.latest?.version || null)) say(path, 'latest.json names another version');
    }
    // what a twin tells an agent about stopping is what the record tells it
    for (const condition of record.stop_if || []) if (!markdown.includes(condition.text)) say(path, `index.md does not carry the condition to stop "${condition.id}"`);
    const data = structured(html);
    if (data && (data.softwareVersion || null) !== (version || null)) say(path, 'the structured data of the page names another version');
  }

  // The index of a catalog names the version and the first command of every product, as its page and its twin do.
  for (const [path, body] of texts) {
    if (!path.endsWith('index.json')) continue;
    let index; try { index = JSON.parse(body); } catch { continue; }
    if (index.schema !== 'hugs.catalog/v0') continue;
    const dir = posix.dirname(path);
    const markdown = texts.get(posix.join(dir, 'index.md')); const html = texts.get(posix.join(dir, 'index.html'));
    if (!markdown || !html) { say(path, 'has no page or no Markdown twin next to it'); continue; }
    for (const condition of index.stop_if || []) if (!markdown.includes(condition.text)) say(path, `index.md does not carry the condition to stop "${condition.id}"`);
    const inMarkdown = fenced(markdown); const inPage = shown(html);
    for (const item of index.items) {
      const record = json(posix.join(dir, item.record));
      if (!record) { say(path, `${item.name} has no record at ${item.record}`); continue; }
      if ((record.version || null) !== (item.version || null)) say(path, `${item.name}: the index says ${item.version}, the record says ${record.version}`);
      const first = item.install?.[0]?.command;
      if (first && !commandsOf(record.plan).includes(first)) say(path, `${item.name}: the index names a command its record does not plan: ${first}`);
      if (first && !inMarkdown.includes(first)) say(path, `${item.name}: the first command is not in index.md: ${first}`);
      if (first && !inPage.includes(first)) say(path, `${item.name}: the first command is not on the page: ${first}`);
      if (item.version && !says(markdown, item.version)) say(path, `${item.name}: version ${item.version} is not in index.md`);
    }
  }

  // The changelog: one record, whatever edition shows it.
  const canonical = (html) => plain((html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || '');
  const sameEverywhere = new Map();
  for (const [path, body] of texts) {
    if (!path.endsWith('index.json')) continue;
    let record; try { record = JSON.parse(body); } catch { continue; }
    const dir = posix.dirname(path);
    if (record.schema === 'hugs.announcement/v0') {
      const markdown = texts.get(posix.join(dir, 'index.md')); const html = texts.get(posix.join(dir, 'index.html'));
      if (!markdown || !html) { say(path, 'has no page or no Markdown twin next to it'); continue; }
      const visible = text(html);
      if (!visible.includes(record.said.slogan)) say(path, 'the page does not carry the line of the maker');
      if (!markdown.includes(record.said.slogan)) say(path, 'index.md does not carry the line of the maker');
      if (record.tag && !says(markdown, record.tag)) say(path, `version ${record.tag} is not in index.md`);
      if (record.tag && !says(visible, record.tag)) say(path, `version ${record.tag} is not in index.html`);
      if (!markdown.includes(record.published_at.slice(0, 10))) say(path, 'index.md does not name the day of the announcement');
      if (canonical(html) !== record.canonical) say(path, `the page names the canonical address ${canonical(html)}, the record names ${record.canonical}`);
      if (!markdown.includes(`Canonical address: ${record.canonical}`)) say(path, 'index.md does not name the canonical address of the record');
      if (record.sha && !markdown.includes(record.sha)) say(path, 'index.md does not name the commit of the release');
      for (const condition of record.stop_if || []) if (!markdown.includes(condition.text)) say(path, `index.md does not carry the condition to stop "${condition.id}"`);
    }
    if (record.schema === 'hugs.changelog/v0') {
      const markdown = texts.get(posix.join(dir, 'index.md')) || ''; const feed = texts.get(posix.join(dir, 'feed.xml')) || '';
      const ids = new Set();
      for (const item of record.items) {
        if (ids.has(item.id)) say(path, `two announcements share the id ${item.id}`);
        ids.add(item.id);
        if (!markdown.includes(item.slogan.replace(/\s+/g, ' ').trim())) say(path, `index.md does not carry the line of ${item.id}`);
        const known = sameEverywhere.get(item.id);
        if (!known) sameEverywhere.set(item.id, { ...item, at: path });
        else for (const field of ['canonical', 'published_at', 'slogan', 'tag']) if (known[field] !== item[field]) say(path, `${item.id}: this edition says ${field} is ${item[field]}, ${known.at} says ${known[field]}`);
        if (!item.record) continue;
        const own = json(posix.join(dir, item.record));
        if (!own) { say(path, `${item.id} has no record at ${item.record}`); continue; }
        for (const [field, value] of [['id', own.id], ['canonical', own.canonical], ['published_at', own.published_at], ['slogan', own.said?.slogan]]) if (value !== item[field]) say(path, `${item.id}: the index says ${field} is ${item[field]}, the record says ${value}`);
      }
      const fed = [...feed.matchAll(/<entry><id>([^<]*)<\/id>/g)].map((match) => plain(match[1]));
      if (!fed.length) say(path, 'has no feed next to it, or the feed is empty');
      for (const id of fed) if (!ids.has(id)) say(posix.join(dir, 'feed.xml'), `the feed names ${id}, which the index does not list`);
      for (const condition of record.stop_if || []) if (!markdown.includes(condition.text)) say(path, `index.md does not carry the condition to stop "${condition.id}"`);
    }
  }

  // The index of the line and the structured data of the landing name the same versions as the passports.
  const line = json('index.json');
  if (line?.schema === 'hugs.line/v0') {
    for (const condition of line.stop_if || []) if (!(texts.get('index.md') || '').includes(condition.text)) say('index.json', `index.md does not carry the condition to stop "${condition.id}"`);
    for (const product of line.products) {
      const passport = json(product.passport);
      if (!passport) { say('index.json', `${product.name} has no passport at ${product.passport}`); continue; }
      if ((passport.latest?.version || null) !== product.latest) say('index.json', `${product.name}: the index says ${product.latest}, the passport says ${passport.latest?.version}`);
      if (passport.drift !== product.drift) say('index.json', `${product.name}: the index and the passport disagree about drift`);
    }
    const data = structured(texts.get('index.html') || '');
    const list = data ? (data['@graph'] || []).find((node) => node['@type'] === 'ItemList') : null;
    if (list) for (const entry of list.itemListElement) {
      const product = line.products.find((candidate) => entry.item.url.endsWith(`/${candidate.name}/`));
      if (!product) say('index.html', `structured data names ${entry.item.url}, which is not in the index`);
      else if ((entry.item.softwareVersion || null) !== product.latest) say('index.html', `structured data of ${product.name} names version ${entry.item.softwareVersion}`);
    }
  }

  for (const [path, body] of texts) {
    if (path.endsWith('.html')) {
      const dir = posix.dirname(path);
      // Whatever page a command is on, it is the command its record plans for that channel, way and role.
      for (const entry of offers(body)) {
        // a command names its product or its record; a record is the one of this page, or one the page lists
        const beside = json(posix.join(dir, 'index.json'));
        // the index of a catalog says where the page of each record stands
        const listed = beside?.schema === 'hugs.catalog/v0' ? beside.items.find((item) => item.name === entry.record)?.page : null;
        const source = entry.product ? json(posix.join(entry.product, 'index.json')) : !entry.record ? null : beside?.schema === 'hugs.record/v0' && beside.name === entry.record ? beside : json(posix.join(dir, listed || entry.record, 'index.json'));
        const plan = source?.schema === 'hugs.product/v0' ? source.channels.find((channel) => channel.id === entry.channel)?.plan : source?.schema === 'hugs.record/v0' && hubOf(source.catalog) === entry.channel ? source.plan : null;
        const planned = plan?.ways?.[Number(entry.way)]?.[entry.role];
        if (entry.way === undefined || !ROLES.includes(entry.role) || planned !== entry.command) say(path, `the page offers a command the record does not plan: ${entry.command}`);
      }
      for (const match of body.matchAll(/<(script|img|iframe|source|video|audio|embed|object)\b[^>]*?\s(?:src|data)="((?:https?:)?\/\/[^"]+)"/g)) say(path, `loads ${match[2]} from another origin`);
      for (const match of body.matchAll(/<link\b[^>]*?rel="(?:stylesheet|preload|modulepreload|icon)"[^>]*?href="((?:https?:)?\/\/[^"]+)"/g)) say(path, `loads ${match[1]} from another origin`);
      for (const match of body.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
        const target = plain(match[1]);
        if (!target || /^(https?:|mailto:|data:|#|\/\/)/.test(target)) continue;
        let file = posix.normalize(posix.join(dir, target.replace(/[?#].*$/, '')));
        if (file === '.' || file.endsWith('/')) file = posix.join(file, 'index.html');
        if (!all.has(file) && !all.has(posix.join(file, 'index.html'))) say(path, `links to ${target}, which the build does not write`);
      }
    }
    if (path.endsWith('.md')) {
      const dir = posix.dirname(path);
      for (const match of body.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = match[1];
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        let file = posix.normalize(posix.join(dir, target.replace(/[?#].*$/, '')));
        if (file.endsWith('/')) file = posix.join(file, 'index.html');
        if (!all.has(file)) say(path, `links to ${target}, which the build does not write`);
      }
    }
    if (path.endsWith('.css') && /@import|url\(\s*['"]?(?:https?:)?\/\//.test(body)) say(path, 'loads something from another origin');
  }
  return out;
}
