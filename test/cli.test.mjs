import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cli, tmp, join, mkdirSync } from './helpers.mjs';

const NOW = '2026-12-01T12:00:00.000Z';
const base = (reg) => ['--register', reg, '--now', NOW, '--json'];
const rec = (reg, extra = []) => cli(['record', 'pitfall', '--title', 'Bundler misses dynamic import', '--body', 'It booted with missing modules.', '--tags', 'area:build,cause:tooling_defect', '--author', 'agent:t1:foreman', ...extra, ...base(reg)]);
const envelope = (j) => Object.keys(j).sort().join(',') === 'data,error,next,ok';

test('CLI-01 record returns the envelope, writes one JSONL line to the writer file', () => {
  const reg = tmp();
  const r = rec(reg);
  assert.equal(r.code, 0); assert.ok(envelope(r.json)); assert.equal(r.json.ok, true); assert.equal(r.json.error, null);
  assert.equal(r.json.data.record.type, 'fm:Pitfall'); assert.equal(r.json.data.record.status, 'proposed');
  assert.deepEqual(r.json.data.record.tags, ['fm:area.build', 'fm:cause.tooling_defect']);
  const files = readdirSync(join(reg, 'records'));
  assert.deepEqual(files, ['t1-foreman.jsonl']);
  assert.equal(readFileSync(join(reg, 'records', files[0]), 'utf8').trim().split('\n').length, 1);
  assert.ok(r.json.next.some((n) => n.startsWith('foreman show')));
});

test('CLI-02 bad input exits 2 with a coded error and writes nothing', () => {
  const reg = tmp();
  for (const args of [['record', 'pitfall', ...base(reg)], ['record', 'nonsense', '--title', 'x', ...base(reg)], ['record', 'pitfall', '--title', 'x', '--severity', 'huge', ...base(reg)], ['bogus', ...base(reg)], ['list', '--nope', '1', ...base(reg)], ['record', 'pitfall', '--title', 'x', '--tags', 'cause:env_drift', ...base(reg)]]) {
    const r = cli(args);
    assert.equal(r.code, 2, args.join(' ')); assert.equal(r.json.ok, false); assert.equal(r.json.data, null); assert.ok(r.json.error.code); assert.ok(envelope(r.json));
  }
  assert.equal(existsSync(join(reg, 'records')), false);
});

test('CLI-03 show and transition: not found is 3, a stale or illegal move is 2/4, a good move is 0', () => {
  const reg = tmp();
  const id = rec(reg).json.data.record.id;
  assert.equal(cli(['show', 'ZZZZZZZZZZ', ...base(reg)]).code, 3);
  assert.equal(cli(['transition', id, 'verified', '--author', 'human:me', ...base(reg)]).code, 4); // proposed -> verified: state conflict
  const ok1 = cli(['transition', id, 'accepted', '--author', 'human:me', ...base(reg)]);
  assert.equal(ok1.code, 0); assert.equal(ok1.json.data.supersedes, id);
  const stale = cli(['transition', id, 'rejected', '--author', 'human:me', ...base(reg)]);
  assert.equal(stale.code, 4); assert.equal(stale.json.error.code, 'NOT_HEAD');
  const shown = cli(['show', id.slice(0, 12), ...base(reg)]);
  assert.equal(shown.code, 0); assert.equal(shown.json.data.head, false); assert.equal(shown.json.data.chain.length, 2);
});

test('CLI-04 persona authority is enforced on transitions', () => {
  const reg = tmp();
  const id = rec(reg).json.data.record.id;
  const r = cli(['transition', id, 'accepted', '--author', 'agent:x:analyst', ...base(reg)]);
  assert.equal(r.code, 4); assert.equal(r.json.error.code, 'NOT_AUTHORIZED');
  assert.equal(cli(['transition', id, 'accepted', '--author', 'agent:x:manager', ...base(reg)]).code, 0);
});

