import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRecord, createRecord, normalizeType } from '../src/register.mjs';
import { redact, ulid, decodeTime, createUlidFactory, ULID_RE, redactionConfig } from '../src/util.mjs';
import { tax, maker } from './helpers.mjs';

const mk = maker();
const codes = (r) => r.errors.map((e) => e.code);
const base = () => ({ ...mk('Pitfall') });

test('REC-01 a minimal valid pitfall passes', () => {
  const v = validateRecord(base(), { tax });
  assert.deepEqual(v.errors, []);
  assert.ok(v.ok);
});
test('REC-02 unknown top-level fields are rejected, x_ extensions allowed', () => {
  assert.ok(codes(validateRecord({ ...base(), foo: 1 }, { tax })).includes('E_UNKNOWN_FIELD'));
  assert.ok(validateRecord({ ...base(), x_fm: { needsReview: true }, x_other: 1 }, { tax }).ok);
});
test('REC-03 id, time, type and title are checked', () => {
  assert.ok(codes(validateRecord({ ...base(), id: 'nope' }, { tax })).includes('E_ID'));
  assert.ok(codes(validateRecord({ ...base(), t: '2026-12-01T00:00:00Z' }, { tax })).includes('E_TIME'));
  assert.ok(codes(validateRecord({ ...base(), type: 'fm:Nope' }, { tax })).includes('E_TYPE'));
  assert.ok(codes(validateRecord({ ...base(), title: 'a\nb' }, { tax })).includes('E_TITLE'));
  assert.ok(codes(validateRecord({ ...base(), title: 'x'.repeat(201) }, { tax })).includes('E_TITLE'));
});
test('REC-04 type rules: area for pitfalls, severity for incidents, cause when an incident is resolved', () => {
  assert.ok(codes(validateRecord({ ...base(), tags: [] }, { tax })).includes('E_AREA_REQUIRED'));
  const inc = mk('Incident');
  assert.ok(validateRecord(inc, { tax }).ok);
  assert.ok(codes(validateRecord({ ...inc, severity: undefined }, { tax })).includes('E_SEVERITY_REQUIRED'));
  const resolved = { ...inc, status: 'applied', links: [{ rel: 'supersedes', ref: `record:${mk('Pitfall').id}` }] };
  assert.ok(codes(validateRecord(resolved, { tax })).includes('E_CAUSE_REQUIRED'));
  assert.ok(validateRecord({ ...resolved, tags: [...inc.tags, 'fm:cause.env_drift'] }, { tax }).ok);
});
test('REC-05 tags: unknown fm concept rejected, foreign prefix accepted, non-CURIE rejected', () => {
  assert.ok(codes(validateRecord({ ...base(), tags: ['fm:area.build', 'fm:area.nope'] }, { tax })).includes('E_TAG_UNKNOWN'));
  assert.ok(validateRecord({ ...base(), tags: ['fm:area.build', 'gm:parry'] }, { tax }).ok);
  assert.ok(codes(validateRecord({ ...base(), tags: ['fm:area.build', 'Build'] }, { tax })).includes('E_TAGS'));
  assert.ok(codes(validateRecord({ ...base(), tags: ['fm:area.build', 'fm:area.build'] }, { tax })).includes('E_TAGS'));
});
test('REC-06 "superseded" is derived and never written; status must fit the type', () => {
  assert.ok(codes(validateRecord({ ...base(), status: 'superseded' }, { tax })).includes('E_STATUS_DERIVED'));
  const m = mk('Metric', { tags: [], x_fm: { metric: { name: 'k', value: 1 } } });
  assert.ok(validateRecord(m, { tax }).ok);
  assert.ok(codes(validateRecord({ ...m, status: 'proposed' }, { tax })).includes('E_STATUS_TYPE'));
});
test('REC-07 links: supersedes needs record:<ULID>, at most one', () => {
  const id = mk('Pitfall').id;
  assert.ok(codes(validateRecord({ ...base(), links: [{ rel: 'supersedes', ref: 'whatever' }] }, { tax })).includes('E_LINKS'));
  assert.ok(codes(validateRecord({ ...base(), links: [{ rel: 'supersedes', ref: id }, { rel: 'supersedes', ref: `record:${id}` }] }, { tax })).includes('E_SUPERSEDES_MANY'));
  assert.ok(codes(validateRecord({ ...base(), links: [{ rel: 'bogus', ref: 'x' }] }, { tax })).includes('E_LINKS'));
  assert.ok(validateRecord({ ...base(), links: [{ rel: 'relatesTo', ref: `record:${id}` }, { rel: 'evidence', ref: 'https://example.org/x' }] }, { tax }).ok);
});
test('REC-08 a Metric needs x_fm.metric {name,value}', () => {
  assert.ok(codes(validateRecord(mk('Metric', { tags: [], x_fm: { metric: { name: 'k', value: 1 } } }) && { ...mk('Metric', { tags: [], x_fm: { metric: { name: 'k', value: 1 } } }), x_fm: {} }, { tax })).includes('E_METRIC'));
});
test('REC-09 a new chain may only start in an initial status', () => {
  assert.ok(codes(validateRecord({ ...base(), status: 'verified' }, { tax })).includes('E_STATUS_INITIAL'));
  assert.ok(validateRecord({ ...base(), status: 'accepted' }, { tax }).ok);
});
test('REC-10 x_fm cost and key shapes', () => {
  assert.ok(codes(validateRecord({ ...base(), x_fm: { cost: { usd: -1 } } }, { tax })).includes('E_X_FM'));
  assert.ok(codes(validateRecord({ ...base(), x_fm: { key: 'Has Space' } }, { tax })).includes('E_X_FM'));
  assert.ok(validateRecord({ ...base(), x_fm: { key: 'rule.dynamic-import', cost: { usd: 2, minutes_lost: 30 } } }, { tax }).ok);
});
test('REC-11 author and scope shapes; unknown machine is a warning only', () => {
  assert.ok(codes(validateRecord({ ...base(), author: { kind: 'robot', id: 'x' } }, { tax })).includes('E_AUTHOR'));
  assert.ok(codes(validateRecord({ ...base(), scope: { planet: 'x' } }, { tax })).includes('E_SCOPE'));
  const v = validateRecord({ ...base(), scope: { machine: 'ghost' } }, { tax, machineIds: new Set(['game-factory']) });
  assert.ok(v.ok && v.warnings.some((w) => w.code === 'W_MACHINE_UNKNOWN'));
});
test('REC-12 createRecord reports all tag problems and normalizes type names', () => {
  assert.equal(normalizeType('pitfall'), 'fm:Pitfall');
  assert.equal(normalizeType('fm:incident'), 'fm:Incident');
  assert.throws(() => createRecord({ type: 'pitfall', title: 't', tags: ['build', 'zzz'] }, { tax }), (e) => e.code === 'BAD_INPUT' && /unknown tag "zzz"/.test(e.message));
  const { record } = createRecord({ type: 'pitfall', title: 't', tags: ['build', 'cause:env_drift'] }, { tax });
  assert.deepEqual(record.tags, ['fm:area.build', 'fm:cause.env_drift']);
  assert.equal(record.status, 'proposed');
});

