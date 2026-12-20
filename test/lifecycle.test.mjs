import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTransition, TRANSITIONS, TYPE_RULES, AUTHORITY, TYPES, PERSONAS } from '../src/lifecycle.mjs';

const ok = (type, from, to, persona) => checkTransition({ type, from, to, persona }).ok;

test('LIF-01 the base graph allows the documented moves', () => {
  for (const [from, tos] of Object.entries(TRANSITIONS)) for (const to of tos) assert.ok(ok('fm:Improvement', from, to), `${from}>${to}`);
});
test('LIF-02 illegal jumps are rejected with BAD_TRANSITION', () => {
  for (const [from, to] of [['proposed', 'verified'], ['proposed', 'applied'], ['proposed', 'in_progress'], ['verified', 'applied'], ['rejected', 'accepted'], ['applied', 'accepted']]) {
    const r = checkTransition({ type: 'fm:Pitfall', from, to });
    assert.equal(r.ok, false, `${from}>${to}`);
    assert.equal(r.code, 'BAD_TRANSITION');
  }
});
test('LIF-03 type rules restrict statuses (Metric/Review are fact-only, Decision has no verified)', () => {
  assert.equal(TYPE_RULES['fm:Metric'].allowed.join(), 'applied');
  assert.ok(!ok('fm:Decision', 'applied', 'verified'));
  assert.ok(ok('fm:Decision', 'accepted', 'applied'));
  assert.ok(!ok('fm:Operation', 'in_progress', 'accepted'));
  assert.ok(ok('fm:Operation', 'in_progress', 'applied'));
});
test('LIF-04 persona authority: only the inspector verifies, analysts move nothing', () => {
  assert.ok(ok('fm:Improvement', 'applied', 'verified', 'inspector'));
  for (const p of PERSONAS.filter((x) => x !== 'inspector')) assert.ok(!AUTHORITY[p].includes('applied>verified'), p);
  assert.equal(checkTransition({ type: 'fm:Improvement', from: 'applied', to: 'verified', persona: 'foreman' }).code, 'NOT_AUTHORIZED');
  assert.equal(checkTransition({ type: 'fm:Improvement', from: 'proposed', to: 'accepted', persona: 'analyst' }).code, 'NOT_AUTHORIZED');
  assert.ok(ok('fm:Improvement', 'proposed', 'accepted', 'manager'));
  assert.equal(checkTransition({ type: 'fm:Improvement', from: 'proposed', to: 'accepted', persona: 'wizard' }).code, 'BAD_PERSONA');
});
test('LIF-05 same-status change is a revision and always legal (persona checks apply only to moves)', () => {
  const r = checkTransition({ type: 'fm:Pitfall', from: 'accepted', to: 'accepted', persona: 'analyst' });
  assert.ok(r.ok && r.revision);
});
test('LIF-06 "superseded" is never a legal source or target', () => {
  assert.equal(checkTransition({ type: 'fm:Pitfall', from: 'accepted', to: 'superseded' }).ok, false);
  assert.equal(checkTransition({ type: 'fm:Pitfall', from: 'superseded', to: 'accepted' }).ok, false);
});
test('LIF-07 rejected records can be reopened to proposed; verified can be reopened to in_progress', () => {
  assert.ok(ok('fm:Pitfall', 'rejected', 'proposed'));
  assert.ok(ok('fm:Pitfall', 'verified', 'in_progress', 'inspector'));
});
test('LIF-08 every type has rules whose initial statuses are allowed', () => {
  for (const t of TYPES) { const r = TYPE_RULES[t]; assert.ok(r, t); for (const s of r.initial) assert.ok(r.allowed.includes(s), `${t} ${s}`); assert.ok(r.allowed.includes(r.defaultStatus)); }
});
