import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPersonas, loadMachines } from '../src/catalog.mjs';
import { AUTHORITY, PERSONAS } from '../src/lifecycle.mjs';
import { targets } from '../scripts/render-docs.mjs';
import { redact } from '../src/util.mjs';
import { ROOT } from '../src/taxonomy.mjs';

test('CAT-01 personas and machinery validate against their schemas with no problems', () => {
  assert.deepEqual(loadPersonas().problems, []);
  assert.deepEqual(loadMachines().problems, []);
});

test('CAT-02 there is one persona per role and its authority matches lifecycle AUTHORITY', () => {
  const { items } = loadPersonas();
  assert.deepEqual(items.map((p) => p.id).sort(), [...PERSONAS].sort());
  for (const p of items) assert.deepEqual([...p.authority.transitions].sort(), [...(AUTHORITY[p.id] || [])].sort(), p.id);
});

test('CAT-03 the designer owns the flx.game model and the analyst reports mechanic coverage', () => {
  const { items } = loadPersonas();
  const d = JSON.stringify(items.find((p) => p.id === 'designer'));
  assert.match(d, /\.flx\/game\.json/); assert.match(d, /Defense counter/);
  assert.match(JSON.stringify(items.find((p) => p.id === 'analyst')), /coverage/i);
});

test('CAT-04 the machinery graph is closed, has unique ids and public repo URLs only', () => {
  const { items } = loadMachines();
  const ids = items.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const m of items) { for (const d of m.dependsOn || []) assert.ok(ids.includes(d), `${m.id} -> ${d}`); assert.match(m.repo.url, /^https:\/\/github\.com\/(?:bsommers|bilGameForge)\/[A-Za-z0-9._-]+$/, m.id); }
  for (const must of ['game-factory', 'game-factory-lines', 'game-factory-foreman', 'game-factory-gateway', 'plane-sync']) assert.ok(ids.includes(must), must);
});

test('CAT-05 no catalog file carries private paths, hosts or secrets', () => {
  for (const m of [...loadPersonas().items, ...loadMachines().items]) assert.equal(redact(JSON.stringify(m)).count, 0, m.id);
});

test('CAT-06 generated persona pages and the machinery README are fresh', () => {
  for (const [file, text] of targets()) assert.equal(readFileSync(file, 'utf8'), text, file);
});

test('CAT-07 every persona states its archetype, the vocabulary agrees, and only maker is held by no persona', () => {
  const vocab = JSON.parse(readFileSync(join(ROOT, 'vocab/fm.vocab.json'), 'utf8'));
  const scheme = (id) => vocab.schemes.find((s) => s.id === id).concepts;
  const broader = Object.fromEntries(scheme('Persona').map((c) => [c.id.replace('persona.', ''), c.broader]));
  const held = new Set();
  for (const p of loadPersonas().items) {
    assert.deepEqual(broader[p.id], [`fm:archetype.${p.archetype}`], p.id);
    held.add(`archetype.${p.archetype}`);
  }
  assert.deepEqual(scheme('Archetype').map((c) => c.id).filter((id) => !held.has(id)), ['archetype.maker']);
});
