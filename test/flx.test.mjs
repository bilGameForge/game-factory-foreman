// Conformance against game-factory-lines (the owner of the flx/1 schemas). Skipped when the sibling repo is absent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { maker, T0, H } from './helpers.mjs';
import { recordRef } from '../src/register.mjs';
import { TYPES } from '../src/lifecycle.mjs';
import { ingestLearnings } from '../src/ingest/learnings.mjs';
import { tax } from './helpers.mjs';

const LINES = fileURLToPath(new URL('../../game-factory-lines/', import.meta.url));
const have = existsSync(join(LINES, 'src', 'schema.mjs')) && existsSync(join(LINES, 'schemas', 'flx.record.v1.json')) && existsSync(join(LINES, 'src', 'vocab.mjs'));
const skip = have ? false : 'game-factory-lines not found next to this repo';
const lines = async () => ({ schema: await import(pathToFileURL(join(LINES, 'src', 'schema.mjs'))), vocab: await import(pathToFileURL(join(LINES, 'src', 'vocab.mjs'))) });

test('FLX-01 every record type the foreman writes validates against flx.record.v1', { skip }, async () => {
  const { schema } = await lines();
  const rs = schema.loadSchemas()['flx.record'];
  const mk = maker();
  const base = [];
  for (const type of TYPES) {
    const over = type === 'fm:Metric' ? { x_fm: { metric: { name: 'k', value: 1 } } } : type === 'fm:Incident' ? { severity: 'high', links: [], evidence: ['file:docs/x.md'] } : {};
    base.push(mk(type.slice(3), { scope: { repo: 'bsommers/game-factory', machine: 'game-factory' }, factory: 'catxzzon', ...over }, T0 + base.length * H));
  }
  const chained = mk('Pitfall', { status: 'accepted', links: [{ rel: 'supersedes', ref: recordRef(base[1].id) }, { rel: 'evidence', ref: 'url:https://example.org/x' }] }, T0 + 20 * H);
  for (const r of [...base, chained]) {
    const problems = schema.validateSchema(rs, r);
    assert.deepEqual(problems, [], `${r.type}: ${JSON.stringify(problems)}`);
  }
});

test('FLX-02 ingested records from the learnings parser validate against flx.record.v1', { skip }, async () => {
  const { schema } = await lines();
  const rs = schema.loadSchemas()['flx.record'];
  const md = '# T\n\n## 1. Bundles drop dynamic imports\n- **What happened:** booted with missing modules.\n- **Fix:** smoke the artifact.\n\n## Practice\n- Cap concurrent agents at four because finished modules peak there.\n';
  const r = ingestLearnings([{ path: 'docs/LEARNINGS-CATXZZON.md', text: md }], { tax, now: T0, repo: 'bsommers/game-factory' });
  assert.ok(r.records.length >= 2);
  for (const rec of r.records) assert.deepEqual(schema.validateSchema(rs, rec), [], rec.title);
});

test('FLX-03 the foreman fm pack and the lines core and gm packs build one registry without errors', { skip }, async () => {
  const { vocab } = await lines();
  const packs = vocab.loadBundledPacks().filter((p) => p.prefix !== 'fm');
  packs.push(JSON.parse(readFileSync(new URL('../vocab/fm.vocab.json', import.meta.url), 'utf8')));
  const reg = vocab.buildRegistry(packs);
  const errors = reg.issues.filter((i) => i.severity === 'error');
  assert.deepEqual(errors, [], JSON.stringify(errors.slice(0, 3)));
});

test('FLX-04 record tags that use the gm pack resolve in the lines registry when it ships one', { skip }, async () => {
  const { vocab } = await lines();
  const packs = vocab.loadBundledPacks();
  const gm = packs.find((p) => p.prefix === 'gm');
  if (!gm) return;
  const reg = vocab.buildRegistry(packs);
  assert.ok([...(reg.terms?.keys?.() ?? [])].some((k) => k.startsWith('gm:')), 'gm terms present');
});
