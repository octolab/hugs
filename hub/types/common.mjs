// What the rules of the types share: the files every site of a showcase writes for itself, and the page of a card in
// catalog/. A rule names every address and composes every command of its type from the facts of a record, the
// hugs.json of the showcase and, for a neighbour, the line of its showcase in the lock of the family. Nothing else
// holds an address or the form of a command.

// The first names of the paths a site of a showcase writes for itself: no page of a card and no file of the
// inventory may stand there.
export const OWN = ['robots.txt', 'sitemap.xml', 'schema', '404.html', 'index.html', 'index.md', 'index.json', 'feed.xml', 'llms.txt', 'kit', 'catalog', 'CNAME', '.nojekyll'];

// The page of a card in catalog/, from the root of the site.
export const catalogPath = (key) => `catalog/${key}/`;

// The site of a showcase and a path on it.
export const at = (site, path = '') => `${site}/${path}`;
