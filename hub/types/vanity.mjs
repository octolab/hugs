// The type vanity: the Go modules behind the host of a showcase site. The page of a module stands at its import path:
// <site>/<path of the module under the host>/. The root import stays at <site>/ and its card lives at <site>/_hub/root/.
// The root of the site belongs to the paths of modules, so the files of Hugs lie under _hub/. A module with packages
// main installs each of them with go install; a module without one is fetched with go get; a card without a version
// takes @latest.

import { at } from './common.mjs';

// The files of Hugs at the root of a site of modules: the pages and their twins, the manifest of the modules and
// _hub/, where everything else lies.
const OWN = ['_hub', 'modules.yml', 'robots.txt', 'sitemap.xml', 'llms.txt', '404.html', 'index.html', 'index.md', 'index.json', 'CNAME', '.nojekyll'];
// The names every page is written to: no segment of an import path may take one.
export const PAGE_FILES = ['index.html', 'index.md', 'index.json'];

export const hostOf = (site) => new URL(site).hostname;

// The path of the page of a module or a package from the root of the site: '' for the host itself, null for a path
// under another host.
export function pathOf(site, importPath) {
  const host = hostOf(site);
  if (importPath === host) return '';
  return importPath.startsWith(`${host}/`) ? `${importPath.slice(host.length + 1)}/` : null;
}

// The reference of a package or a module: the documentation the Go ecosystem keeps for every public import path.
export const docsOf = (importPath) => `https://pkg.go.dev/${importPath}`;

// The commands that install a module at a version, or at the latest when it has none.
export const installOf = (module, mains, tag) => {
  const version = tag || 'latest';
  return mains.length ? mains.map((path) => ({ id: 'go-install', command: `go install ${path}@${version}` })) : [{ id: 'go-get', command: `go get ${module}@${version}` }];
};

export default {
  type: 'vanity',
  view: 'go',
  cards: true,
  own: OWN,
  path: (key, record, { site }) => pathOf(site, record.module),
  // a module takes the first name of its import path at the root, and no segment of it may be the file of a page
  takes: (key, record, { site }) => {
    const path = pathOf(site, record.module);
    if (!path) return [];
    const segments = path.split('/').filter(Boolean);
    return [segments[0], ...segments.slice(1).filter((segment) => PAGE_FILES.includes(segment))];
  },
  // the picture of a card lies under _hub/, out of the way of the import paths
  picture: (key, record) => `_hub/catalog/${key}/${record.thumb}`,
  // a card is of a public module: its documentation is on pkg.go.dev
  reference: (record) => docsOf(record.module),
  ways: (record) => installOf(record.module, record.main_packages, record.tag).map(({ id, command }) => ({ id, install: command })),
  pins: (record, version) => installOf(version.module, version.main_packages, version.tag),
  neighbor: (ref, { site }) => {
    const path = pathOf(site, ref.module);
    return path === null ? null : { url: at(site, path), install: installOf(ref.module, ref.main_packages, ref.tag) };
  },
};
