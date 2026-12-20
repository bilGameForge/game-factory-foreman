// Record types, statuses and the lifecycle state machine (SPEC/04). Pure data + pure functions.
export const TYPES = ['fm:Operation', 'fm:Pitfall', 'fm:Learning', 'fm:Improvement', 'fm:Decision', 'fm:Incident', 'fm:Metric', 'fm:Review'];
export const STATUSES = ['proposed', 'accepted', 'in_progress', 'applied', 'verified', 'rejected', 'superseded'];
export const OPEN_STATUSES = ['proposed', 'accepted', 'in_progress'];
export const SEVERITIES = ['low', 'medium', 'high', 'critical'];
export const LINK_RELS = ['causedBy', 'fixes', 'supersedes', 'relatesTo', 'evidence'];
export const AUTHOR_KINDS = ['agent', 'human', 'ide', 'ci', 'service'];
export const PERSONAS = ['foreman', 'designer', 'machinist', 'inspector', 'analyst', 'manager'];
export const CHANGES = ['revision', 'transition', 'retype', 'correction'];

const ALL6 = ['proposed', 'accepted', 'in_progress', 'applied', 'verified', 'rejected'];
/** Per type: statuses a head record may carry, and the statuses a brand-new chain may start in. */
export const TYPE_RULES = {
  'fm:Operation': { allowed: ['in_progress', 'applied', 'verified', 'rejected'], initial: ['in_progress', 'applied'], defaultStatus: 'applied', needsArea: false },
  'fm:Pitfall': { allowed: ALL6, initial: ['proposed', 'accepted'], defaultStatus: 'proposed', needsArea: true },
  'fm:Learning': { allowed: ALL6, initial: ['proposed', 'accepted'], defaultStatus: 'proposed', needsArea: true },
  'fm:Improvement': { allowed: ALL6, initial: ['proposed', 'accepted'], defaultStatus: 'proposed', needsArea: true },
  'fm:Decision': { allowed: ['proposed', 'accepted', 'applied', 'rejected'], initial: ['proposed', 'accepted'], defaultStatus: 'proposed', needsArea: true },
  'fm:Incident': { allowed: ALL6, initial: ['proposed', 'accepted', 'in_progress'], defaultStatus: 'in_progress', needsArea: true, needsSeverity: true },
  'fm:Metric': { allowed: ['applied'], initial: ['applied'], defaultStatus: 'applied', needsArea: false },
  'fm:Review': { allowed: ['applied'], initial: ['applied'], defaultStatus: 'applied', needsArea: false },
};

/** Base state machine; type rules above restrict it further. */
export const TRANSITIONS = {
  proposed: ['accepted', 'rejected'],
  accepted: ['in_progress', 'applied', 'rejected'],
  in_progress: ['accepted', 'applied', 'rejected'],
  applied: ['verified', 'in_progress'],
  verified: ['in_progress'],
  rejected: ['proposed'],
};

/** Which persona may perform which transition (SPEC/02 + SPEC/04). A record without a persona is unrestricted. */
export const AUTHORITY = {
  foreman: ['proposed>accepted', 'proposed>rejected', 'accepted>in_progress', 'accepted>applied', 'in_progress>accepted', 'in_progress>applied', 'accepted>rejected', 'in_progress>rejected', 'applied>in_progress', 'rejected>proposed'],
  designer: ['proposed>accepted', 'proposed>rejected', 'accepted>in_progress', 'accepted>applied', 'in_progress>applied', 'accepted>rejected', 'in_progress>rejected', 'rejected>proposed'],
  machinist: ['accepted>in_progress', 'accepted>applied', 'in_progress>accepted', 'in_progress>applied', 'applied>in_progress'],
  inspector: ['proposed>accepted', 'proposed>rejected', 'applied>verified', 'applied>in_progress', 'verified>in_progress', 'rejected>proposed'],
  analyst: [],
  manager: ['proposed>accepted', 'proposed>rejected', 'accepted>rejected', 'rejected>proposed'],
};

export function initialStatusOk(type, status) {
  return !!TYPE_RULES[type]?.initial.includes(status);
}

/**
 * Checks a status change from `from` to `to` for `type`. Same-status changes are revisions (always legal).
 * Returns { ok, code?, message? }. `persona` is optional; when given, AUTHORITY is enforced.
 */
export function checkTransition({ type, from, to, persona }) {
  const rules = TYPE_RULES[type];
  if (!rules) return { ok: false, code: 'BAD_TYPE', message: `unknown record type ${type}` };
  if (to === 'superseded' || from === 'superseded') return { ok: false, code: 'BAD_TRANSITION', message: '"superseded" is derived by the index and is never written' };
  if (!rules.allowed.includes(to)) return { ok: false, code: 'BAD_TRANSITION', message: `${type} cannot have status ${to} (allowed: ${rules.allowed.join(', ')})` };
  if (from === to) return { ok: true, revision: true };
  if (!(TRANSITIONS[from] || []).includes(to)) {
    return { ok: false, code: 'BAD_TRANSITION', message: `cannot move ${from} -> ${to} (from ${from}: ${(TRANSITIONS[from] || []).join(', ') || 'nothing'})` };
  }
  if (persona !== undefined && persona !== null) {
    if (!AUTHORITY[persona]) return { ok: false, code: 'BAD_PERSONA', message: `unknown persona ${persona}` };
    if (!AUTHORITY[persona].includes(`${from}>${to}`)) return { ok: false, code: 'NOT_AUTHORIZED', message: `persona ${persona} may not move ${from} -> ${to}` };
  }
  return { ok: true };
}
