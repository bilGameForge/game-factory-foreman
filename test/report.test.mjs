import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, recordRef } from '../src/register.mjs';
import { computeReport, renderDigest, recurrenceKey, chainViews } from '../src/report.mjs';
import { tax, maker, entry, T0, H, iso } from './helpers.mjs';

const D = 24 * H;
const NOW = T0 + 10 * D;
const kpi = (r, id) => r.kpis.find((k) => k.id === id);

/** Builds a register from a callback and returns the report for a window. */
function scenario(fn, opts = {}) {
  const mk = maker();
  const sup = (type, target, over = {}, at) => mk(type, { links: [{ rel: 'supersedes', ref: recordRef(target.id) }], ...over }, at);
  const recs = fn({ mk, sup });
  const { index, byId } = buildIndex(recs.map((r) => entry(r)), { tax });
  const rep = computeReport(index, byId, { now: new Date(NOW), since: new Date(T0 - D).toISOString(), until: new Date(NOW).toISOString(), ...opts });
  return { index, byId, rep };
}

test('RPT-01 time to fix and MTTR use the first applied time of each chain', () => {
  const { rep } = scenario(({ mk, sup }) => {
    const i = mk('Incident', { severity: 'high', tags: ['fm:area.build'] }, T0);
    const i2 = sup('Incident', i, { status: 'applied', severity: 'high', tags: ['fm:area.build', 'fm:cause.env_drift'] }, T0 + 4 * H);
    const p = mk('Pitfall', {}, T0 + H);
    const p2 = sup('Pitfall', p, { status: 'accepted' }, T0 + 2 * H);
    const p3 = sup('Pitfall', p2, { status: 'applied' }, T0 + 7 * H);
    return [i, i2, p, p2, p3];
  });
  assert.equal(kpi(rep, 'K2').value, 4); assert.equal(kpi(rep, 'K2').n, 1);
  assert.equal(rep.timeToFix.n, 2); assert.equal(rep.timeToFix.medianHours, 5); // 4h and 6h
  assert.equal(kpi(rep, 'K3').value, 5);
});

test('RPT-02 improvement adoption counts accepted chains that reached applied or verified', () => {
  const { rep } = scenario(({ mk, sup }) => {
    const out = [];
    const a = mk('Improvement', {}, T0); const a2 = sup('Improvement', a, { status: 'accepted' }, T0 + H); const a3 = sup('Improvement', a2, { status: 'applied' }, T0 + 3 * H); const a4 = sup('Improvement', a3, { status: 'verified' }, T0 + 4 * H);
    const b = mk('Improvement', {}, T0 + 5 * H); const b2 = sup('Improvement', b, { status: 'accepted' }, T0 + 6 * H);
    const c = mk('Improvement', {}, T0 + 7 * H); // never accepted: not in the cohort
    out.push(a, a2, a3, a4, b, b2, c);
    return out;
  });
  assert.equal(rep.improvements.accepted, 2); assert.equal(rep.improvements.applied, 1); assert.equal(rep.improvements.verified, 1);
  assert.equal(rep.improvements.adoptionRate, 50); assert.equal(rep.improvements.verifiedRate, 100);
  assert.equal(rep.improvements.medianLatencyHours, 2);
  assert.equal(kpi(rep, 'K5').value, 50);
});

test('RPT-03 recurrence groups pitfalls by cause|where|area and counts regressions after a verified fix', () => {
  const tags = ['fm:area.build', 'fm:cause.env_drift']; const scope = { machine: 'game-factory' };
  const { rep } = scenario(({ mk, sup }) => {
    const a = mk('Pitfall', { tags, scope }, T0);
    const a2 = sup('Pitfall', a, { tags, scope, status: 'accepted' }, T0 + H); const a3 = sup('Pitfall', a2, { tags, scope, status: 'applied' }, T0 + 2 * H); const a4 = sup('Pitfall', a3, { tags, scope, status: 'verified' }, T0 + 3 * H);
    const b = mk('Pitfall', { tags, scope }, T0 + 2 * D);
    const c = mk('Pitfall', { tags: ['fm:area.audio'] }, T0 + 3 * D); // no cause: unkeyed
    return [a, a2, a3, a4, b, c];
  });
  assert.equal(rep.recurrence.recurring.length, 1);
  assert.equal(rep.recurrence.recurring[0].key, 'game-factory|cause.env_drift|area.build');
  assert.equal(rep.recurrence.recurring[0].count, 2);
  assert.equal(rep.recurrence.regressions, 1); assert.equal(rep.recurrence.unkeyed, 1); assert.equal(rep.recurrence.keyed, 2);
  assert.equal(kpi(rep, 'K4').value, 100);
});

