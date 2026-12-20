import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { sync, check, listSource } from '../scripts/sync-flx.mjs';
import { tmp, join } from './helpers.mjs';

function fakeLines() {
  const d = tmp('lines-');
  mkdirSync(join(d, 'schemas'), { recursive: true }); mkdirSync(join(d, 'vocab')); mkdirSync(join(d, 'src'));
  writeFileSync(join(d, 'schemas', 'flx.record.v1.json'), '{"a":1}\n');
  writeFileSync(join(d, 'schemas', 'notes.txt'), 'ignored');
  writeFileSync(join(d, 'vocab', 'flx.vocab.json'), '{"p":1}\n');
  writeFileSync(join(d, 'vocab', 'fm.vocab.json'), '{"not":"vendored"}\n');
  writeFileSync(join(d, 'src', 'schema.mjs'), 'export {};\n');
  return d;
}

test('SYN-01 sync copies schemas, the core vocab and helpers, and writes a manifest', () => {
  const from = fakeLines(); const vendor = tmp('vendor-');
  assert.deepEqual(listSource(from), ['schemas/flx.record.v1.json', 'vocab/flx.vocab.json', 'src/schema.mjs']);
  const r = sync({ from, vendor });
  assert.equal(r.ok, true); assert.equal(r.copied, 3);
  assert.equal(existsSync(join(vendor, 'vocab', 'fm.vocab.json')), false);
  const mf = JSON.parse(readFileSync(join(vendor, 'MANIFEST.json'), 'utf8'));
  assert.equal(Object.keys(mf.files).length, 3); assert.equal(mf.source, 'game-factory-lines');
});

test('SYN-02 check passes right after sync and names every kind of drift afterwards', () => {
  const from = fakeLines(); const vendor = tmp('vendor-');
  sync({ from, vendor });
  assert.equal(check({ from, vendor }).ok, true); assert.equal(check({ from, vendor }).sourceChecked, true);
  writeFileSync(join(from, 'schemas', 'flx.record.v1.json'), '{"a":2}\n');
  writeFileSync(join(from, 'schemas', 'flx.event.v1.json'), '{}\n');
  writeFileSync(join(vendor, 'src', 'schema.mjs'), '// local edit\n');
  const r = check({ from, vendor });
  assert.equal(r.ok, false); assert.equal(r.exit, 1); assert.equal(r.code, 'DRIFT');
  const kinds = r.problems.map((p) => `${p.kind}:${p.file}`).sort();
  assert.deepEqual(kinds, ['changed-in-source:schemas/flx.record.v1.json', 'modified-local:src/schema.mjs', 'new-in-source:schemas/flx.event.v1.json']);
});

test('SYN-03 a missing source is NOT_FOUND (exit 3) for sync and tolerated by check', () => {
  const vendor = tmp('vendor-');
  const r = sync({ from: join(tmp(), 'nope'), vendor });
  assert.equal(r.ok, false); assert.equal(r.exit, 3);
  const empty = sync({ from: tmp('empty-'), vendor });
  assert.equal(empty.exit, 3);
  const from = fakeLines(); sync({ from, vendor });
  const c = check({ from: join(tmp(), 'gone'), vendor });
  assert.equal(c.ok, true); assert.equal(c.sourceChecked, false);
});

test('SYN-04 never-synced: check is ok unless --strict, which fails with NOT_SYNCED', () => {
  const vendor = tmp('vendor-');
  const lax = check({ from: tmp(), vendor }); assert.equal(lax.ok, true); assert.equal(lax.synced, false);
  const strict = check({ from: tmp(), vendor, strict: true }); assert.equal(strict.ok, false); assert.equal(strict.code, 'NOT_SYNCED');
});
