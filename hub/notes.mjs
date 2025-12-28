// The release notes of Hugs itself, as pages of the site of a family: the stream of releases at changelog/ and a page
// per note at changelog/<tag>/, each with its twins. A note is one file, <tag>.md, in the folder of notes of the
// repository of Hugs: optional front matter with a one-line title and description, the heading "# <tag> — <Slogan>.",
// then Markdown. Only a small part of Markdown is read: headings, paragraphs, lists of "-", fenced code, `code`,
// **bold** and links to an absolute address. Everything else stays text, and every piece of text is escaped: a note
// never brings markup into a page. A note that does not follow this form stops the build, naming the file.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { esc, attr, page, pictureOf } from './shell.mjs';
import { compare } from './version.mjs';
import { CheckError, REPOSITORY } from './showcase.mjs';

// A tag of a release, as Semantic Versioning writes it with a v: no leading zeros, no build metadata.
export const TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const HEADING = /^# (\S+) [—–-] (.+)$/;
const FIELDS = ['title', 'description'];
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Where a link of a note may lead: an absolute address. A relative one would lead nowhere on the site.
const LINK = /^(?:https?:\/\/[^\s<>"\uE000\uE001]+|mailto:[^\s<>"\uE000\uE001]+)$/;

// The stream and the pages of the notes stand here on the site of a family.
export const NOTES_PATH = 'changelog/';
const STOP = [
  { id: 'a-note-installs-nothing', text: 'A release note says what changed in Hugs. It is not a way to install anything: a showcase takes Hugs by the commit of a release tag, in its own workflow.' },
  { id: 'no-consent', text: 'The person you work for did not ask to change a workflow or to move the commit of Hugs it runs.' },
];

function frontMatter(text, file) {
  if (!text.startsWith('---\n')) return [{}, text];
  const end = text.indexOf('\n---\n', 3);
  if (end < 0) throw new CheckError(`${file}: the front matter is not closed by a line ---`);
  const meta = {};
  for (const line of text.slice(4, end).split('\n')) {
    if (!line.trim()) continue;
    const pair = line.match(/^([A-Za-z_]+):[ \t]*(.*)$/);
    if (!pair) throw new CheckError(`${file}: a line of the front matter is not "key: value": ${line}`);
    const [, key, raw] = pair;
    if (!FIELDS.includes(key)) throw new CheckError(`${file}: the front matter holds ${FIELDS.join(' and ')}, not ${key}`);
    if (Object.hasOwn(meta, key)) throw new CheckError(`${file}: the front matter names ${key} twice`);
    let value = raw.trim();
    if (/^".*"$/.test(value)) {
      try { value = JSON.parse(value); } catch { throw new CheckError(`${file}: ${key} is a quoted string that does not close: ${value}`); }
    } else if (/^'.*'$/.test(value)) value = value.slice(1, -1).replace(/''/g, "'");
    if (/[\u0000-\u001f\u007f]/.test(String(value))) throw new CheckError(`${file}: ${key} holds a control character or a line break; it is one line of text`);
    if (/\]\(/.test(String(value))) throw new CheckError(`${file}: ${key} is plain text and holds no link`);
    meta[key] = String(value).trim();
  }
  return [meta, text.slice(end + 5)];
}

