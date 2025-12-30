// The number of the contract this Hugs reads, and how it reads a document of an earlier number.
//
// A contract grows by numbers: the next number reads the one before it as long as UPGRADES has the step between them.
// A document of an earlier number with a way to this one is read in memory as this number, with a warning that names
// it and says to publish it again; with no way, it is refused. A document of a later number is refused: this Hugs is
// older than the contract of the showcase. The package schema/ holds only this number; the steps run before cue vet.

import { CONTRACT } from '../record-core/contract.mjs';

export { CONTRACT };

// UPGRADES[n](document, definition) reads a document of contract n as one of contract n + 1; definition names what the
// document is (#Showcase, #Lock, #Family, #InstallRecord and the rest). A step that only adds an optional field is
// the identity. A lock holds the hugs.json of its showcases: those are read as #Showcase, each by its own number.
// Contract 1 reads nothing earlier: the data before it is refused by its traces.
export const UPGRADES = Object.freeze({});

// A document as this contract reads it: { document } as it is, { document, warning } read from an earlier number, or
// { refusal }. A document without a number is left to cue vet.
export function admit(document, definition, { current = CONTRACT, upgrades = UPGRADES } = {}) {
  const from = document && typeof document === 'object' && !Array.isArray(document) ? document.schema : undefined;
  if (!Number.isInteger(from) || from === current) return { document };
  if (from > current) return { refusal: `is of contract ${from}, and this Hugs reads contract ${current}: Hugs is older than the contract of the showcase; move the version of Hugs the showcase takes` };
  let read = document;
  for (let step = from; step < current; step += 1) {
    if (typeof upgrades[step] !== 'function') return { refusal: `is of contract ${from}, and this Hugs reads contract ${current} with no way from ${from}: publish it again with an action of contract ${current}` };
    const next = upgrades[step](structuredClone(read), definition);
    if (!next || typeof next !== 'object' || Array.isArray(next)) return { refusal: `is of contract ${from}, and the step of this Hugs from ${step} gives no document: report it to Hugs` };
    read = { ...next, schema: step + 1 };
  }
  return { document: read, warning: `is of contract ${from}, read as contract ${current}: publish it again with an action of contract ${current}` };
}
