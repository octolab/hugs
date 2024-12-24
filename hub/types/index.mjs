// The rule of each type of the contract: the one place where its addresses and the forms of its commands are written.
//
//   path(key, record, ctx)       the page of a card from the root of the site ('' is the root)
//   takes(key, record, ctx)      the first names at the root a card takes, besides catalog/
//   ways(record, ctx)            the ways to install the current version: { id, install, update, remove, start, stop }
//   pins(record, version, ctx)   the commands that install exactly that version, or null
//   neighbor(ref, ctx)           the page of a neighbour and its commands, or null when it has no page there
//   own                          the first names of the paths the site writes for itself
//   picture(key, record, ctx)    where the site serves the picture of a card; next to its page when a type gives none
//   many, main(items)            whether a repository may have several cards, and which of them stands for it
//
// ctx is a showcase: { repository, site, config }, the showcase of the card, or the showcase of the neighbour as the
// lock of the family names it.

import install from './install.mjs';
import brew from './brew.mjs';
import vanity from './vanity.mjs';
import skills from './skills.mjs';
import changelog from './changelog.mjs';

export const TYPES = { install, brew, vanity, skills, changelog };
export const ruleOf = (type) => (Object.hasOwn(TYPES, type) ? TYPES[type] : null);