// What a note may not use: Markdown outside the subset would come out as a wrong page, so it stops the build.
const OUTSIDE = [
  [/^\s+(`{3,}|~{3,})/, 'an indented block of code'],
  [/^\s+[-*+][ \t]/, 'a nested list'],
  [/^[*+][ \t]/, 'a list of * or +'],
  [/^\s*\d+[.)][ \t]/, 'a numbered list'],
  [/^\s*>/, 'a quote'],
  [/^\s*\|/, 'a table'],
  [/^\s*([-*_])(?:[ \t]*\1){2,}[ \t]*$/, 'a rule'],
  [/^\s*(?:=+|-+)[ \t]*$/, 'an underlined heading'],
  [/^\s+#{1,6}[ \t]/, 'an indented heading'],
];

// The blocks of a note: { heading, text } | { paragraph } | { list: [text] } | { code }.
// A line that wraps goes on with its paragraph or its item, as GitHub reads it.
export function parse(markdown, file = 'a note') {
  const blocks = [];
  let open = null;
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    // a fence may name its language and more after it; only the language is kept
    const fence = line.match(/^(`{3,}|~{3,})(.*)$/);
    if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
      const close = new RegExp(`^${fence[1][0] === '`' ? '`' : '~'}{${fence[1].length},}[ \\t]*$`);
      const start = index + 1;
      const body = [];
      for (index += 1; index < lines.length && !close.test(lines[index]); index += 1) body.push(lines[index]);
      if (index >= lines.length) throw new CheckError(`${file}: the block of code that opens on line ${start} of the note is never closed`);
      blocks.push({ code: body.join('\n'), lang: (fence[2].trim().split(/\s+/)[0] || '').replace(/[^\w+.-]/g, '') });
      open = null;
      continue;
    }
    if (!line.trim()) { open = null; continue; }
    const outside = OUTSIDE.find(([pattern]) => pattern.test(line));
    if (outside) throw new CheckError(`${file}: ${outside[1]} is not in the Markdown a note may use: ${line.trim()}`);
    // an indented line goes on with an item of a list; anywhere else it would be code
    if (/^( {4}|\t)/.test(line) && !open?.list) throw new CheckError(`${file}: an indented block of code is not in the Markdown a note may use: ${line.trim()}`);
    const heading = line.match(/^(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/);
    if (heading) { blocks.push({ heading: heading[1].length, text: heading[2] }); open = null; continue; }
    const item = line.match(/^-[ \t]+(.*)$/);
    if (item) {
      if (!open?.list) { open = { list: [] }; blocks.push(open); }
      open.list.push(item[1].trim());
      continue;
    }
    if (open?.list) { open.list[open.list.length - 1] += ` ${line.trim()}`; continue; }
    if (open?.paragraph !== undefined) { open.paragraph += ` ${line.trim()}`; continue; }
    open = { paragraph: line.trim() };
    blocks.push(open);
  }
  return blocks;
}