test('RPT-04 an explicit x_fm.key overrides the derived recurrence key', () => {
  const { mk } = { mk: maker() };
  const r = mk('Pitfall', { x_fm: { key: 'bundle.dynamic-import' } }, T0);
  assert.equal(recurrenceKey(r), 'bundle.dynamic-import');
  assert.equal(recurrenceKey(mk('Pitfall', {}, T0 + H)), null);
});

test('RPT-05 incident cost sums usd and, with a rate, minutes lost; grouped by area', () => {
  const mkI = (mk, at, cost, area) => mk('Incident', { severity: 'medium', tags: [area], x_fm: { cost } }, at);
  const { rep } = scenario(({ mk }) => [mkI(mk, T0, { usd: 12.5, minutes_lost: 30 }, 'fm:area.build'), mkI(mk, T0 + H, { minutes_lost: 90 }, 'fm:area.audio')], { ratePerHour: 60 });
  assert.equal(rep.cost.usd, 12.5); assert.equal(rep.cost.minutesLost, 120);
  assert.equal(rep.cost.total, 132.5); assert.equal(kpi(rep, 'K6').value, 132.5);
  assert.equal(rep.cost.byArea['fm:area.build'], 42.5); assert.equal(rep.cost.byArea['fm:area.audio'], 90);
});

test('RPT-06 stale proposals are those still proposed after staleDays; they are listed oldest first', () => {
  const { rep } = scenario(({ mk, sup }) => {
    const old = mk('Pitfall', { title: 'old one' }, T0 - 20 * D);
    const fresh = mk('Pitfall', {}, NOW - D);
    const done = mk('Pitfall', {}, T0 - 30 * D); const done2 = sup('Pitfall', done, { status: 'rejected' }, T0 - 29 * D);
    return [old, fresh, done, done2];
  });
  assert.equal(kpi(rep, 'K7').value, 1); assert.equal(rep.review.oldest[0].title, 'old one'); assert.equal(rep.unreviewed, 2);
});

test('RPT-07 operation success rate = succeeded / (succeeded + failed + partial); aborted and skipped are excluded', () => {
  const op = (mk, outcome, at) => mk('Operation', { tags: ['fm:area.build', `fm:outcome.${outcome}`] }, at);
  const { rep } = scenario(({ mk }) => ['succeeded', 'succeeded', 'succeeded', 'failed', 'aborted', 'skipped'].map((o, i) => op(mk, o, T0 + i * H)));
  assert.equal(rep.operations.successRatePct, 75); assert.equal(kpi(rep, 'K8').n, 4);
  assert.equal(rep.operations.aborted, 1); assert.equal(rep.operations.skipped, 1);
});

test('RPT-08 open items count only confirmed/in-progress work; K1 is high plus critical', () => {
  const { rep } = scenario(({ mk, sup }) => {
    const a = mk('Incident', { severity: 'critical' }, T0); // in_progress by default
    const b = mk('Pitfall', { status: 'accepted', severity: 'high' }, T0);
    const c = mk('Pitfall', { status: 'accepted', severity: 'low' }, T0);
    const d = mk('Pitfall', {}, T0); // proposed: unreviewed, not open
    const e = mk('Incident', { severity: 'high' }, T0 + H); const e2 = sup('Incident', e, { status: 'applied', severity: 'high', tags: ['fm:area.build', 'fm:cause.env_drift'] }, T0 + 2 * H);
    return [a, b, c, d, e, e2];
  });
  assert.deepEqual(rep.openBySeverity, { critical: 1, high: 1, low: 1 });
  assert.equal(kpi(rep, 'K1').value, 2); assert.equal(rep.unreviewed, 1);
});

