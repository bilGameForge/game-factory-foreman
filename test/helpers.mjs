import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadTaxonomy } from '../src/taxonomy.mjs';
import { createRecord, appendRecord } from '../src/register.mjs';
import { createUlidFactory } from '../src/util.mjs';
import { run } from '../src/cli.mjs';

export const tax = loadTaxonomy();
export const tmp = (p = 'foreman-') => mkdtempSync(join(tmpdir(), p));
export const T0 = Date.UTC(2026, 11, 1, 12, 0, 0);
export const iso = (ms) => new Date(ms).toISOString();
export const H = 3600e3;

/** Deterministic record builder. `at` = ms since epoch; ids are monotonic per factory. */
export function maker() {
  const ulid = createUlidFactory({ now: () => 0, random: (n) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + 3) % 256) });
  return (type, over = {}, at = T0) => {
    const { tags = ['fm:area.build'], ...rest } = over;
    const input = { type, title: `${type} at ${at}`, body: 'b', tags, author: { kind: 'agent', id: 'tester', persona: 'foreman' }, ...rest };
    if (!input.id) input.id = ulid(at);
    if (!input.t) input.t = iso(at);
    if (type === 'Incident' && input.severity === undefined) input.severity = 'medium';
    return createRecord(input, { tax }).record;
  };
}
export const entry = (rec, source = { id: 'central' }, writer = 'w', file = 'w.jsonl', line = 1) => ({ rec, writer, file, line, source });

export function cli(args, env = {}) {
  let out = ''; let err = '';
  const code = run(args, { env: { ...env }, out: (s) => { out += s; }, err: (s) => { err += s; } });
  let json = null;
  if (args.includes('--json') && out.trim().startsWith('{')) json = JSON.parse(out);
  return { code, out, err, json };
}
export function writeJsonl(file, recs) { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, recs.map((r) => JSON.stringify(r)).join('\n') + '\n'); }
export { appendRecord, existsSync, readFileSync, writeFileSync, mkdirSync, join };
