// The shell of the line: the head, the bar and the foot every site shares.

import { readFileSync } from 'node:fs';

export const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
// A command stops at an argument it does not know: a misspelt flag would otherwise build or take something else.
export function known(args, takes, usage) {
  for (let index = 0; index < args.length; index += 1 + takes[args[index]]) {
    if (!Object.hasOwn(takes, args[index])) throw new Error(`the argument ${args[index]} is not one of ${usage}`);
    if (takes[args[index]] && args[index + 1] === undefined) throw new Error(`the argument ${args[index]} takes a value: ${usage}`);
  }
}

export const attr = esc;
// A picture of the kit that has volume. The page holds the still picture; the script of the kit reads its depth map,
// which lies next to it, and turns it to the reader. It only decorates: the page says the same in words.
export const relief = (name, root = '', { cls = '', hue, lazy = true } = {}) => `<span class="relief${cls ? ` ${cls}` : ''}" data-relief="${name}"${hue === undefined ? '' : ` style="--hue:${hue}"`} aria-hidden="true"><img src="${attr(root)}kit/art/${name}.webp" alt="" width="720" height="720"${lazy ? ' loading="lazy"' : ''} decoding="async"></span>`;
// A command as markup: each word is a piece that does not break inside, so a line never ends in the middle of a flag;
// it wraps between words, and a long address may also break after a slash or before @, never inside a name.
export const words = (command) => String(command ?? '').split(' ').map((word) => `<span>${esc(word).replace(/([^:/])\/(?=[^/])/g, '$1/<wbr>').replace(/(.)@/g, '$1<wbr>@')}</span>`).join(' ');