test('CLI-05 list filters by type, status, tag prefix, factory and since; supersede heads only unless --all', () => {
  const reg = tmp();
  const a = rec(reg).json.data.record.id;
  cli(['record', 'learning', '--title', 'Cap concurrent agents', '--tags', 'area:process', '--factory', 'catxzzon', '--author', 'human:me', ...base(reg)]);
  cli(['transition', a, 'accepted', '--author', 'human:me', ...base(reg)]);
  const all = cli(['list', ...base(reg)]); assert.equal(all.json.data.total, 2);
  assert.equal(cli(['list', '--all', ...base(reg)]).json.data.total, 3);
  assert.equal(cli(['list', '--type', 'learning', ...base(reg)]).json.data.total, 1);
  assert.equal(cli(['list', '--status', 'accepted', ...base(reg)]).json.data.total, 1);
  assert.equal(cli(['list', '--tag', 'fm:area.build', ...base(reg)]).json.data.total, 1);
  assert.equal(cli(['list', '--factory', 'catxzzon', ...base(reg)]).json.data.total, 1);
  assert.equal(cli(['list', '--since', '1d', ...base(reg)]).json.data.total, 2);
  assert.equal(cli(['list', '--limit', '1', ...base(reg)]).json.data.records.length, 1);
  assert.equal(cli(['list', '--type', 'bogus', ...base(reg)]).code, 2);
  assert.match(cli(['list', '--register', reg, '--now', NOW]).out, /2\/2 record\(s\)/);
});

test('CLI-06 supersede revises content, needs at least one change, and keeps the chain', () => {
  const reg = tmp();
  const id = rec(reg).json.data.record.id;
  assert.equal(cli(['supersede', id, ...base(reg)]).code, 2);
  const r = cli(['supersede', id, '--body', 'Sharper body.', '--reason', 'clarify', '--author', 'human:me', ...base(reg)]);
  assert.equal(r.code, 0); assert.equal(r.json.data.record.x_fm.change, 'revision'); assert.equal(r.json.data.record.x_fm.reason, 'clarify');
});

test('CLI-07 ingest --dry-run writes nothing; a real run is idempotent; --out writes a file only', () => {
  const reg = tmp(); const src = tmp();
  const md = join(src, 'LEARNINGS-TESTGAME.md');
  writeFileSync(md, '# T\n\n## 1. Bundles drop dynamic imports\n- **What happened:** the shipped bundle booted with missing modules.\n- **Fix:** smoke the artifact.\n\n## Practice\n- Cap concurrent agents at four, because finished modules per window peaks there.\n');
  const dry = cli(['ingest', 'learnings', md, '--dry-run', ...base(reg)]);
  assert.equal(dry.code, 0); assert.equal(dry.json.data.dryRun, true); assert.equal(dry.json.data.records.length, 2); assert.equal(existsSync(join(reg, 'records')), false);
  const first = cli(['ingest', 'learnings', md, ...base(reg)]);
  assert.equal(first.json.data.stats.records, 2); assert.equal(readdirSync(join(reg, 'records')).includes('ingest.jsonl'), true);
  const second = cli(['ingest', 'learnings', md, ...base(reg)]);
  assert.equal(second.json.data.stats.records, 0);
  assert.equal(readFileSync(join(reg, 'records', 'ingest.jsonl'), 'utf8').trim().split('\n').length, 2);
  const out = join(src, 'o', 'x.jsonl');
  const viaOut = cli(['ingest', 'learnings', md, '--out', out, ...base(tmp())]);
  assert.equal(viaOut.json.data.wrote, out); assert.equal(readFileSync(out, 'utf8').trim().split('\n').length, 2);
  assert.equal(cli(['ingest', 'learnings', join(src, 'nope.md'), ...base(reg)]).code, 3);
  assert.equal(cli(['ingest', 'nonsense', md, ...base(reg)]).code, 2);
});

test('CLI-08 index writes a deterministic index.json and counts records', () => {
  const reg = tmp();
  rec(reg); cli(['record', 'incident', '--title', 'Build host out of disk', '--severity', 'high', '--tags', 'area:build', '--author', 'agent:i:inspector', ...base(reg)]);
  const r = cli(['index', ...base(reg)]);
  assert.equal(r.code, 0); assert.equal(r.json.data.counts.records, 2); assert.equal(r.json.data.errors, 0);
  const a = readFileSync(join(reg, 'index.json'), 'utf8');
  cli(['index', ...base(reg)]);
  assert.equal(readFileSync(join(reg, 'index.json'), 'utf8'), a);
});