// The spans of a line as markup: `code`, **bold** and [a link](https://…); the rest is text, escaped.
// Code comes first, as in CommonMark: a span opens with a run of backticks and closes with a run of the same length,
// and nothing inside it is read. It is held aside as a mark of the private use area while the rest is read.
const HELD = /\uE000(\d+)\uE001/g;
function codeSpans(text, file) {
  if (/[\uE000\uE001]/.test(text)) throw new CheckError(`${file}: a line holds a character of the private use area: ${text}`);
  const codes = []; let out = ''; let at = 0;
  for (;;) {
    const tick = text.indexOf('`', at);
    if (tick < 0) { out += text.slice(at); break; }
    const run = text.slice(tick).match(/^`+/)[0];
    const close = new RegExp(`(?<!\`)${run}(?!\`)`, 'g');
    close.lastIndex = tick + run.length;
    const end = close.exec(text);
    if (!end) throw new CheckError(`${file}: a span of code opened by ${run} is never closed: ${text}`);
    let code = text.slice(tick + run.length, end.index);
    if (code.length > 2 && code.startsWith(' ') && code.endsWith(' ') && code.trim()) code = code.slice(1, -1);
    out += `${text.slice(at, tick)}\uE000${codes.length}\uE001`;
    codes.push(code);
    at = end.index + run.length;
  }
  return { text: out, codes };
}
// An address may hold a pair of parentheses, so a link to a script is read as a link and refused. A link inside the
// words of a link stays text: an anchor holds no other anchor. What is left looks like no Markdown of the subset:
// a link with a title, a picture or bold that never closes stops the build.
const SPAN = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/g;
function spans(text, file, linked) {
  const rest = (piece) => {
    if (/\]\(|\*\*/.test(piece)) throw new CheckError(`${file}: a link or bold that is not in the Markdown a note may use: ${text.replace(HELD, '`…`')}`);
    return esc(piece);
  };
  let out = '';
  let last = 0;
  for (const match of text.matchAll(SPAN)) {
    out += rest(text.slice(last, match.index));
    if (match[1] !== undefined) out += `<strong>${spans(match[1], file, linked)}</strong>`;
    else {
      const href = match[3];
      if (text[match.index - 1] === '!') throw new CheckError(`${file}: a picture is not in the Markdown a note may use: ${match[0]}`);
      if (!LINK.test(href)) throw new CheckError(`${file}: the link "${match[2].replace(HELD, '`…`')}" leads to ${href.replace(HELD, '`…`') || 'nothing'}; a link of a note is an absolute address, https://…`);
      out += linked ? spans(match[2], file, linked) : `<a href="${attr(href)}">${spans(match[2], file, true)}</a>`;
    }
    last = match.index + match[0].length;
  }
  return out + rest(text.slice(last));
}
export function inline(text, file = 'a note') {
  const { text: held, codes } = codeSpans(String(text), file);
  return spans(held, file, false).replace(HELD, (_, index) => `<code>${esc(codes[Number(index)])}</code>`);
}

// The blocks as markup. shift: how many levels a heading of the note goes down on the page.
export function render(blocks, file = 'a note', { shift = 0 } = {}) {
  return blocks.map((block) => {
    if (block.code !== undefined) return `<pre tabindex="0"><code>${esc(block.code)}</code></pre>`;
    if (block.heading) { const level = Math.min(6, block.heading + shift); return `<h${level}>${inline(block.text, file)}</h${level}>`; }
    if (block.list) return `<ul>${block.list.map((item) => `<li>${inline(item, file)}</li>`).join('')}</ul>`;
    return `<p>${inline(block.paragraph, file)}</p>`;
  }).join('\n');
}

// The blocks as Markdown again, for the twin: its headings one level down, under the heading of the twin.
function markdownOf(blocks) {
  return blocks.map((block) => {
    if (block.code !== undefined) {
      const longest = Math.max(0, ...[...block.code.matchAll(/`+/g)].map((run) => run[0].length));
      const fence = '`'.repeat(Math.max(3, longest + 1));
      return `${fence}${block.lang || ''}\n${block.code}\n${fence}`;
    }
    if (block.heading) return `${'#'.repeat(Math.min(6, block.heading + 1))} ${block.text}`;
    if (block.list) return block.list.map((item) => `- ${item}`).join('\n');
    return block.paragraph;
  }).join('\n\n');
}

// One note, read and held to its form: everything that would make a wrong page stops here.
export function readNote(file, name, repository) {
  const tag = name.replace(/\.md$/, '');
  if (!TAG.test(tag)) throw new CheckError(`${file}: a note is named by the tag of its release, vX.Y.Z.md, and ${tag} is not one`);
  const text = readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const [meta, rest] = frontMatter(text, file);
  const lines = rest.split('\n');
  const first = lines.findIndex((line) => line.trim());
  const head = first < 0 ? null : lines[first].match(HEADING);
  if (!head) throw new CheckError(`${file}: a note starts with its heading, "# ${tag} — <slogan>."`);
  if (head[1] !== tag) throw new CheckError(`${file}: the heading names ${head[1]}, and the file is the note of ${tag}`);
  const title = lines[first].slice(2).trim();
  if (meta.title !== undefined && meta.title !== title) throw new CheckError(`${file}: the title of the front matter, "${meta.title}", is not the heading, "${title}"`);
  const slogan = head[2].trim().replace(/\.$/, '').trim();
  if (!slogan) throw new CheckError(`${file}: the heading names no slogan after ${tag}`);
  if (/[`*[\]<>]/.test(slogan)) throw new CheckError(`${file}: the slogan is plain text, without code, bold, links or markup: ${slogan}`);
  const blocks = parse(lines.slice(first + 1).join('\n'), file);
  if (blocks.some((block) => block.heading === 1)) throw new CheckError(`${file}: a note has one heading of level 1, its own first line`);
  return {
    tag, title, slogan, description: meta.description || '', file,
    html: render(blocks, file, { shift: 0 }), markdown: markdownOf(blocks),
    page: `${NOTES_PATH}${tag}/`, release: `https://github.com/${repository}/releases/tag/${tag}`,
  };
}

// The notes of a folder, the newest first by Semantic Versioning. Every .md file of the folder is a note.
// dir: the folder of notes; repository: the repository of Hugs on GitHub, where each tag has its release;
// thumb: a PNG the pages give the cards of social networks, or null.
export function readNotes({ dir, repository, thumb = null, releases = null }) {
  if (!dir || !existsSync(dir)) throw new CheckError(`${dir}: no folder of release notes here`);
  if (!REPOSITORY.test(String(repository || ''))) throw new CheckError(`${dir}: the release notes need the repository of Hugs on GitHub as owner/repo, not ${repository || 'nothing'}`);
  if (thumb) {
    if (!existsSync(thumb)) throw new CheckError(`${thumb}: the picture of the release notes is not there`);
    const head = readFileSync(thumb).subarray(0, 24);
    if (head.length < 24 || !head.subarray(0, 8).equals(PNG) || head.toString('latin1', 12, 16) !== 'IHDR') throw new CheckError(`${thumb}: the picture of the release notes is not a PNG`);
  }
  const notes = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.md')).map((entry) => entry.name).sort().map((name) => readNote(join(dir, name), name, repository));
  if (releases) {
    for (const note of notes) note.published_at = releases[note.tag];
  }
  return { notes: notes.filter((note) => !releases || note.published_at).sort((a, b) => compare(b.tag, a.tag)), repository, thumb };
}

const twins = [{ label: 'index.md', href: 'index.md', kind: 'markdown' }, { label: 'index.json', href: 'index.json', kind: 'json' }];
const stopMarkdown = ['## When to stop', '', 'Stop and ask the person you work for when:', '', ...STOP.map((item) => `- ${item.text}`), ''];
const latestChip = '<span class="chip on">latest</span>';

function streamBody(notes) {
  const entries = notes.map((note, index) => `<li><a class="card lift hn-entry" href="${attr(note.tag)}/"><span class="hn-tags"><span class="chip mono">${esc(note.tag)}</span>${index === 0 ? ` ${latestChip}` : ''}</span> <b class="subtitle">${esc(note.slogan)}</b>${note.description ? `<span class="muted">${esc(note.description)}</span>` : ''}<span class="small accent">Read the release <span class="arr">→</span></span></a></li>`).join('\n');
  return `<section class="section hn-head" aria-labelledby="top">
  <div class="glow" aria-hidden="true"></div>
  <div class="wrap">
    <p class="eyebrow">Changelog</p>
    <h1 class="display" id="top">Hugs, release by release.</h1>
    <p class="lead">What each release of Hugs changed, newest first.</p>
  </div>
</section>
<section class="section tight" aria-label="Releases of Hugs">
  <div class="wrap"><ol class="hn-list">
${entries}
  </ol></div>
</section>`;
}

function noteBody(note, { newer, older, latest }) {
  const side = (other, word) => (other ? `<a class="card lift" href="../${attr(other.tag)}/"><span class="mono small dim">${word}</span><b>${esc(other.tag)}</b><span class="muted small">${esc(other.slogan)}</span></a>` : '<span></span>');
  return `<article class="section tight hn-note" aria-labelledby="top">
  <div class="wrap hn-col">
    <p class="eyebrow"><a href="../">Changelog</a> / ${esc(note.tag)}</p>
    <h1 class="title" id="top">Hugs ${esc(note.tag)}: ${esc(note.slogan)}</h1>
    ${note.published_at ? `<time datetime="${attr(note.published_at)}">${esc(note.published_at.slice(0, 10))}</time>` : ''}
    <p class="hn-tags">${latest ? `${latestChip} ` : ''}<a class="chip plain" href="${attr(note.release)}">${esc(note.tag)} on GitHub <span class="arr">↗</span></a></p>
    ${note.description ? `<p class="lead">${esc(note.description)}</p>` : ''}
    <div class="hn-prose">
${note.html}
    </div>
    ${older || newer ? `<nav class="cl-pager" aria-label="Releases of Hugs">${side(older, '← older')}${side(newer, 'newer →')}</nav>` : ''}
  </div>
</article>`;
}

// The pages of the notes on the site of a family. ctx: { site, line, palette, footLinks }: the site of the family, the
// showcases its bar names, the entries of its search from its root, and its foot for a given way up to its root.
export function buildNotes({ notes, repository, thumb }, ctx) {
  const files = new Map(); const copies = [];
  if (!notes.length) return { files, copies };
  const base = `${ctx.site}/${NOTES_PATH}`;
  const image = thumb ? pictureOf(thumb, `${base}thumb.png`) : null;
  if (thumb) copies.push([thumb, `${NOTES_PATH}thumb.png`]);
  const up = (levels) => (href) => (/^(https?:|#)/.test(href) ? href : `${'../'.repeat(levels)}${href}`);
  const palette = [...ctx.palette, ...notes.map((note) => ({ title: `Hugs ${note.tag}`, hint: note.slogan, group: 'release of Hugs', href: note.page, icon: '◷' }))];
  const shell = (levels, options) => page({
    hub: 'hugs', root: '../'.repeat(levels), line: ctx.line, self: '../'.repeat(levels), home: '../'.repeat(levels), image, twins,
    palette: palette.map((entry) => ({ ...entry, href: up(levels)(entry.href) })),
    headExtra: `<link rel="stylesheet" href="${'../'.repeat(levels)}kit/changelog.css"><link rel="stylesheet" href="${'../'.repeat(levels)}kit/notes.css">`,
    footLinks: ctx.footLinks('../'.repeat(levels)), ...options,
  });
  const latest = notes[0];

  files.set(`${NOTES_PATH}index.html`, shell(1, {
    title: 'Changelog · Hugs', description: 'What each release of Hugs changed, newest first.', canonical: base, body: streamBody(notes),
    alternates: [{ type: 'text/markdown', href: 'index.md', title: 'This page as Markdown' }, { type: 'application/json', href: 'index.json', title: 'The releases of Hugs as JSON' }],
    jsonld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Changelog of Hugs', url: base, hasPart: notes.map((note) => ({ '@type': 'TechArticle', headline: `Hugs ${note.tag}: ${note.slogan}`, datePublished: note.published_at, url: `${base}${note.tag}/` })) },
  }));
  files.set(`${NOTES_PATH}index.md`, [
    '# Hugs: the changelog', '', `Every release of Hugs, newest first. The latest is ${latest.tag}. Each note is the release as published on GitHub, at https://github.com/${repository}/releases.`, '',
    ...stopMarkdown,
    '## Releases', '', ...notes.map((note, index) => `- [${note.tag}](${note.tag}/index.md)${index === 0 ? ' (latest)' : ''}: ${note.slogan}.${note.description ? ` ${note.description}` : ''}`), '',
  ].join('\n'));
  files.set(`${NOTES_PATH}index.json`, `${JSON.stringify({
    schema: 1, document: 'release-notes', product: 'Hugs', repository, url: base, latest: latest.tag, stop_if: STOP,
    items: notes.map((note) => ({ tag: note.tag, published_at: note.published_at, slogan: note.slogan, description: note.description || null, page: `${note.tag}/`, record: `${note.tag}/index.json`, url: `${base}${note.tag}/`, release: note.release })),
  }, null, 2)}\n`);

  notes.forEach((note, index) => {
    const newer = notes[index - 1] || null; const older = notes[index + 1] || null;
    const url = `${base}${note.tag}/`;
    files.set(`${note.page}index.html`, shell(2, {
      title: `Hugs ${note.tag}: ${note.slogan}`, description: note.description || note.slogan, canonical: url,
      body: noteBody(note, { newer, older, latest: index === 0 }),
      alternates: [{ type: 'text/markdown', href: 'index.md', title: 'This note as Markdown' }, { type: 'application/json', href: 'index.json', title: 'This note as JSON' }],
      jsonld: { '@context': 'https://schema.org', '@type': 'TechArticle', headline: `Hugs ${note.tag}: ${note.slogan}`, datePublished: note.published_at, description: note.description || undefined, url, about: { '@type': 'SoftwareApplication', name: 'Hugs', softwareVersion: note.tag, codeRepository: `https://github.com/${repository}` } },
    }));
    files.set(`${note.page}index.md`, [
      `# Hugs ${note.tag}: ${note.slogan}`, '',
      `- Tag: ${note.tag}${index === 0 ? ' (latest)' : ''}`, `- Release: ${note.release}`, ...(note.published_at ? [`- Published: ${note.published_at}`] : []), `- Address: ${url}`,
      ...(newer ? [`- Newer: [${newer.tag}](../${newer.tag}/index.md)`] : []), ...(older ? [`- Older: [${older.tag}](../${older.tag}/index.md)`] : []),
      '- Every release: [the changelog](../index.md)', '',
      ...(note.description ? [note.description, ''] : []),
      ...stopMarkdown,
      '## The note', '', note.markdown, '',
    ].join('\n'));
    files.set(`${note.page}index.json`, `${JSON.stringify({
      schema: 1, document: 'release-note', product: 'Hugs', tag: note.tag, published_at: note.published_at, latest: index === 0, title: note.title, slogan: note.slogan, description: note.description || null,
      url, release: note.release, newer: newer ? newer.tag : null, older: older ? older.tag : null, stop_if: STOP,
      note: { format: 'markdown', text: note.markdown },
    }, null, 2)}\n`);
  });
  return { files, copies };
}
