import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseMarkdown, extractEntries, classify, ingestLearnings, selectEntries, slug } from '../src/ingest/learnings.mjs';
import { validateRecord } from '../src/register.mjs';
import { tax } from './helpers.mjs';

const ingest = (text, opts = {}, path = 'docs/LEARNINGS.md') => ingestLearnings([{ path, text }], { tax, now: Date.UTC(2026, 11, 1), ...opts });
const entries = (text) => extractEntries(parseMarkdown(text));

test('ING-01 a heading with What happened / Why / Fix bullets is one pitfall entry', () => {
  const md = '# T\n\n## 1. Dynamic import is invisible to the bundler\n- **What happened:** the bundle booted with missing modules.\n- **Why:** import(variable) cannot be followed.\n- **Fix / rule:** smoke the shipped artifact.\n';
  const r = ingest(md);
  assert.equal(r.records.length, 1);
  const x = r.records[0];
  assert.equal(x.type, 'fm:Pitfall'); assert.equal(x.title, 'Dynamic import is invisible to the bundler');
  assert.match(x.body, /\*\*What happened:\*\*[\s\S]*\*\*Why:\*\*[\s\S]*\*\*Fix \/ rule:\*\*/);
  assert.equal(x.x_fm.provenance.form, 'A'); assert.equal(x.x_fm.provenance.heading, 'Dynamic import is invisible to the bundler');
});
test('ING-02 bullet entries take the bold lead as title, else the first sentence', () => {
  const e = entries('# T\n## S\n- **Cap at 4 concurrent agents.** Finished modules per window is the metric.\n- Plain bullet without a lead. It continues here with more words to pass the length gate.\n');
  assert.equal(e[0].titleText, 'Cap at 4 concurrent agents');
  assert.equal(e[1].titleText, 'Plain bullet without a lead');
});
test('ING-03 CRLF, BOM, HTML comments, setext headings and fenced code are handled', () => {
  const md = '\uFEFFTitle\r\n=====\r\n\r\nSection\r\n-------\r\n- Real bullet that is long enough to count as an entry.\r\n<!-- ## Hidden\r\n- hidden bullet that must not appear anywhere at all -->\r\n```\r\n## Not a heading\r\n- not a bullet inside code either way\r\n```\r\n- Second bullet that is also long enough to be an entry.\r\n';
  const p = parseMarkdown(md);
  assert.equal(p.title, 'Title');
  const e = extractEntries(p);
  assert.deepEqual(e.map((x) => x.path.join('>')), ['Section', 'Section']);
  assert.ok(!e.some((x) => /hidden/i.test(x.raw))); // comment content is dropped
  assert.ok(/## Not a heading/.test(e[0].raw)); // fenced text stays inside the bullet, never becomes a heading or bullet
});
test('ING-04 nested bullets, indented and lazy continuations stay in the parent entry', () => {
  const e = entries('# T\n## S\n- **Parent lead here:** first line\n  continued line\nlazy continuation\n  - nested child bullet text\n- Next entry which is long enough to be accepted.\n');
  assert.equal(e.length, 2);
  assert.match(e[0].body, /continued line\nlazy continuation\n- nested child/);
});
test('ING-05 skip-list headings, tiny bullets and URL-only bullets produce nothing', () => {
  const e = entries('# T\n## See also\n- `docs/LEARNINGS-PAWFALL.md` (web) and more words here to be long\n## Real\n- ok\n- https://example.org/some/long/url/that/is/the/only/content\n- A genuine learning with enough words to count here.\n');
  assert.deepEqual(e.map((x) => x.titleText), ['A genuine learning with enough words to count here']);
});
test('ING-06 H3 builds a heading path; duplicate headings get distinct anchors', () => {
  const e = entries('# T\n## Second harvest\n### Responsive\n- First entry that is long enough to be kept as entry.\n## Dup\n- Entry one in the first dup section, long enough.\n## Dup\n- Entry two in the second dup section, long enough.\n');
  assert.deepEqual(e[0].path, ['Second harvest', 'Responsive']);
  assert.notEqual(e[1].section, e[2].section);
  assert.equal(slug('Bevy 0.20 API (older docs)'), 'bevy-0-20-api-older-docs');
});
test('ING-07 bullets directly under the H1 are kept (no H2 needed)', () => {
  const e = entries('# Learnings from X\n\nintro paragraph\n\n- A stud brick is not a voxel. Routing a pitch drops the footprint.\n');
  assert.equal(e.length, 1); assert.deepEqual(e[0].path, ['Learnings from X']);
});
test('ING-08 classification: failure language becomes a pitfall, practice language a learning', () => {
  const p = entries('# T\n## S\n- **Probing a binary opened a real window.** It crashed the desktop; never run unknown GUI binaries outside xvfb.\n');
  const l = entries('# T\n## What worked\n- **Contract first beats good intentions.** One architecture doc let eleven agents build in parallel.\n');
  assert.equal(classify(p[0]).type, 'fm:Pitfall'); assert.equal(classify(l[0]).type, 'fm:Learning');
});
test('ING-09 tags: area and stack from keywords, process as the fallback', () => {
  const r = ingest('# T\n## S\n- **Godot imports WAV as QOA.** Compute loop ends from the stream length for the audio loop.\n- **Prefer short meetings.** Keep them under ten minutes every day for everyone.\n');
  assert.ok(r.records[0].tags.includes('fm:area.audio') && r.records[0].tags.includes('fm:stack.godot'));
  assert.deepEqual(r.records[1].tags.filter((t) => t.startsWith('fm:area.')), ['fm:area.process']);
});
test('ING-10 private material is redacted and counted', () => {
  const r = ingest('# T\n## S\n- **LAN demo.** Run TRACKER_HOST=192.168.1.20 node /ho' + 'me/alice/src/x/server.mjs for the demo.\n');
  assert.ok(!/alice|192\.168/.test(JSON.stringify(r.records)));
  assert.ok(r.stats.redactions >= 2);
  assert.ok(validateRecord(r.records[0], { tax }).ok);
});
test('ING-11 provenance, proposed status and idempotency by key', () => {
  const md = '# T\n## S\n- **One lead.** A pitfall that failed in a very visible way for everyone.\n';
  const a = ingest(md);
  const x = a.records[0];
  assert.equal(x.status, 'proposed'); assert.equal(x.x_fm.needsReview, true);
  assert.equal(x.author.id, 'foreman-ingest'); assert.equal(x.author.persona, 'analyst');
  assert.match(x.x_fm.provenance.key, /^[0-9a-f]{16}$/); assert.match(x.x_fm.provenance.sha256, /^[0-9a-f]{64}$/);
  const b = ingest(md, { existingKeys: new Set([x.x_fm.provenance.key]) });
  assert.equal(b.records.length, 0); assert.equal(b.skipped[0].reason, 'already-ingested');
  assert.equal(ingest(md).records[0].x_fm.provenance.key, x.x_fm.provenance.key); // stable across runs
});
test('ING-12 per-file cap samples every section round-robin; limit caps the run', () => {
  const md = '# T\n' + ['A', 'B', 'C'].map((s) => `## ${s}\n` + [1, 2, 3, 4].map((i) => `- **${s} item ${i} lead text.** Body text for item ${i} long enough to be worth keeping.`).join('\n')).join('\n');
  const r = ingest(md, { perFile: 3 });
  assert.deepEqual(r.records.map((x) => x.x_fm.provenance.heading), ['A', 'B', 'C']);
  assert.equal(ingest(md, { limit: 5 }).records.length, 5);
  assert.equal(selectEntries(entries(md), 0).length, 12);
});
test('ING-13 edge files: empty, no entries, unclosed fence, huge bullet', () => {
  assert.equal(ingest('   \n').warnings[0].code, 'INGEST_EMPTY');
  assert.equal(ingest('# Only a title\n\nJust prose.\n').warnings[0].code, 'NO_ENTRIES');
  assert.ok(ingest('# T\n## S\n- A bullet long enough to be an entry here.\n```\ncode never closed\n').warnings.some((w) => w.code === 'UNCLOSED_FENCE'));
  const big = ingest(`# T\n## S\n- **Huge one.** ${'word '.repeat(2000)}\n`);
  assert.ok(big.records[0].body.length < 4100); assert.ok(big.warnings.some((w) => w.code === 'ENTRY_TRUNCATED'));
});
test('ING-14 factory comes from LEARNINGS-<GAME>.md, evidence links the source, scope names the repo', () => {
  const r = ingest('# T\n## Sec\n- **Some lead text here.** A learning that is long enough to be accepted by the parser.\n', { repo: 'bsommers/game-factory', root: 'docs' }, 'docs/LEARNINGS-SUPER-MAMSCLUB-FIGHTER.md');
  const x = r.records[0];
  assert.equal(x.factory, 'super-mamsclub-fighter');
  assert.deepEqual(x.scope, { repo: 'bsommers/game-factory', machine: 'game-factory' });
  assert.equal(x.evidence[0], 'https://github.com/bsommers/game-factory/blob/main/LEARNINGS-SUPER-MAMSCLUB-FIGHTER.md#sec');
  assert.equal(ingest('# T\n## S\n- **Lead text here ok.** Long enough body for acceptance in this test.\n').records[0].factory, undefined);
});
test('ING-15 numbered lists, plus bullets and H4 sub-headings are tolerated', () => {
  const e = entries('# T\n## S\n1. First numbered item that is long enough to keep.\n+ Plus bullet that is also long enough to keep.\n#### Sub heading\n- Under the sub heading, a long enough bullet to keep.\n');
  assert.equal(e.length, 3);
});
test('ING-16 every record produced from the real LEARNINGS corpus validates (skipped when the factory is absent)', (t) => {
  const dir = new URL('../../game-factory/docs/', import.meta.url).pathname;
  if (!existsSync(`${dir}LEARNINGS.md`)) return t.skip('game-factory not checked out next to this repo');
  const files = ['LEARNINGS.md', 'LEARNINGS-PAWFALL.md', 'LEARNINGS-CHEESEMAGEDDON.md'].map((f) => ({ path: dir + f, text: readFileSync(dir + f, 'utf8') }));
  const r = ingestLearnings(files, { tax, now: Date.UTC(2026, 11, 1), repo: 'bsommers/game-factory' });
  assert.ok(r.records.length > 30);
  for (const x of r.records) assert.deepEqual(validateRecord(x, { tax }).errors, [], x.title);
});