// What a showcase of each type looks like: its tone, its words and its door. The look belongs to the type; where a
// showcase lives and which repository holds it come from its own hugs.json and from the lock of its family.
// `go` is the look of the type vanity: its pictures and its tone were drawn as the catalog of Go.
export const VIEWS = {
  install: { hue: 155, act: 'Install the tool', label: 'Install', noun: 'scripts', door: 'Script', what: 'Install scripts: one line, checked against the release.' },
  brew: { hue: 75, act: 'Manage the package', label: 'Brew', noun: 'packages', door: 'Homebrew', what: 'The Homebrew tap: formulae, casks and local services.' },
  go: { hue: 222, act: 'Import the module', label: 'Go', noun: 'modules', door: 'Go module', what: 'Go modules under one import path.' },
  skills: { hue: 300, act: 'Teach your agent', label: 'Skills', noun: 'skills', door: 'Agent skills', what: 'Agent skills that teach a coding agent the tools.' },
  changelog: { hue: 25, act: 'Follow releases', label: 'Changelog', noun: 'announcements', door: 'Changelog', what: 'Release announcements: what shipped, and when.' },
};
// The look of each type of the contract.
export const VIEW_OF = { install: 'install', brew: 'brew', vanity: 'go', skills: 'skills', changelog: 'changelog' };
// A part that is not whole yet says so with one word: live is in the build and checked by it, building has a part in it.
const STATUS_MARK = { live: '●', building: '◐' };
export const statusChip = (status) => `<span class="chip status-${status}">${STATUS_MARK[status]} ${status}</span>`;
// The types as a reader walks them: the four channels a product is installed through, then the changelog, which runs
// across them in time.
export const TYPE_ORDER = ['install', 'brew', 'vanity', 'skills', 'changelog'];
// A host as a reader sees it: the site without https://.
export const hostOf = (site) => String(site).replace(/^https:\/\//, '');
// A line of a terminal: it may break after a slash of an address, never inside a name.
export const breaks = (line) => esc(line).split(/(\s+)/).map((piece) => { const cut = piece.replace(/([^:/\s])\/(?=[^/\s])/g, '$1/<wbr>'); return /\S-\S/.test(piece) ? `<span class="nb">${cut}</span>` : cut; }).join('');

// A colour of the kit as sRGB, for the places that cannot read CSS variables: the icon of a tab.
const srgb = (L, C, h) => {
  const a = C * Math.cos((h * Math.PI) / 180); const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3; const k = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * k, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * k, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * k];
  return `#${out.map((value) => { const v = Math.min(1, Math.max(0, value)); return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0'); }).join('')}`;
};
// The mark: two arms hug a stack of five cushions, one in the tone of each catalog. It is the line drawing of the
// glossy logo of the kit (kit/art/logo.webp), and the same on every site of the line. In plain text it is written 👐.
const n2 = (value) => String(Math.round(value * 100) / 100);
// an arm comes from behind the stack, goes round its side and ends in a mitten on the front
const ARMS = [['M10 16.5C2.5 19 1.5 31.5 8.5 35.8c3 1.8 6.5 1.2 8.7-.8', 'M15.8 35.4l2.7-1.9'], ['M38 16.5c7.5 2.5 8.5 15 1.5 19.3-3 1.8-6.5 1.2-8.7-.8', 'M32.2 35.4l-2.7-1.9']];
export const mark = ({ arms = 'currentColor', attrs = 'aria-hidden="true"', tones = TYPE_ORDER.map((type) => srgb(0.76, 0.15, VIEWS[VIEW_OF[type]].hue)) } = {}) => {
  const [top, ...rest] = tones;
  const bands = rest.map((tone, index) => `<path stroke="${tone}" d="M12.5 ${n2(17.2 + index * 5.4)}l11.5 5 11.5-5"/>`).join('');
  return `<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round" ${attrs}><path fill="${top}" stroke="${top}" stroke-width="3.4" d="M24 5.5l11.5 5-11.5 5-11.5-5z"/><g stroke-width="4.2">${bands}</g><g stroke="${arms}">${ARMS.map(([arm, hand]) => `<path stroke-width="4.2" d="${arm}"/><path stroke-width="6.8" d="${hand}"/>`).join('')}</g></svg>`;
};
const MARK = mark();
// The line drawing of each catalog, after its glossy picture: a box, two mugs that clink, a crowned face,
// a stack of books, a megaphone. It takes the colour of the text around it.
const MUG = '<rect x="-7" y="-9.5" width="14" height="20" rx="3.2"/><rect x="-3.4" y="-3" width="6.8" height="9.5" rx="1.2" fill="currentColor" stroke="none"/><path d="M7-4.5h2A3.5 3.5 0 0 1 12.5-1v2.5A3.5 3.5 0 0 1 9 5H7"/>';
const GLYPHS = {
  install: '<path d="M24 5l17 9v19L24 43 7 33V14z"/><path d="M7 14l17 9 17-9M24 23v20"/><path d="M17.9 8.2l17 9M13.1 10.8l17 9"/>',
  brew: `<g transform="translate(15.5 29) rotate(11) scale(-1 1)">${MUG}</g><g transform="translate(32.5 29) rotate(-11)">${MUG}</g><path d="M24 4.5v5M17 6.5l2.3 4M31 6.5l-2.3 4"/>`,
  go: '<circle cx="24" cy="31" r="11"/><path d="M12.8 29.8a2.8 2.8 0 0 0 0 5.2M35.2 29.8a2.8 2.8 0 0 1 0 5.2"/><path fill="currentColor" stroke-width="2" d="M13.3 28.5a11 11 0 0 1 21.4 0q-5.2-5-10.7-2.2-5.5-2.8-10.7 2.2z"/><path fill="currentColor" stroke-width="2.4" d="M16 15V8.5l4 3.5 4-6 4 6 4-3.5V15z"/><g fill="currentColor" stroke="none"><circle cx="16" cy="6.5" r="1.9"/><circle cx="24" cy="4" r="1.9"/><circle cx="32" cy="6.5" r="1.9"/><circle cx="19.8" cy="32.5" r="1.7"/><circle cx="28.2" cy="32.5" r="1.7"/></g><path stroke-width="2.6" d="M20.8 36.8q3.2 2.6 6.4 0"/>',
  skills: '<path fill="currentColor" d="M24 5.5L42 13l-18 7.5L6 13z"/><path d="M6 13a3.6 3.6 0 0 0 0 7.2l18 7.5 18-7.5M6 20.2a3.6 3.6 0 0 0 0 7.2l18 7.5 18-7.5M6 27.4a3.6 3.6 0 0 0 0 7.2l18 7.5 18-7.5"/>',
  changelog: '<g transform="rotate(-12 24 24)"><path d="M12 19.5l17.5-8.7a1.4 1.4 0 0 1 2 1.3v23.8a1.4 1.4 0 0 1-2 1.3L12 28.5z"/><path fill="currentColor" d="M12 19v10H9.5A3.5 3.5 0 0 1 6 25.5v-3A3.5 3.5 0 0 1 9.5 19z"/><path stroke-width="5.4" d="M15.5 31.5l1.8 6.5"/></g><path d="M35.5 11.5l3.7-3.9M37.7 21l4.8-1M38.5 29.5l4.3 1.8"/>',
};
export const glyph = (hub, attrs = 'aria-hidden="true"') => `<svg class="glyph" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${GLYPHS[hub]}</svg>`;
const ICONS = {
  theme: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5.25" stroke="currentColor" stroke-width="1.5"/><path d="M8 2.75a5.25 5.25 0 0 0 0 10.5z" fill="currentColor"/></svg>',
  search: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.25" stroke="currentColor" stroke-width="1.5"/><path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
};

