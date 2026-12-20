import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { buildIndex, deriveRecord, appendRecord, readRecordsDir, resolveId, loadRegister, recordRef } from '../src/register.mjs';
import { tax, maker, entry, tmp, join, T0, H, iso } from './helpers.mjs';

const mk = maker();
const build = (entries, opts = {}) => buildIndex(entries, { tax, ...opts });
const diag = (idx, code) => idx.diagnostics.filter((d) => d.code === code);
const sup = (type, target, over = {}, at) => mk(type, { links: [{ rel: 'supersedes', ref: recordRef(target.id) }], ...over }, at);

test('SUP-01 a chain resolves to its newest record; older ones become superseded', () => {
  const a = mk('Pitfall', {}, T0);
  const b = sup('Pitfall', a, { status: 'accepted' }, T0 + H);
  const c = sup('Pitfall', b, { status: 'in_progress' }, T0 + 2 * H);
  const { index } = build([a, b, c].map((r) => entry(r)));
  assert.deepEqual(index.heads, [c.id]);
  assert.equal(index.records[a.id].effectiveStatus, 'superseded');
  assert.equal(index.records[b.id].supersededBy, c.id);
  assert.equal(index.records[c.id].effectiveStatus, 'in_progress');
  assert.deepEqual(index.chains[a.id], [a.id, b.id, c.id].sort());
  assert.equal(index.counts.chains, 1);
  assert.equal(index.counts.byStatus.in_progress, 1);
});
test('SUP-02 only a head can be superseded', () => {
  const a = mk('Pitfall'); const b = sup('Pitfall', a, {}, T0 + H);
  const built = build([a, b].map((r) => entry(r)));
  assert.throws(() => deriveRecord(built.index, built.byId, a.id, { title: 'x' }, { tax, author: { kind: 'human', id: 'h' } }), (e) => e.code === 'NOT_HEAD' && e.exit === 4);
});
test('SUP-03 a fork resolves last-writer-wins by id and is reported', () => {
  const a = mk('Pitfall', {}, T0);
  const b1 = sup('Pitfall', a, { status: 'accepted' }, T0 + H);
  const b2 = sup('Pitfall', a, { status: 'rejected' }, T0 + 2 * H);
  const { index } = build([a, b1, b2].map((r) => entry(r)));
  assert.deepEqual(index.heads, [b2.id]);
  assert.equal(index.records[b1.id].effectiveStatus, 'superseded');
  assert.equal(index.records[b1.id].supersededBy, b2.id);
  assert.equal(index.forks.length, 1);
  assert.deepEqual(index.forks[0], { target: a.id, winner: b2.id, losers: [b1.id] });
  assert.equal(diag(index, 'FORK').length, 1);
  assert.equal(index.chains[a.id].length, 3);
});
test('SUP-04 a dangling supersedes is reported and the record stays a head', () => {
  const ghost = mk('Pitfall', {}, T0 - H);
  const b = sup('Pitfall', ghost, {}, T0);
  const { index } = build([entry(b)]);
  assert.equal(diag(index, 'DANGLING_SUPERSEDES').length, 1);
  assert.deepEqual(index.heads, [b.id]);
});
test('SUP-05 supersede cycles and self-supersession are broken, not looped', () => {
  const a = mk('Pitfall', {}, T0); const b = sup('Pitfall', a, {}, T0 + H);
  const cyc = { ...a, links: [{ rel: 'supersedes', ref: recordRef(b.id) }] }; // a -> b -> a
  const { index } = build([cyc, b].map((r) => entry(r)));
  assert.equal(diag(index, 'SUPERSEDE_CYCLE').length, 1);
  assert.ok(index.heads.length >= 1);
  const s = { ...mk('Pitfall', {}, T0 + 2 * H) }; s.links = [{ rel: 'supersedes', ref: recordRef(s.id) }];
  assert.equal(diag(build([entry(s)]).index, 'SUPERSEDE_SELF').length, 1);
});
test('SUP-06 superseding across types needs x_fm.change=retype', () => {
  const a = mk('Learning', {}, T0);
  const p = sup('Pitfall', a, {}, T0 + H);
  assert.equal(diag(build([a, p].map((r) => entry(r))).index, 'SUPERSEDE_TYPE_MISMATCH').length, 1);
  const q = sup('Pitfall', a, { x_fm: { change: 'retype' } }, T0 + H);
  assert.equal(diag(build([a, q].map((r) => entry(r))).index, 'SUPERSEDE_TYPE_MISMATCH').length, 0);
});
test('SUP-07 deriveRecord copies the base, records the change, and enforces transitions and authority', () => {
  const a = mk('Improvement', { body: 'orig', tags: ['fm:area.tooling'], scope: { machine: 'game-factory' } }, T0);
  const built = build([entry(a)]);
  const d = deriveRecord(built.index, built.byId, a.id, { status: 'accepted', reason: 'triaged' }, { tax, nowMs: T0 + H, author: { kind: 'human', id: 'h', persona: 'manager' } }).record;
  assert.equal(d.title, a.title); assert.equal(d.body, 'orig'); assert.deepEqual(d.scope, a.scope);
  assert.deepEqual(d.links, [{ rel: 'supersedes', ref: recordRef(a.id) }]);
  assert.equal(d.x_fm.change, 'transition'); assert.deepEqual(d.x_fm.transition, { from: 'proposed', to: 'accepted' }); assert.equal(d.x_fm.reason, 'triaged');
  const rev = deriveRecord(built.index, built.byId, a.id, { body: 'new' }, { tax, nowMs: T0 + H, author: { kind: 'human', id: 'h' } }).record;
  assert.equal(rev.x_fm.change, 'revision'); assert.equal(rev.status, 'proposed');
  assert.throws(() => deriveRecord(built.index, built.byId, a.id, { status: 'verified' }, { tax, author: { kind: 'human', id: 'h' } }), (e) => e.code === 'BAD_TRANSITION');
  assert.throws(() => deriveRecord(built.index, built.byId, a.id, { status: 'accepted' }, { tax, author: { kind: 'agent', id: 'x', persona: 'analyst' } }), (e) => e.code === 'NOT_AUTHORIZED');
});
test('IDX-01 id prefixes resolve when unique; ambiguity and misses are typed errors', () => {
  const mk = maker(); // fresh factory: the shared one is monotonic across tests
  const a = mk('Pitfall', {}, T0); const c = mk('Pitfall', {}, T0 + 1); const b = mk('Pitfall', {}, T0 + H);
  const { index } = build([a, b, c].map((r) => entry(r)));
  assert.equal(resolveId(index, a.id.slice(0, 14)), a.id);
  assert.equal(resolveId(index, `record:${a.id}`.toLowerCase()), a.id);
  assert.throws(() => resolveId(index, a.id.slice(0, 6)), (e) => e.code === 'BAD_INPUT'); // same time prefix: ambiguous
  assert.throws(() => resolveId(index, '7ZZZZZZZZZ'), (e) => e.code === 'NOT_FOUND' && e.exit === 3);
  assert.throws(() => resolveId(index, 'abc'), (e) => e.code === 'BAD_INPUT');
});

