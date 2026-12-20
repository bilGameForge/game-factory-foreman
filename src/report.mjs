// Metrics and the weekly digest, computed from the index + records (definitions: SPEC/06). Pure and deterministic given `now`.
import { median, percentile, round1, parseWhen } from './util.mjs';
import { OPEN_STATUSES } from './lifecycle.mjs';

const H = 3600e3;
const ms = (iso) => Date.parse(iso);
const hours = (a, b) => (ms(b) - ms(a)) / H;
const firstArea = (tags = []) => tags.find((t) => t.startsWith('fm:area.')) || 'fm:area.process';
const sevRank = { critical: 0, high: 1, medium: 2, low: 3, undefined: 4 };

/** Chain view: root, head record, t0 (first record time) and first time each status was reached. */
export function chainViews(index, byId) {
  const views = [];
  for (const [root, ids] of Object.entries(index.chains)) {
    const recs = ids.map((id) => byId.get(id)).sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : a.id < b.id ? -1 : 1));
    const headId = ids.find((id) => index.records[id].head);
    if (!headId) continue;
    const firstAt = {};
    for (const r of recs) if (!firstAt[r.status] || r.t < firstAt[r.status]) firstAt[r.status] = r.t;
    views.push({ root, head: byId.get(headId), t0: recs[0].t, firstAt, size: recs.length });
  }
  return views.sort((a, b) => (a.root < b.root ? -1 : 1));
}

export function recurrenceKey(rec) {
  if (rec.x_fm?.key) return rec.x_fm.key;
  const cause = (rec.tags || []).find((t) => t.startsWith('fm:cause.'));
  if (!cause) return null;
  const where = rec.scope?.machine || rec.scope?.repo || '-';
  return `${where}|${cause.slice(3)}|${firstArea(rec.tags).slice(3)}`;
}