// root: the path from this page to the files of the kit ('' or '../'…); hub: 'hugs' or the look of a showcase.
// line: the showcases of the family as the bar and the foot name them, each { view, href, host, what, current };
// self: where the showcase of this page starts; home: the site of the family, or the showcase itself outside one.
// The picture a page gives the cards of social networks: its address on the site and its size, read from the PNG.
export function pictureOf(file, url) {
  const head = readFileSync(file).subarray(0, 24);
  return { url, width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

export function page({ hub, root, lang = 'en', headFirst = '', image = null, title, description, canonical, body, twins = [], palette = [], line = [], self = './', home, jsonld, alternates = [], headExtra = '', scripts = [], footLinks }) {
  const dot = hub === 'hugs' ? '' : ` style="--mark-dot: var(--accent)"`;
  if (canonical && !image) image = { url: new URL(`${root}kit/share.png`, canonical).href, width: 2400, height: 1260 };
  const crumb = hub === 'hugs'
    ? `<a class="mark" href="${attr(home)}" aria-label="Hugs, home">${MARK}<span>Hugs</span></a>`
    : `<span class="mark"${dot}><a class="mark" href="${attr(home)}" aria-label="Hugs, the family">${MARK}<span class="word">Hugs</span></a><span class="slash">/</span><a class="hub" href="${attr(self)}">${esc(VIEWS[hub].label.toLowerCase())}</a></span>`;
  const bar = line.map((entry) => `<a href="${attr(entry.href)}" style="--dot:${VIEWS[entry.view].hue}"${entry.current ? ' aria-current="page"' : ''} title="${attr(entry.what)}">${glyph(entry.view)}<span>${esc(entry.view)}</span></a>`).join('');
  const twinTabs = twins.map((twin, index) => `<button type="button" data-tab="${attr(twin.href)}" aria-selected="${index === 0}">${esc(twin.label)}</button>`).join('');
  const alt = alternates.map((item) => `<link rel="alternate" type="${attr(item.type)}" href="${attr(item.href)}" title="${attr(item.title)}">`).join('\n');
  const readers = twins.map((twin) => `<a href="${attr(twin.href)}">${esc(twin.label)}</a>`).join('');
  return `<!doctype html>
<html lang="${lang}" data-hub="${hub}" data-view="people">
<head>
${headFirst}${headFirst ? '\n' : ''}<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${attr(description)}">
${canonical ? `<link rel="canonical" href="${attr(canonical)}">
<link rel="describedby" href="${new URL(canonical).origin}/llms.txt" type="text/plain">` : ''}
<meta name="color-scheme" content="dark light">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:type" content="website">
${image ? `<meta property="og:image" content="${attr(image.url)}">\n<meta property="og:image:width" content="${image.width}">\n<meta property="og:image:height" content="${image.height}">\n<meta name="twitter:card" content="summary_large_image">\n` : ''}${alt}
<link rel="icon" type="image/png" href="${root}kit/art/${VIEWS[hub] ? hub : 'hugs'}.icon.png">
<script>(()=>{const d=document.documentElement;d.classList.add('js');setTimeout(()=>{if(!window.hugs)d.classList.remove('js')},4000);try{const t=localStorage.getItem('hugs:theme');if(t)d.dataset.theme=t}catch{}})()</script>
<link rel="stylesheet" href="${root}kit/kit.css">
<link rel="stylesheet" href="${root}kit/motion.css">
${headExtra}
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
<header class="bar">
  <div class="wrap bar-in">
    ${crumb}
    <nav class="hubs" aria-label="The showcases of the family">${bar}</nav>
    <div class="bar-tools">
      <div class="seg" role="group" aria-label="Who reads this page">
        <button type="button" data-view-set="people" aria-pressed="true">People</button>
        <button type="button" data-view-set="agents" aria-pressed="false">Agents</button>
      </div>
      <button type="button" class="icon-btn" data-palette-open aria-label="Search this site" title="Search  ⌘K">${ICONS.search}</button>
      <button type="button" class="icon-btn" data-theme-toggle aria-label="Switch between light and dark">${ICONS.theme}</button>
    </div>
  </div>
</header>
<main id="main" tabindex="-1">
<div class="people">
${body}
</div>
<section class="pane" aria-label="What an agent reads at this address" data-twins="${attr(JSON.stringify(twins))}">
  <div class="wrap pane-in">
    <div>
      <p class="eyebrow">The same address, the other reader</p>
      <h2 class="title" style="margin-top:14px" tabindex="-1">What an agent reads here.</h2>
    </div>
    <p class="pane-note">The same facts as Markdown and JSON: these files sit next to the page. <button type="button" class="btn" data-view-set="people" data-needs-js><span class="arr">←</span> Back to the page</button></p>
    <p class="pane-files">${twins.map((twin) => `<a href="${attr(twin.href)}">${esc(twin.label)}</a>`).join('')}</p>
    <div class="pane-doc" data-tabs-scope>
      <div class="pane-tabs" data-tabs aria-label="Files at this address">${twinTabs}<span class="size"></span><a class="door plain" data-twin-open href="${attr(twins[0]?.href || '#')}">open the file <span class="ext">↗</span></a></div>
      <pre tabindex="0" data-tabs-shared></pre>
    </div>
  </div>
</section>
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <div>
      <a class="mark" href="${attr(home)}">${MARK}<span>Hugs</span></a>
      <p style="margin-top:12px;max-width:34ch">Helping open source makers deliver value in the AI age.</p>
    </div>
    ${line.length ? `<div><h4>The family</h4><ul>${line.map((entry) => `<li><a href="${attr(entry.href)}">${esc(entry.host)}</a></li>`).join('')}</ul></div>` : ''}
    ${footLinks || ''}
    <p class="readers"><span>This page for agents:</span>${readers}<button type="button" data-theme-toggle>Switch theme</button></p>
  </div>
</footer>
<p class="vh" id="say" role="status" aria-live="polite"></p>
<dialog class="palette" aria-label="Search this site">
  <input type="search" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list" placeholder="Search products, pages and commands…" aria-label="Search" autocomplete="off" spellcheck="false">
  <ul id="palette-list" role="listbox" aria-label="Results"></ul>
</dialog>
<script type="application/json" id="palette-data">${JSON.stringify(palette).replace(/</g, '\\u003c')}</script>
<script src="${root}kit/kit.js" defer onerror="document.documentElement.classList.remove('js')"></script>
<script src="${root}kit/motion.js" defer></script>
${body.includes('data-relief=') ? `<script src="${root}kit/relief.js" defer></script>` : ''}
${scripts.map((src) => `<script src="${attr(src)}" defer></script>`).join('\n')}
</body>
</html>
`;
}

// The page a site answers an unknown address with: GitHub Pages serves 404.html for every path it does not hold, at
// any depth, so the page names every file from the root of the site. assets: where the site keeps the kit ('' or
// '_hub/'); host: the site as a reader sees it.
export function notFound({ hub, assets = '', host, line = [], home }) {
  const noun = VIEWS[hub]?.noun || 'products';
  return page({
    hub, root: `/${assets}`, line, self: '/', home: home || '/', headExtra: '<meta name="robots" content="noindex">',
    title: `Not found · ${host}`, description: `No page answers at this address of ${host}.`,
    twins: [{ label: 'index.md', href: '/index.md', kind: 'markdown' }, { label: 'index.json', href: '/index.json', kind: 'json' }],
    body: `<section class="section hero">
  <div class="wrap">
    <p class="eyebrow">Not found</p>
    <h1 class="display">Nothing here.</h1>
    <p class="lead">No page answers at this address. The ${esc(noun)} and their addresses are on <a href="/">${esc(host)}</a>.</p>
  </div>
</section>`,
  });
}