test('RPT-09 gameplay table counts gm: tags on pitfalls, learnings, decisions and improvements', () => {
  const { rep } = scenario(({ mk }) => [
    mk('Pitfall', { tags: ['fm:area.gameplay.defense', 'gm:parry'] }, T0),
    mk('Learning', { tags: ['fm:area.gameplay.defense', 'gm:parry'] }, T0 + H),
    mk('Decision', { tags: ['fm:area.gameplay.combat', 'gm:parry', 'gm:stealth_kill'] }, T0 + 2 * H),
    mk('Incident', { severity: 'low', tags: ['fm:area.gameplay.combat', 'gm:parry'] }, T0 + 3 * H),
  ]);
  assert.deepEqual(rep.gameplay.gmTags['gm:parry'], { 'fm:Pitfall': 1, 'fm:Learning': 1, 'fm:Decision': 1 });
  assert.deepEqual(Object.keys(rep.gameplay.gmTags).sort(), ['gm:parry', 'gm:stealth_kill']);
  assert.equal(rep.gameplay.byArea['fm:area.gameplay.defense'], 2);
  const md = renderDigest(rep);
  assert.match(md, /## Gameplay mechanics/); assert.match(md, /\| gm:parry \| 1 \| 1 \| 1 \| 0 \|/);
});

test('RPT-10 the digest is deterministic and states data quality first', () => {
  const build = () => scenario(({ mk }) => [mk('Pitfall', {}, T0), mk('Incident', { severity: 'high' }, T0 + H)]).rep;
  const a = renderDigest(build()); const b = renderDigest(build());
  assert.equal(a, b);
  assert.ok(a.indexOf('## Data quality') < a.indexOf('## KPIs'));
  assert.match(a, /^# Foreman digest: 2026-11-30 to 2026-12-11/);
  assert.match(a, /Generated by foreman at /);
});

test('RPT-11 an empty register reports zeros and n/a, never NaN', () => {
  const { index, byId } = buildIndex([], { tax });
  const rep = computeReport(index, byId, { now: new Date(NOW) });
  const md = renderDigest(rep);
  assert.ok(!/NaN|undefined/.test(md));
  assert.equal(kpi(rep, 'K2').value, null); assert.equal(kpi(rep, 'K8').value, null); assert.equal(kpi(rep, 'K1').value, 0);
  assert.match(md, /Nothing new\./); assert.match(md, /n\/a/);
});

test('RPT-12 the window is half open: since inclusive, until exclusive; chains count once at their first record', () => {
  const { rep } = scenario(({ mk, sup }) => {
    const a = mk('Pitfall', {}, T0); const a2 = sup('Pitfall', a, { status: 'accepted' }, T0 + H);
    return [a, a2, mk('Pitfall', {}, NOW)]; // exactly `until`: outside
  });
  assert.equal(rep.newByType['fm:Pitfall'], 1);
  assert.equal(rep.window.until, iso(NOW));
});

test('RPT-13 chainViews records the first time each status was reached', () => {
  const { index, byId } = scenario(({ mk, sup }) => {
    const a = mk('Pitfall', {}, T0); const a2 = sup('Pitfall', a, { status: 'accepted' }, T0 + H); const a3 = sup('Pitfall', a2, { status: 'in_progress' }, T0 + 2 * H); const a4 = sup('Pitfall', a3, { status: 'accepted' }, T0 + 3 * H);
    return [a, a2, a3, a4];
  });
  const [v] = chainViews(index, byId);
  assert.equal(v.size, 4); assert.equal(v.firstAt.accepted, iso(T0 + H)); assert.equal(v.head.status, 'accepted');
});