test('MW-01 many writers merge into one index; the result does not depend on file or line order', () => {
  const recs = [mk('Pitfall', {}, T0), mk('Learning', {}, T0 + H), mk('Incident', {}, T0 + 2 * H), mk('Improvement', {}, T0 + 3 * H)];
  const e1 = recs.map((r, i) => entry(r, { id: i % 2 ? 'repo-a' : 'central' }, i % 2 ? 'agent-a' : 'agent-b', `${i % 2 ? 'agent-a' : 'agent-b'}.jsonl`, i + 1));
  const e2 = [...e1].reverse();
  const a = build(e1).index; const b = build(e2).index;
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(a.counts.records, 4); assert.equal(a.counts.heads, 4);
  assert.equal(a.asOf, iso(T0 + 3 * H));
});
test('MW-02 the same record in two sources dedupes; the same id with other content is a collision', () => {
  const a = mk('Pitfall', {}, T0);
  const dup = build([entry(a, { id: 's1' }), entry(a, { id: 's2' })]).index;
  assert.equal(dup.counts.records, 1); assert.equal(diag(dup, 'DUPLICATE_ID_SAME').length, 1);
  const col = build([entry(a, { id: 's1' }), entry({ ...a, title: 'different' }, { id: 's2' })]).index;
  assert.equal(diag(col, 'ID_COLLISION').length, 1); assert.equal(col.diagnostics[0].level, 'error');
  assert.equal(col.counts.records, 1);
});
test('MW-03 invalid and unparseable lines are excluded with diagnostics, never fatal', () => {
  const dir = tmp(); const good = mk('Pitfall');
  appendRecord(dir, 'w', good);
  appendFileSync(join(dir, 'w.jsonl'), '{"not":"a record"}\n{"broken":\n');
  const r = readRecordsDir(dir, { id: 'central' });
  assert.equal(r.entries.length, 2); assert.equal(r.diagnostics[0].code, 'TRUNCATED_LINE');
  const { index } = buildIndex(r.entries, { tax, diagnostics: r.diagnostics });
  assert.equal(index.counts.records, 1); assert.equal(index.counts.invalid, 1);
  assert.deepEqual(index.diagnostics.map((d) => d.code).sort(), ['INVALID_RECORD', 'TRUNCATED_LINE']);
});
test('MW-04 duplicate content among heads is grouped (suggestion only, nothing merged)', () => {
  const a = mk('Pitfall', { title: 'Same Trap!' }, T0); const b = mk('Pitfall', { title: 'same trap' }, T0 + H);
  const { index } = build([a, b].map((r) => entry(r)));
  assert.equal(index.duplicates.length, 1); assert.deepEqual(index.duplicates[0].ids, [a.id, b.id]);
  assert.equal(index.counts.heads, 2);
  const p = (id, at) => mk('Learning', { x_fm: { provenance: { key: 'k1' } }, title: `t${at}` }, at);
  assert.equal(build([p(1, T0), p(2, T0 + H)].map((r) => entry(r))).index.duplicates[0].by, 'provenance');
});
test('MW-05 a source repo annotates records that carry no scope.repo', () => {
  const a = mk('Pitfall', {}, T0); const b = mk('Pitfall', { scope: { repo: 'bsommers/other' } }, T0 + H);
  const { index } = build([entry(a, { id: 'g', repo: 'bsommers/pawfall' }), entry(b, { id: 'g', repo: 'bsommers/pawfall' })]);
  assert.equal(index.records[a.id].repo, 'bsommers/pawfall'); assert.equal(index.records[b.id].repo, 'bsommers/other');
});
test('MW-06 appends are single JSON lines, one file per writer, writer names validated', () => {
  const dir = tmp();
  for (let i = 0; i < 100; i++) appendRecord(dir, i % 2 ? 'w-a' : 'w-b', mk('Learning', { body: 'x'.repeat(i * 50) }, T0 + i));
  for (const w of ['w-a', 'w-b']) { const lines = readFileSync(join(dir, `${w}.jsonl`), 'utf8').trimEnd().split('\n'); assert.equal(lines.length, 50); lines.forEach((l) => JSON.parse(l)); }
  assert.throws(() => appendRecord(dir, '../evil', mk('Learning')), (e) => e.code === 'BAD_INPUT');
  assert.throws(() => appendRecord(dir, 'Upper', mk('Learning')), (e) => e.code === 'BAD_INPUT');
});
test('MW-07 loadRegister reads central records plus configured and ad-hoc sources', () => {
  const reg = tmp(); const other = tmp();
  appendRecord(join(reg, 'records'), 'central-w', mk('Pitfall', {}, T0));
  appendRecord(other, 'game-w', mk('Learning', {}, T0 + H));
  writeFileSync(join(reg, 'sources.json'), JSON.stringify({ sources: [{ id: 'game', path: '../' + other.split('/').pop(), repo: 'bsommers/pawfall' }] }));
  const r = loadRegister({ registerDir: reg, extra: [`adhoc=${other}`] }, { tax });
  assert.equal(r.index.counts.records, 2);
  assert.deepEqual(r.index.sources.map((s) => s.id), ['central', 'game', 'adhoc']);
});
