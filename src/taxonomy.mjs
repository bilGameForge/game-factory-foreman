// Loads the fm vocab pack and resolves/validates tags.
import { readFileSync } from 'node:fs';
import { CURIE_RE } from './util.mjs';

export const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

export function loadPack(file = `${ROOT}/vocab/fm.vocab.json`) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function loadTaxonomy(pack = loadPack()) {
  const prefix = pack.prefix;
  const concepts = new Map(); // curie -> { scheme, def }
  const byLocal = new Map(); // short name -> [curie]
  const schemes = new Map();
  for (const s of pack.schemes || []) {
    const sid = `${prefix}:${s.id}`;
    schemes.set(sid, { id: sid, label: s.label, closed: !!s.closed, concepts: [] });
    for (const c of s.concepts) {
      const curie = `${prefix}:${c.id}`;
      concepts.set(curie, { curie, scheme: sid, label: c.label, broader: c.broader || [], definition: c.definition, aliases: c.aliases || [] });
      schemes.get(sid).concepts.push(curie);
      const name = c.id.slice(c.id.indexOf('.') + 1);
      for (const k of new Set([name, name.split('.').pop(), ...(c.aliases || [])])) {
        if (!byLocal.has(k)) byLocal.set(k, []);
        byLocal.get(k).push(curie);
      }
    }
  }
  const classes = new Set((pack.classes || []).map((c) => `${prefix}:${c.id}`));
  const isAreaTag = (t) => t.startsWith(`${prefix}:area.`);
  const isCauseTag = (t) => t.startsWith(`${prefix}:cause.`);
  const namespaces = new Set([...concepts.keys()].map((c) => c.slice(prefix.length + 1).split('.')[0]));
  /** Expands a user token to a concept CURIE: full CURIE, `area:build`, `area.build`, `cause:env_drift` or a unique bare name. */
  function resolveTag(token) {
    const t = String(token).trim();
    if (!t) return { error: 'empty tag' };
    const short = /^([a-z]+)[:.](.+)$/.exec(t);
    if (short && namespaces.has(short[1]) && concepts.has(`${prefix}:${short[1]}.${short[2]}`)) return { tag: `${prefix}:${short[1]}.${short[2]}` };
    if (CURIE_RE.test(t)) {
      if (t.startsWith(`${prefix}:`) && !concepts.has(t)) return { error: `unknown ${prefix} concept ${t}` };
      return { tag: t };
    }
    const hits = byLocal.get(t) || [];
    if (hits.length === 1) return { tag: hits[0] };
    if (hits.length > 1) return { error: `ambiguous tag "${t}": ${hits.join(', ')}` };
    return { error: `unknown tag "${t}"` };
  }
  return { prefix, pack, concepts, schemes, classes, resolveTag, isAreaTag, isCauseTag, has: (c) => concepts.has(c) };
}
