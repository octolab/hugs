// The pages and files of the inventory of a type: what a showcase serves besides its cards.
//
// install: the installer of every card at /<name>, the installer a version keeps for an earlier layout at its own
// path under history/, and the showcase's own dist/ at the paths it has there. A card takes the address of a release
// script of dist/ (one a tool generated): that file is a leftover and is not served. A card
// never takes a directory of dist/ or a file the showcase keeps as its own, and no file of dist/ takes a path of the
// site itself.
//
// vanity: a page per package of every entry of modules/ and per directory between a package and the root of its
// module, so that every prefix of an import path resolves; on each, go-import and go-source come first in the head,
// once each, and nothing redirects. A private module has its import pages and no card and no link to pkg.go.dev.
// modules.yml is the manifest of the entries.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { walk, CheckError } from './showcase.mjs';
import { servedAt } from './types/install.mjs';
import { PAGE_FILES, docsOf, pathOf } from './types/vanity.mjs';
import { esc, attr, page } from './shell.mjs';
import { upOf } from './catalogs.mjs';

// What a file of dist/ is, by its content: null for a file without #!.
export function kindOf(text, path) {
  if (!text.startsWith('#!')) return null;
  // a script a tool wrote, by the marks generated code carries: the Go convention "Code generated … DO NOT EDIT."
  // or the line "# generator: <owner>/<tool>[@<version>]" an installer of an action carries; whoever wrote it
  if (/^# Code generated .* DO NOT EDIT\.$/m.test(text) || /^# generator: [\w.-]+\/[\w.-]+(?:@\S+)?$/m.test(text)) return 'generated';
  if (path.startsWith('vendor/')) return 'vendor';
  return 'script';
}

// The files install serves besides its pages: [file in the showcase, path on the site].
export function installInventory(show) {
  const { root, cards, rule } = show;
  const copies = [];
  const taken = new Set(cards.map((card) => card.key));
  for (const card of cards) {
    copies.push([join(card.dir, card.record.script), card.key]);
    for (const version of card.versions) {
      const served = servedAt(version.installer);
      if (!served || served === card.key || copies.some(([, path]) => path === served)) continue;
      copies.push([join(root, version.installer), served]);
    }
  }
  const dist = walk(root, 'dist').map((path) => path.slice('dist/'.length));
  for (const path of dist) {
    if (rule.own.some((own) => own.toLowerCase() === path.split('/')[0].toLowerCase())) throw new CheckError(`dist/${path}: takes ${path.split('/')[0]}, a path the site of install writes for itself`);
  }
  for (const key of taken) {
    if (existsSync(join(root, 'dist', key)) && statSync(join(root, 'dist', key)).isDirectory()) throw new CheckError(`catalog/${key}/: takes dist/${key}/, a directory the showcase keeps as its own`);
  }
  for (const path of dist) {
    if (!taken.has(path)) { copies.push([join(root, 'dist', path), path]); continue; }
    const kind = kindOf(readFileSync(join(root, 'dist', path), 'utf8'), path);
    if (kind !== 'generated') throw new CheckError(`catalog/${path}/: takes dist/${path}, a file the showcase keeps as its own`);
  }
  return copies;
}

// The scripts of dist/ the site of install serves without a card: the addresses that answered before the records of
// catalog/, until their project publishes a record. A file without #! and a vendored script are not among them.
export function olderOf(show) {
  const taken = new Set(show.cards.map((card) => card.key));
  return walk(show.root, 'dist').map((path) => path.slice('dist/'.length))
    .filter((path) => !taken.has(path) && !path.startsWith('vendor/') && !['vendor', null].includes(kindOf(readFileSync(join(show.root, 'dist', path), 'utf8'), path)));
}

// The two tags the go command and the tools of godoc read, from the entry of a module.
export function discovery(entry) {
  const [module, url, branch] = [entry.module, entry.repository, entry.branch].map(attr);
  return `<meta name="go-import" content="${module} git ${url}">\n<meta name="go-source" content="${module} ${url} ${url}/tree/${branch}{/dir} ${url}/blob/${branch}{/dir}/{file}#L{line}">`;
}

// The pages of an entry: its packages and their parents inside the module, as import paths.
const rendered = (entry) => {
  const pages = new Set();
  for (const inside of entry.packages) {
    let path = inside;
    for (;;) { pages.add(`${entry.module}${path}`); if (!path) break; path = path.slice(0, path.lastIndexOf('/')); }
  }
  return [...pages].sort();
};

// modules.yml, the entries as the site publishes them, block by block.
export function manifest(entries) {
  return entries.map((entry) => {
    const { repository: url, branch, module } = entry;
    return [`- prefix: ${module}\n`, '  import:\n', `    - url: ${url}\n`, '      vcs: git\n', '      source:\n', `        url:  ${url}\n`, `        dir:  ${url}/tree/${branch}{/dir}\n`, `        file: ${url}/blob/${branch}{/dir}/{file}#L{line}\n`, '  packages:\n', ...entry.packages.map((inside) => `    - ${module}${inside}\n`), `  tags: [ ${entry.topics.join(', ')} ]\n`].join('');
  }).join('');
}

// Every page of the entries, from the root of the site, with the entry it answers for. A page another entry also
// writes, a module under another host, and a path that takes a file of the site stop the build.
export function importPages(show) {
  const { config, rule } = show;
  const entries = show.modules.map(({ entry }) => entry).sort((a, b) => (a.module < b.module ? -1 : a.module > b.module ? 1 : 0));
  const pages = new Map();
  for (const entry of entries) {
    for (const importPath of rendered(entry)) {
      const path = pathOf(config.site, importPath);
      const where = `modules/${entry.module}.json`;
      if (path === null) throw new CheckError(`${where}: ${importPath} is not under the host of ${config.site}`);
      const segments = path.split('/').filter(Boolean);
      if (segments.length && rule.own.some((own) => own.toLowerCase() === segments[0].toLowerCase())) throw new CheckError(`${where}: ${importPath} would take ${segments[0]}, a path the site of vanity writes for itself`);
      if (segments.some((segment) => PAGE_FILES.includes(segment.toLowerCase()))) throw new CheckError(`${where}: ${importPath} has a segment named like the file of a page`);
      if (pages.has(path)) throw new CheckError(`${where}: ${importPath} is a page of ${pages.get(path).entry.module} too`);
      pages.set(path, { entry, importPath });
    }
  }
  return { entries, pages };
}

// The page of a package or a directory that has no card: for the go command, and for a person who follows the path.
function importPage({ entry, importPath }, path, ctx, cards) {
  const back = upOf(path);
  const rel = importPath.slice(entry.module.length);
  const isRoot = rel === '';
  const isPackage = entry.packages.includes(rel);
  const isPublic = entry.visibility === 'public';
  const modulePath = pathOf(ctx.show.config.site, entry.module);
  const kind = isRoot ? 'Module' : isPackage ? 'Package' : 'Directory';
  const below = entry.packages.filter((inside) => inside.startsWith(`${rel}/`) && inside !== rel);
  const tree = `${entry.repository}/tree/${entry.branch}${rel}`;
  const links = [
    isPublic && isPackage ? `<a class="btn" href="${attr(docsOf(importPath))}">Documentation on pkg.go.dev <span class="arr">↗</span></a>` : '',
    `<a class="btn" href="${attr(tree)}">Source on GitHub <span class="arr">↗</span></a>`,
    !isRoot ? `<a class="btn" href="${attr(`${back}${modulePath}` || './')}">The module <span class="arr">→</span></a>` : '',
  ].filter(Boolean).join('');
  const facts = [
    ...(isRoot ? [] : [['Import path', esc(importPath)]]),
    ['Module', esc(entry.module)],
    ['Version', entry.version ? esc(entry.version) : 'not released through the showcase yet: go get takes the latest tag or commit'],
    ['Repository', `<a href="${attr(entry.repository)}">${esc(entry.repository.replace(/^https:\/\/github\.com\//, ''))}</a> · ${esc(entry.branch)}`],
    ['Visibility', esc(entry.visibility)],
  ];
  const body = `<section class="section tight product">
  <div class="wrap">
    <p class="small"><a class="muted" href="${attr(back || './')}">← ${esc(ctx.host)}</a></p>
    <header class="product-head">
      <div>
        <p class="eyebrow">${esc(kind)} · ${isPublic ? 'module' : 'private module'}</p>
        <h1 class="title">${esc(importPath.split('/').pop())}</h1>
        <p class="lead" style="margin-top:8px">${isRoot ? `The import path <code>${esc(importPath)}</code>.` : `${isPackage ? 'A package' : 'A directory'} of the module <code>${esc(entry.module)}</code>.`}</p>
      </div>
    </header>
    <div class="product-grid">
      <div class="product-main">
        ${!isPublic ? `<p class="way-note small muted">A private module: go get works for those with access to its repository, with <code>GOPRIVATE=${esc(entry.module)}</code> and git credentials for GitHub.</p>` : ''}
        ${rel.split('/').includes('internal') ? '<p class="way-note small muted">An <code>internal</code> package: only the code of its own module may import it.</p>' : ''}
        <div class="card flat trust"><dl>${facts.map(([key, value]) => `<div><dt>${esc(key)}</dt><dd>${value}</dd></div>`).join('')}</dl></div>
        ${below.length ? `<h2 class="subtitle">${isRoot ? 'Packages' : 'Packages below'}</h2><ol class="versions">${below.map((inside) => `<li><a class="mono" href="${attr(`${back}${pathOf(ctx.show.config.site, `${entry.module}${inside}`)}`)}">${esc(inside.slice(rel.length + 1))}</a></li>`).join('')}</ol>` : ''}
      </div>
      <aside class="product-side">${links}</aside>
    </div>
  </div>
</section>`;
  return page({
    hub: ctx.view, line: ctx.line, home: ctx.home || back || './', self: back || './', root: `${back}${ctx.assets}`, headFirst: discovery(entry),
    title: `${importPath} · ${ctx.host}`, description: `${importPath}: a Go ${isRoot ? 'module' : isPackage ? 'package' : 'directory'} of ${entry.module}.`, canonical: `${ctx.base}${path}`, body,
    headExtra: `<link rel="stylesheet" href="${back}${ctx.assets}kit/catalog.css">`,
  });
}

// The import pages vanity writes besides the pages of its cards, and modules.yml. cards: the paths of the pages the
// cards have, which carry the tags themselves.
export function vanityInventory(show, ctx, cards) {
  const { entries, pages } = importPages(show);
  const files = new Map();
  for (const [path, at] of pages) if (path !== '' && !cards.has(path)) files.set(`${path}index.html`, importPage(at, path, ctx, cards));
  files.set('modules.yml', manifest(entries));
  return { files, head: (path) => (pages.has(path) ? discovery(pages.get(path).entry) : '') };
}