export function computeReport(index, byId, opts = {}) {
  const now = opts.now ? new Date(opts.now) : new Date(index.asOf || Date.now());
  const until = opts.until ? new Date(opts.until) : now;
  const since = opts.since ? new Date(opts.since) : new Date(until.getTime() - 7 * 86400e3);
  const cfg = { staleDays: opts.staleDays ?? 14, recurrenceDays: opts.recurrenceDays ?? 90, ratePerHour: opts.ratePerHour ?? 0 };
  const S = since.toISOString(); const U = until.toISOString(); const N = now.toISOString();
  const inWin = (t) => t !== undefined && t >= S && t < U;
  const views = chainViews(index, byId);
  const type = (v) => v.head.type;
  const resolvedAt = (v) => v.firstAt.applied ?? v.firstAt.verified;

  const created = views.filter((v) => inWin(v.t0));
  const newByType = {};
  for (const v of created) newByType[type(v)] = (newByType[type(v)] || 0) + 1;

  const incidents = created.filter((v) => type(v) === 'fm:Incident');
  const bySeverity = {};
  for (const v of incidents) bySeverity[v.head.severity || 'unset'] = (bySeverity[v.head.severity || 'unset'] || 0) + 1;
  const resolvedInWin = views.filter((v) => ['fm:Pitfall', 'fm:Incident'].includes(type(v)) && resolvedAt(v) && inWin(resolvedAt(v)));
  const ttf = resolvedInWin.map((v) => hours(v.t0, resolvedAt(v)));
  const mttr = resolvedInWin.filter((v) => type(v) === 'fm:Incident').map((v) => hours(v.t0, resolvedAt(v)));

  const openBySeverity = {};
  const unreviewed = { total: 0 };
  for (const v of views) {
    if (!['fm:Pitfall', 'fm:Incident', 'fm:Improvement'].includes(type(v))) continue;
    if (v.head.status === 'proposed') unreviewed.total++;
    else if (OPEN_STATUSES.includes(v.head.status)) openBySeverity[v.head.severity || 'unset'] = (openBySeverity[v.head.severity || 'unset'] || 0) + 1;
  }
  const highOpen = (openBySeverity.high || 0) + (openBySeverity.critical || 0);

  const adopt = (t) => {
    const cohort = views.filter((v) => type(v) === t && v.firstAt.accepted);
    const done = cohort.filter((v) => ['applied', 'verified'].includes(v.head.status));
    const ver = cohort.filter((v) => v.head.status === 'verified');
    const lat = done.filter((v) => v.firstAt.applied).map((v) => hours(v.firstAt.accepted, v.firstAt.applied));
    return {
      accepted: cohort.length, applied: done.length, verified: ver.length,
      adoptionRate: cohort.length ? round1((100 * done.length) / cohort.length) : null,
      verifiedRate: done.length ? round1((100 * ver.length) / done.length) : null,
      medianLatencyHours: round1(median(lat)),
      appliedInWindow: views.filter((v) => type(v) === t && v.firstAt.applied && inWin(v.firstAt.applied)).length,
    };
  };

  const recFrom = new Date(now.getTime() - cfg.recurrenceDays * 86400e3).toISOString();
  const pi = views.filter((v) => ['fm:Pitfall', 'fm:Incident'].includes(type(v)) && v.t0 >= recFrom && v.t0 <= N);
  const groups = new Map(); let unkeyed = 0;
  for (const v of pi) { const k = recurrenceKey(v.head); if (!k) { unkeyed++; continue; } if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
  const recurring = [...groups].filter(([, l]) => l.length >= 2).map(([key, l]) => ({ key, count: l.length, ids: l.map((v) => v.head.id), titles: l.map((v) => v.head.title).slice(0, 3) })).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
  const keyed = pi.length - unkeyed;
  let regressions = 0;
  for (const v of pi) { const k = recurrenceKey(v.head); if (k && views.some((o) => o !== v && recurrenceKey(o.head) === k && o.firstAt.verified && o.firstAt.verified < v.t0)) regressions++; }

  const cost = { usd: 0, minutesLost: 0, hoursCost: 0, byArea: {} };
  for (const v of incidents) {
    const c = v.head.x_fm?.cost || {};
    const usd = (c.usd || 0) + ((c.minutes_lost || 0) / 60) * cfg.ratePerHour;
    cost.usd += c.usd || 0; cost.minutesLost += c.minutes_lost || 0;
    const a = firstArea(v.head.tags); cost.byArea[a] = round1((cost.byArea[a] || 0) + usd);
  }
  cost.total = round1(cost.usd + (cost.minutesLost / 60) * cfg.ratePerHour);
  cost.usd = round1(cost.usd);

  const detected = created.filter((v) => ['fm:Pitfall', 'fm:Incident'].includes(type(v))).map((v) => (v.head.tags || []).find((t) => t.startsWith('fm:detect.'))).filter(Boolean);
  const escaped = detected.filter((t) => t === 'fm:detect.user_report').length;

  const reviewed = created.filter((v) => v.firstAt.accepted || v.firstAt.rejected).map((v) => hours(v.t0, [v.firstAt.accepted, v.firstAt.rejected].filter(Boolean).sort()[0]));
  const stale = views.filter((v) => v.head.status === 'proposed' && (now.getTime() - ms(v.head.t)) / 86400e3 > cfg.staleDays)
    .sort((a, b) => (a.head.t < b.head.t ? -1 : 1));

  const ops = { succeeded: 0, failed: 0, partial: 0, aborted: 0, skipped: 0, unset: 0 };
  for (const v of created.filter((x) => type(x) === 'fm:Operation')) { const o = (v.head.tags || []).find((t) => t.startsWith('fm:outcome.')); ops[o ? o.slice('fm:outcome.'.length) : 'unset']++; }
  const opDen = ops.succeeded + ops.failed + ops.partial;

  const heads = views.map((v) => v.head);
  const pc = heads.filter((r) => ['fm:Pitfall', 'fm:Incident'].includes(r.type));
  const gm = {}; const gameplayHeads = {};
  for (const r of heads) for (const t of r.tags || []) {
    if (t.startsWith('gm:') && ['fm:Pitfall', 'fm:Learning', 'fm:Decision', 'fm:Improvement'].includes(r.type)) { gm[t] = gm[t] || {}; gm[t][r.type] = (gm[t][r.type] || 0) + 1; }
    if (t.startsWith('fm:area.gameplay')) gameplayHeads[t] = (gameplayHeads[t] || 0) + 1;
  }
  const dq = {
    diagnostics: index.diagnostics.reduce((a, d) => { a[d.level] = (a[d.level] || 0) + 1; return a; }, {}),
    invalidLines: index.counts.invalid, duplicateGroups: index.duplicates.length, forks: index.forks.length,
    needsReview: heads.filter((r) => r.x_fm?.needsReview).length,
    causeCoveragePct: pc.length ? round1((100 * pc.filter((r) => (r.tags || []).some((t) => t.startsWith('fm:cause.'))).length) / pc.length) : null,
    machineCoveragePct: heads.length ? round1((100 * heads.filter((r) => r.scope?.machine).length) / heads.length) : null,
    unkeyedPitfalls: unkeyed,
  };

  const kpis = [
    { id: 'K1', name: 'Open high/critical items', value: highOpen, unit: 'items' },
    { id: 'K2', name: 'Incident MTTR (median)', value: round1(median(mttr)), unit: 'h', n: mttr.length },
    { id: 'K3', name: 'Time to fix, pitfalls and incidents (median)', value: round1(median(ttf)), unit: 'h', n: ttf.length },
    { id: 'K4', name: 'Recurrence rate', value: keyed ? round1((100 * recurring.reduce((s, r) => s + r.count, 0)) / keyed) : null, unit: '%', n: keyed },
    { id: 'K5', name: 'Improvement adoption', value: adopt('fm:Improvement').adoptionRate, unit: '%', n: adopt('fm:Improvement').accepted },
    { id: 'K6', name: 'Incident cost in window', value: cost.total, unit: 'usd', n: incidents.length },
    { id: 'K7', name: 'Stale proposals', value: stale.length, unit: 'records' },
    { id: 'K8', name: 'Operation success rate', value: opDen ? round1((100 * ops.succeeded) / opDen) : null, unit: '%', n: opDen },
  ];
  return {
    flx: 1, kind: 'fm.report', window: { since: S, until: U, now: N }, config: cfg, asOf: index.asOf,
    counts: index.counts, newByType,
    incidents: { count: incidents.length, bySeverity, open: incidents.filter((v) => OPEN_STATUSES.includes(v.head.status)).map((v) => v.head.id), mttrHours: round1(median(mttr)), resolved: mttr.length },
    openBySeverity, unreviewed: unreviewed.total,
    timeToFix: { n: ttf.length, medianHours: round1(median(ttf)), p90Hours: round1(percentile(ttf, 90)) },
    improvements: adopt('fm:Improvement'), learnings: adopt('fm:Learning'),
    recurrence: { windowDays: cfg.recurrenceDays, keyed, unkeyed, recurring: recurring.slice(0, 10), regressions },
    cost, escapes: { detected: detected.length, escaped, ratePct: detected.length ? round1((100 * escaped) / detected.length) : null },
    review: { n: reviewed.length, medianHours: round1(median(reviewed)), stale: stale.length, oldest: stale.slice(0, 10).map((v) => ({ id: v.head.id, title: v.head.title, t: v.head.t })) },
    operations: { ...ops, successRatePct: opDen ? round1((100 * ops.succeeded) / opDen) : null },
    gameplay: { byArea: gameplayHeads, gmTags: gm },
    dataQuality: dq, kpis,
    newRecords: created.map((v) => ({ id: v.head.id, type: type(v), status: v.head.status, severity: v.head.severity, title: v.head.title })).sort((a, b) => (sevRank[a.severity] - sevRank[b.severity]) || (a.id < b.id ? -1 : 1)),
  };
}

const cell = (v, unit = '') => (v === null || v === undefined ? 'n/a' : unit === '%' ? `${v}%` : unit === 'h' ? `${v} h` : `${v}`);
const money = (n) => `$${(n ?? 0).toFixed(2)}`;
const esc = (s) => String(s).replace(/\|/g, '\\|');

export function renderDigest(r, opts = {}) {
  const day = (t) => t.slice(0, 10);
  const L = [];
  L.push(`# Foreman digest: ${day(r.window.since)} to ${day(r.window.until)}`, '');
  L.push(`Register as of ${r.asOf ? day(r.asOf) : 'n/a'}: ${r.counts.records} records, ${r.counts.chains} chains, ${r.counts.heads} current.`, '');
  const dq = r.dataQuality;
  L.push('## Data quality (read first)', '');
  L.push(`- Index diagnostics: ${dq.diagnostics.error || 0} errors, ${dq.diagnostics.warn || 0} warnings, ${dq.diagnostics.info || 0} notes; invalid lines ${dq.invalidLines}; duplicate groups ${dq.duplicateGroups}; forks ${dq.forks}.`);
  L.push(`- Awaiting human review (ingested drafts): ${dq.needsReview}; stale proposals: ${r.review.stale}.`);
  L.push(`- Pitfalls and incidents with a root-cause tag: ${cell(dq.causeCoveragePct, '%')}; unkeyed (cannot count recurrence): ${dq.unkeyedPitfalls}.`, '');
  L.push('## KPIs', '', '| ID | KPI | Value | n |', '|---|---|---|---|');
  for (const k of r.kpis) L.push(`| ${k.id} | ${k.name} | ${k.unit === 'usd' ? (k.value === null ? 'n/a' : money(k.value)) : cell(k.value, k.unit)} | ${k.n ?? ''} |`);
  L.push('', '## New this period', '');
  const types = Object.keys(r.newByType).sort();
  if (!types.length) L.push('Nothing new.'); else L.push(types.map((t) => `${t.slice(3)}: ${r.newByType[t]}`).join('; ') + '.');
  if (r.newRecords.length) { L.push('', '| Type | Severity | Status | Title | Id |', '|---|---|---|---|---|'); for (const n of r.newRecords.slice(0, 25)) L.push(`| ${n.type.slice(3)} | ${n.severity || ''} | ${n.status} | ${esc(n.title)} | ${n.id} |`); if (r.newRecords.length > 25) L.push('', `(${r.newRecords.length - 25} more)`); }
  L.push('', '## Incidents', '');
  L.push(`New: ${r.incidents.count} (${Object.entries(r.incidents.bySeverity).map(([s, n]) => `${s} ${n}`).join(', ') || 'none'}). Resolved in period: ${r.incidents.resolved}; median time to resolve ${cell(r.incidents.mttrHours, 'h')}. Cost: ${money(r.cost.total)}.`);
  if (r.incidents.open.length) L.push('', `Open: ${r.incidents.open.join(', ')}.`);
  L.push('', '## Open items by severity', '', `Confirmed and in progress: ${Object.entries(r.openBySeverity).sort().map(([s, n]) => `${s} ${n}`).join(', ') || 'none'}. Unreviewed proposals: ${r.unreviewed}.`);
  L.push('', '## Recurring pitfalls', '');
  if (!r.recurrence.recurring.length) L.push(`None in the last ${r.recurrence.windowDays} days (keyed ${r.recurrence.keyed}, unkeyed ${r.recurrence.unkeyed}).`);
  else { L.push('| Key | Count | Examples |', '|---|---|---|'); for (const g of r.recurrence.recurring) L.push(`| ${esc(g.key)} | ${g.count} | ${esc(g.titles.join('; '))} |`); L.push('', `Regressions (recurred after a verified fix): ${r.recurrence.regressions}.`); }
  const im = r.improvements;
  L.push('', '## Improvements', '', `Accepted ever: ${im.accepted}; applied or verified: ${im.applied} (${cell(im.adoptionRate, '%')}); verified: ${im.verified} (${cell(im.verifiedRate, '%')} of applied); median accept-to-apply ${cell(im.medianLatencyHours, 'h')}; applied this period: ${im.appliedInWindow}.`);
  L.push('', '## Learnings', '', `Accepted ever: ${r.learnings.accepted}; incorporated (applied or verified): ${r.learnings.applied} (${cell(r.learnings.adoptionRate, '%')}).`);
  L.push('', '## Operations', '', `Succeeded ${r.operations.succeeded}, failed ${r.operations.failed}, partial ${r.operations.partial}, aborted ${r.operations.aborted}, skipped ${r.operations.skipped}, no outcome ${r.operations.unset}. Success rate ${cell(r.operations.successRatePct, '%')}.`);
  const gmKeys = Object.keys(r.gameplay.gmTags).sort();
  if (gmKeys.length || Object.keys(r.gameplay.byArea).length) {
    L.push('', '## Gameplay mechanics', '');
    L.push(`Records by gameplay area: ${Object.entries(r.gameplay.byArea).sort().map(([a, n]) => `${a.slice(3)} ${n}`).join(', ') || 'none'}.`);
    if (gmKeys.length) { L.push('', '| Mechanic | Pitfalls | Learnings | Decisions | Improvements |', '|---|---|---|---|---|'); for (const k of gmKeys) { const g = r.gameplay.gmTags[k]; L.push(`| ${k} | ${g['fm:Pitfall'] || 0} | ${g['fm:Learning'] || 0} | ${g['fm:Decision'] || 0} | ${g['fm:Improvement'] || 0} |`); } }
  }
  if (r.review.oldest.length) { L.push('', '## Oldest proposals awaiting review', ''); for (const o of r.review.oldest.slice(0, 5)) L.push(`- ${day(o.t)} ${esc(o.title)} (${o.id})`); }
  L.push('', `Generated by foreman at ${r.window.now}; definitions in SPEC/06.`, '');
  return L.join('\n');
}

export { parseWhen };