test('ULID-01 format, ordering and monotonicity within a millisecond', () => {
  const f = createUlidFactory({ now: () => 1000 });
  const ids = Array.from({ length: 50 }, () => f());
  assert.ok(ids.every((i) => ULID_RE.test(i)));
  assert.deepEqual([...ids].sort(), ids);
  assert.equal(new Set(ids).size, 50);
  assert.equal(decodeTime(ulid(1_700_000_000_000)), 1_700_000_000_000);
});

test('PRV-01 redaction removes home paths, LAN IPs, emails, ssh targets, tokens', () => {
  const src = 'see /ho' + 'me/alice/src/x and /Users/bob/y on 192.168.1.20 or 10.0.0.x, mail a.b@example.com, ssh carol@buildbox-7, token=abcd1234efgh5678, ghp_' + 'a'.repeat(30);
  const r = redact(src);
  assert.ok(!/alice|bob|192\.168|example\.com|carol|abcd1234|ghp_a/.test(r.text), r.text);
  assert.ok(r.text.includes('~/src/x') && r.text.includes('<lan-ip>') && r.text.includes('<email>') && r.text.includes('<secret>'));
  assert.ok(r.count >= 7);
});
test('PRV-02 redaction is idempotent and leaves ordinary text and git@github.com alone', () => {
  const once = redact('clone git@github.com:o/r.git then run `npm test` in ~/src/fun').text;
  assert.equal(once, 'clone git@github.com:o/r.git then run `npm test` in ~/src/fun');
  const a = redact('/ho' + 'me/alice/a 192.168.0.4').text;
  assert.equal(redact(a).text, a);
  assert.equal(redact(a).count, 0);
});
test('PRV-03 validation rejects private material unless redacted', () => {
  const rec = { ...base(), body: 'built in /ho' + 'me/alice/src' };
  assert.ok(codes(validateRecord(rec, { tax })).includes('E_PRIVACY'));
  assert.ok(validateRecord(rec, { tax, privacy: false }).ok);
  assert.throws(() => createRecord({ type: 'pitfall', title: 't', body: rec.body, tags: ['build'] }, { tax }), (e) => /private material/.test(e.message));
  const { record, redacted } = createRecord({ type: 'pitfall', title: 't', body: rec.body, tags: ['build'] }, { tax, redact: true });
  assert.equal(record.body, 'built in ~/src');
  assert.equal(redacted, 1);
});
test('PRV-04 site-specific hosts and paths come from configuration, not code', () => {
  const cfg = redactionConfig({ FOREMAN_REDACT_HOSTS: 'buildbox-7', FOREMAN_REDACT_PATHS: '/scratch/area' });
  const r = redact('ran on buildbox-7 with CARGO_TARGET_DIR=/scratch/area/cargo/x', cfg);
  assert.equal(r.text, 'ran on <build-host> with CARGO_TARGET_DIR=<scratch>/cargo/x');
  assert.equal(redact('ran on buildbox-7').count, 0);
});

test('TAX-01 tag resolution accepts CURIEs, scheme shorthands and unique bare names', () => {
  assert.equal(tax.resolveTag('fm:area.build').tag, 'fm:area.build');
  assert.equal(tax.resolveTag('area:gameplay.defense').tag, 'fm:area.gameplay.defense');
  assert.equal(tax.resolveTag('defense').tag, 'fm:area.gameplay.defense');
  assert.equal(tax.resolveTag('cause.env_drift').tag, 'fm:cause.env_drift');
  assert.equal(tax.resolveTag('tests').tag, 'fm:area.testing');
  assert.ok(tax.resolveTag('nonsense').error);
  assert.equal(tax.resolveTag('gm:parry').tag, 'gm:parry');
});
test('TAX-02 the pack has the required areas, including gameplay with its sub-areas', () => {
  for (const a of ['build', 'assets', 'audio', 'art', 'testing', 'tooling', 'agents', 'cost', 'docs', 'release', 'process', 'gameplay']) assert.ok(tax.has(`fm:area.${a}`), a);
  for (const a of ['combat', 'defense', 'movement', 'stealth', 'interaction', 'balance', 'feel']) assert.ok(tax.has(`fm:area.gameplay.${a}`), a);
  assert.ok(tax.concepts.get('fm:area.gameplay.combat').broader.includes('fm:area.gameplay'));
});