test('CLI-09 report renders markdown by default, JSON on request, and writes --out', () => {
  const reg = tmp();
  rec(reg);
  const md = cli(['report', '--since', '7d', '--register', reg, '--now', NOW]);
  assert.equal(md.code, 0); assert.match(md.out, /^# Foreman digest: 2026-11-24 to 2026-12-01/);
  const js = cli(['report', '--since', '7d', '--format', 'json', '--register', reg, '--now', NOW]);
  assert.equal(JSON.parse(js.out).kind, 'fm.report');
  const env = cli(['report', '--since', '7d', ...base(reg)]);
  assert.equal(env.json.data.report.kpis.length, 8); assert.equal(typeof env.json.data.markdown, 'string');
  const out = join(tmp(), 'r', 'digest.md');
  cli(['report', '--out', out, '--register', reg, '--now', NOW]);
  assert.ok(readFileSync(out, 'utf8').startsWith('# Foreman digest'));
  assert.equal(cli(['report', '--format', 'html', ...base(reg)]).code, 2);
});

test('CLI-10 validate: a clean file is 0, an invalid line is 1 with problems listed', () => {
  const reg = tmp();
  rec(reg);
  const file = join(reg, 'records', 't1-foreman.jsonl');
  assert.equal(cli(['validate', file, ...base(reg)]).code, 0);
  const bad = join(reg, 'bad.jsonl');
  writeFileSync(bad, readFileSync(file, 'utf8') + '{"flx":1,"kind":"flx.record"}\nnot json\n');
  const r = cli(['validate', bad, ...base(reg)]);
  assert.equal(r.code, 1); assert.equal(r.json.error.code, 'VALIDATION_FAILED'); assert.equal(r.json.error.details.problems.length, 2);
  assert.equal(cli(['validate', join(reg, 'missing.jsonl'), ...base(reg)]).code, 3);
});

test('CLI-11 machinery and personas list, show, and report NOT_FOUND', () => {
  const m = cli(['machinery', '--json']); assert.equal(m.code, 0); assert.ok(m.json.data.count >= 20); assert.deepEqual(m.json.data.problems, []);
  assert.equal(cli(['machinery', 'game-factory', '--json']).json.data.machine.id, 'game-factory');
  assert.equal(cli(['machinery', 'nope', '--json']).code, 3);
  assert.equal(cli(['machinery', '--check', '--json']).code, 0);
  const p = cli(['personas', '--json']); assert.equal(p.json.data.count, 6);
  assert.equal(cli(['personas', 'designer', '--json']).json.data.persona.id, 'designer');
  assert.equal(cli(['personas', 'ghost', '--json']).code, 3);
  assert.match(cli(['personas']).out, /foreman/);
});

test('CLI-12 help and the no-argument form print usage and exit 0; secrets are redacted with --redact', () => {
  assert.equal(cli(['help']).code, 0); assert.match(cli([]).out, /exit codes: 0 ok/);
  const reg = tmp();
  const r = cli(['record', 'learning', '--title', 'Key leak', '--body', 'token ghp_' + 'a'.repeat(36) + ' in /ho' + 'me/someone/x', '--tags', 'area:security', '--redact', '--author', 'human:me', ...base(reg)]);
  assert.equal(r.code, 0); assert.ok(r.json.data.redacted >= 2); assert.ok(!r.json.data.record.body.includes('ghp_'));
  const refused = cli(['record', 'learning', '--title', 'Key leak', '--body', 'token ghp_' + 'a'.repeat(36), '--tags', 'area:security', '--author', 'human:me', ...base(reg)]);
  assert.equal(refused.code, 2); assert.equal(refused.json.error.details.errors[0].code, 'E_PRIVACY');
});

test('CLI-13 bin/foreman is executable and honours exit codes through a real process', () => {
  const bin = fileURLToPath(new URL('../bin/foreman', import.meta.url));
  const reg = tmp();
  const ok = spawnSync(process.execPath, [bin, 'list', '--register', reg, '--json'], { encoding: 'utf8' });
  assert.equal(ok.status, 0); assert.equal(JSON.parse(ok.stdout).data.total, 0);
  const nf = spawnSync(process.execPath, [bin, 'show', 'ABCDEFGHJK', '--register', reg, '--json'], { encoding: 'utf8' });
  assert.equal(nf.status, 3); assert.equal(JSON.parse(nf.stdout).error.code, 'NOT_FOUND');
  const bad = spawnSync(process.execPath, [bin, 'nonsense'], { encoding: 'utf8' });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /BAD_INPUT/);
});
