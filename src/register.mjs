// The central register: validate, append, read, resolve supersedes chains, build the index. Zero dependencies.
// Record shape = flx.record (flx/1): see vendor/flx and SPEC/04. Foreman-specific payload lives under `x_fm`.
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { ULID_RE, ENTITY_ID_RE, CURIE_RE, isIsoZ, createUlidFactory, stableStringify, sha256, redact, redactionConfig, collectStrings, deepMapStrings, isoNow } from './util.mjs';
import { TYPES, STATUSES, SEVERITIES, LINK_RELS, AUTHOR_KINDS, PERSONAS, TYPE_RULES, CHANGES, initialStatusOk, checkTransition } from './lifecycle.mjs';
import { ForemanError } from './errors.mjs';

export const WRITER_RE = /^[a-z][a-z0-9_.-]{0,63}$/;
const TOP_KEYS = new Set(['flx', 'kind', 'id', 't', 'type', 'title', 'body', 'author', 'factory', 'scope', 'tags', 'severity', 'status', 'links', 'evidence', '@context']);
const X_RE = /^x_[a-z0-9_]{1,64}$/;
const MAX_LINE = 65536;

export const recordRef = (id) => `record:${id}`;
export function refToId(ref) {
  const m = /^(?:record:)?([0-7][0-9A-HJKMNP-TV-Z]{25})$/.exec(String(ref));
  return m ? m[1] : null;
}
export function normalizeType(t) {
  const s = String(t ?? '').trim();
  const hit = TYPES.find((x) => x.toLowerCase() === s.toLowerCase() || x.slice(3).toLowerCase() === s.toLowerCase());
  return hit || null;
}

/**
 * Validates one record. Returns { ok, errors, warnings }, each item { code, path, message }.
 * opts: { tax (taxonomy), privacyCfg, machineIds:Set, privacy:boolean (default true) }
 */
export function validateRecord(rec, opts = {}) {
  const errors = [];
  const warnings = [];
  const E = (code, path, message) => errors.push({ code, path, message });
  const W = (code, path, message) => warnings.push({ code, path, message });
  const { tax, machineIds } = opts;
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) { E('E_SHAPE', '$', 'record must be a JSON object'); return { ok: false, errors, warnings }; }
  for (const k of Object.keys(rec)) if (!TOP_KEYS.has(k) && !X_RE.test(k)) E('E_UNKNOWN_FIELD', `$.${k}`, `unknown field "${k}" (extensions must be named x_<name>)`);
  if (rec.flx !== 1) E('E_FLX', '$.flx', 'must be 1');
  if (rec.kind !== 'flx.record') E('E_KIND', '$.kind', 'must be "flx.record"');
  if (typeof rec.id !== 'string' || !ULID_RE.test(rec.id)) E('E_ID', '$.id', 'must be a ULID');
  if (!isIsoZ(rec.t)) E('E_TIME', '$.t', 'must be ISO-8601 UTC with milliseconds and Z');
  if (!TYPES.includes(rec.type)) E('E_TYPE', '$.type', `must be one of ${TYPES.join(', ')}`);
  if (typeof rec.title !== 'string' || rec.title.length < 1 || rec.title.length > 200 || /[\r\n]/.test(rec.title)) E('E_TITLE', '$.title', '1..200 chars, single line');
  if (rec.body !== undefined && (typeof rec.body !== 'string' || rec.body.length > 20000)) E('E_BODY', '$.body', 'string up to 20000 chars');
  const a = rec.author;
  if (!a || typeof a !== 'object' || Array.isArray(a)) E('E_AUTHOR', '$.author', 'required object {kind,id,persona?}');
  else {
    if (!AUTHOR_KINDS.includes(a.kind)) E('E_AUTHOR', '$.author.kind', `must be one of ${AUTHOR_KINDS.join(', ')}`);
    if (typeof a.id !== 'string' || !a.id || a.id.length > 128) E('E_AUTHOR', '$.author.id', '1..128 chars');
    if (a.persona !== undefined && (typeof a.persona !== 'string' || a.persona.length > 64)) E('E_AUTHOR', '$.author.persona', 'string up to 64 chars');
    else if (a.persona !== undefined && !PERSONAS.includes(a.persona)) W('W_PERSONA_UNKNOWN', '$.author.persona', `persona "${a.persona}" is not a registered persona`);
    if (a.model !== undefined && (typeof a.model !== 'string' || a.model.length > 128)) E('E_AUTHOR', '$.author.model', 'string up to 128 chars');
    for (const k of Object.keys(a)) if (!['kind', 'id', 'persona', 'model'].includes(k)) E('E_AUTHOR', `$.author.${k}`, 'unknown author field');
  }
  if (rec.factory !== undefined && (typeof rec.factory !== 'string' || !ENTITY_ID_RE.test(rec.factory))) E('E_FACTORY', '$.factory', 'must match ^[a-z][a-z0-9_.-]{0,127}$');
  if (rec.scope !== undefined) {
    const s = rec.scope;
    if (!s || typeof s !== 'object' || Array.isArray(s)) E('E_SCOPE', '$.scope', 'must be an object');
    else {
      for (const k of Object.keys(s)) if (!['repo', 'line', 'station', 'machine'].includes(k)) E('E_SCOPE', `$.scope.${k}`, 'unknown scope key');
      if (s.repo !== undefined && (typeof s.repo !== 'string' || !s.repo || s.repo.length > 200)) E('E_SCOPE', '$.scope.repo', '1..200 chars');
      for (const k of ['line', 'station']) if (s[k] !== undefined && (typeof s[k] !== 'string' || !ENTITY_ID_RE.test(s[k]))) E('E_SCOPE', `$.scope.${k}`, 'must be an entity id');
      if (s.machine !== undefined && (typeof s.machine !== 'string' || !s.machine || s.machine.length > 128)) E('E_SCOPE', '$.scope.machine', '1..128 chars');
      else if (s.machine && machineIds && machineIds.size && !machineIds.has(s.machine)) W('W_MACHINE_UNKNOWN', '$.scope.machine', `machine "${s.machine}" is not in the machinery catalog`);
    }
  }
  const tags = rec.tags;
  if (tags !== undefined) {
    if (!Array.isArray(tags) || tags.length > 32) E('E_TAGS', '$.tags', 'array of up to 32 CURIEs');
    else {
      if (new Set(tags).size !== tags.length) E('E_TAGS', '$.tags', 'tags must be unique');
      tags.forEach((t, i) => {
        if (typeof t !== 'string' || !CURIE_RE.test(t)) E('E_TAGS', `$.tags[${i}]`, 'must be a CURIE');
        else if (tax && t.startsWith(`${tax.prefix}:`) && !tax.has(t)) E('E_TAG_UNKNOWN', `$.tags[${i}]`, `unknown ${tax.prefix} concept ${t}`);
      });
    }
  }
  if (rec.severity !== undefined && !SEVERITIES.includes(rec.severity)) E('E_SEVERITY', '$.severity', `must be one of ${SEVERITIES.join(', ')}`);
  if (!STATUSES.includes(rec.status)) E('E_STATUS', '$.status', `must be one of ${STATUSES.join(', ')}`);
  else if (rec.status === 'superseded') E('E_STATUS_DERIVED', '$.status', '"superseded" is derived by the index; do not write it');
  const rules = TYPE_RULES[rec.type];
  if (rules && STATUSES.includes(rec.status) && rec.status !== 'superseded' && !rules.allowed.includes(rec.status)) E('E_STATUS_TYPE', '$.status', `${rec.type} cannot be ${rec.status} (allowed: ${rules.allowed.join(', ')})`);
  const links = rec.links;
  let supersedes = 0;
  if (links !== undefined) {
    if (!Array.isArray(links) || links.length > 64) E('E_LINKS', '$.links', 'array of up to 64 {rel,ref}');
    else links.forEach((l, i) => {
      if (!l || typeof l !== 'object' || !LINK_RELS.includes(l.rel) || typeof l.ref !== 'string' || !l.ref || l.ref.length > 512) { E('E_LINKS', `$.links[${i}]`, `{rel: ${LINK_RELS.join('|')}, ref: 1..512 chars}`); return; }
      if (l.rel !== 'evidence' && /^record:/.test(l.ref) && !refToId(l.ref)) E('E_LINKS', `$.links[${i}].ref`, 'record: refs must carry a ULID');
      if (l.rel === 'supersedes') { supersedes++; if (!refToId(l.ref)) E('E_LINKS', `$.links[${i}].ref`, 'supersedes must reference record:<ULID>'); }
    });
    if (supersedes > 1) E('E_SUPERSEDES_MANY', '$.links', 'a record may supersede at most one record');
  }
  if (rec.evidence !== undefined && (!Array.isArray(rec.evidence) || rec.evidence.length > 64 || rec.evidence.some((e) => typeof e !== 'string' || !e || e.length > 512))) E('E_EVIDENCE', '$.evidence', 'array of up to 64 strings (1..512 chars)');
  // type rules
  if (rules) {
    const hasTags = Array.isArray(tags);
    if (rules.needsArea && !(hasTags && tags.some((t) => typeof t === 'string' && t.startsWith('fm:area.')))) E('E_AREA_REQUIRED', '$.tags', `${rec.type} needs at least one fm:area.* tag`);
    if (rules.needsSeverity && rec.severity === undefined) E('E_SEVERITY_REQUIRED', '$.severity', `${rec.type} needs a severity`);
    if (rec.type === 'fm:Incident' && ['applied', 'verified'].includes(rec.status) && !(hasTags && tags.some((t) => typeof t === 'string' && t.startsWith('fm:cause.')))) E('E_CAUSE_REQUIRED', '$.tags', `a ${rec.status} Incident needs an fm:cause.* tag (post-mortem)`);
    const isFirst = !links || !links.some((l) => l.rel === 'supersedes');
    if (isFirst && STATUSES.includes(rec.status) && rec.status !== 'superseded' && !initialStatusOk(rec.type, rec.status)) E('E_STATUS_INITIAL', '$.status', `a new ${rec.type} chain may start as ${rules.initial.join(' or ')}, not ${rec.status}`);
  }
  const x = rec.x_fm;
  if (x !== undefined) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) E('E_X_FM', '$.x_fm', 'must be an object');
    else {
      if (x.change !== undefined && !CHANGES.includes(x.change)) E('E_X_FM', '$.x_fm.change', `must be one of ${CHANGES.join(', ')}`);
      if (x.cost !== undefined) {
        const c = x.cost;
        if (!c || typeof c !== 'object') E('E_X_FM', '$.x_fm.cost', 'must be an object');
        else for (const k of ['usd', 'minutes_lost', 'tokens']) if (c[k] !== undefined && !(typeof c[k] === 'number' && Number.isFinite(c[k]) && c[k] >= 0)) E('E_X_FM', `$.x_fm.cost.${k}`, 'must be a number >= 0');
      }
      if (x.key !== undefined && (typeof x.key !== 'string' || !/^[a-z0-9][a-z0-9_.:-]{0,127}$/.test(x.key))) E('E_X_FM', '$.x_fm.key', 'recurrence key: lowercase [a-z0-9_.:-], up to 128 chars');
    }
  }
  if (rec.type === 'fm:Metric') {
    const m = x?.metric;
    if (!m || typeof m.name !== 'string' || !m.name || typeof m.value !== 'number' || !Number.isFinite(m.value)) E('E_METRIC', '$.x_fm.metric', 'a Metric needs x_fm.metric {name: string, value: number, unit?: string}');
  }
  if (opts.privacy !== false) {
    const hits = collectStrings(rec).map((s) => redact(s, opts.privacyCfg || redactionConfig())).filter((r) => r.count);
    if (hits.length) E('E_PRIVACY', '$', `contains private material (${[...new Set(hits.flatMap((h) => Object.keys(h.kinds)))].join(', ')}); redact it (foreman --redact) before writing`);
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Builds a validated record from loose input. Throws ForemanError(BAD_INPUT) with all problems listed. */
export function createRecord(input, ctx) {
  const { tax } = ctx;
  const problems = [];
  const type = normalizeType(input.type);
  if (!type) throw new ForemanError('BAD_INPUT', `unknown record type "${input.type}" (use ${TYPES.map((t) => t.slice(3)).join('|')})`);
  const tags = [];
  for (const raw of input.tags || []) {
    const r = tax.resolveTag(raw);
    if (r.error) problems.push(r.error); else if (!tags.includes(r.tag)) tags.push(r.tag);
  }
  if (problems.length) throw new ForemanError('BAD_INPUT', problems.join('; '), { details: { problems } });
  const nowMs = ctx.nowMs ?? Date.now();
  const ulid = ctx.ulid || createUlidFactory();
  let rec = {
    flx: 1, kind: 'flx.record',
    id: input.id || ulid(nowMs),
    t: input.t || isoNow(new Date(nowMs)),
    type,
    title: input.title ?? '',
    body: input.body ?? '',
    author: input.author || { kind: 'human', id: 'cli' },
    status: input.status || TYPE_RULES[type].defaultStatus,
  };
  if (input.factory) rec.factory = input.factory;
  if (input.scope && Object.keys(input.scope).length) rec.scope = input.scope;
  if (tags.length) rec.tags = tags;
  if (input.severity) rec.severity = input.severity;
  if (input.links?.length) rec.links = input.links;
  if (input.evidence?.length) rec.evidence = input.evidence;
  if (input.x_fm && Object.keys(input.x_fm).length) rec.x_fm = input.x_fm;
  let redacted = 0;
  if (ctx.redact) {
    const cfg = ctx.privacyCfg || redactionConfig();
    rec = deepMapStrings(rec, (s) => { const r = redact(s, cfg); redacted += r.count; return r.text; });
  }
  const v = validateRecord(rec, { tax, privacyCfg: ctx.privacyCfg, machineIds: ctx.machineIds });
  if (!v.ok) throw new ForemanError('BAD_INPUT', v.errors.map((e) => `${e.path}: ${e.message}`).join('; '), { details: { errors: v.errors } });
  return { record: rec, warnings: v.warnings, redacted };
}

export function appendRecord(recordsDir, writer, record) {
  if (!WRITER_RE.test(writer)) throw new ForemanError('BAD_INPUT', `invalid writer "${writer}" (^[a-z][a-z0-9_.-]{0,63}$)`);
  const line = JSON.stringify(record);
  if (line.includes('\n') || Buffer.byteLength(line) > MAX_LINE) throw new ForemanError('BAD_INPUT', `record line exceeds ${MAX_LINE} bytes`);
  mkdirSync(recordsDir, { recursive: true });
  const file = join(recordsDir, `${writer}.jsonl`);
  appendFileSync(file, line + '\n', { flag: 'a' }); // one write call: O_APPEND keeps concurrent single-line appends whole
  return { file, writer };
}

/** Reads every *.jsonl in a records dir. Returns { entries, diagnostics }. */
export function readRecordsDir(dir, source = { id: 'local' }) {
  const entries = [];
  const diagnostics = [];
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return { entries, diagnostics };
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.jsonl')).sort()) {
    const writer = basename(f, '.jsonl');
    const text = readFileSync(join(dir, f), 'utf8');
    const lines = text.split('\n');
    lines.forEach((raw, i) => {
      if (!raw.trim()) return;
      let rec;
      try { rec = JSON.parse(raw); } catch (e) {
        const last = i === lines.length - 1 || (i === lines.length - 2 && !lines[lines.length - 1]);
        diagnostics.push({ level: 'warn', code: last ? 'TRUNCATED_LINE' : 'BAD_JSON', source: source.id, file: f, line: i + 1, message: `unparseable JSON line (${e.message})` });
        return;
      }
      entries.push({ rec, writer, file: f, line: i + 1, source });
    });
  }
  return { entries, diagnostics };
}

const normTitle = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Builds the index from parsed entries (SPEC/04 "Aggregation and index algorithm").
 * Returns { index, byId, chains } where byId holds the full records.
 */
export function buildIndex(entries, opts = {}) {
  const { tax } = opts;
  const diagnostics = [...(opts.diagnostics || [])];
  const D = (level, code, message, extra = {}) => diagnostics.push({ level, code, ...extra, message });
  const sorted = [...entries].sort((a, b) => cmp(String(a.rec?.id), String(b.rec?.id)) || cmp(a.source.id, b.source.id) || cmp(a.file, b.file) || a.line - b.line);
  const byId = new Map();
  const meta = new Map();
  let invalid = 0;
  for (const e of sorted) {
    const v = validateRecord(e.rec, { tax, privacyCfg: opts.privacyCfg, machineIds: opts.machineIds, privacy: opts.privacy });
    const where = { source: e.source.id, file: e.file, line: e.line, id: e.rec?.id };
    if (!v.ok) { invalid++; D('warn', 'INVALID_RECORD', v.errors.map((x) => `${x.path}: ${x.message}`).join('; '), where); continue; }
    for (const w of v.warnings) D('info', w.code, `${w.path}: ${w.message}`, where);
    const prev = byId.get(e.rec.id);
    if (prev) {
      if (stableStringify(prev) === stableStringify(e.rec)) D('info', 'DUPLICATE_ID_SAME', 'identical record seen again (ignored)', where);
      else D('error', 'ID_COLLISION', `id already used by ${meta.get(e.rec.id).source}/${meta.get(e.rec.id).file}:${meta.get(e.rec.id).line} with different content; later one ignored`, where);
      continue;
    }
    byId.set(e.rec.id, e.rec);
    meta.set(e.rec.id, { source: e.source.id, file: e.file, line: e.line, writer: e.writer, repo: e.source.repo });
  }
  const ids = [...byId.keys()].sort();
  // 1. supersedes links -> candidate edges
  const target = new Map(); // id -> target id (valid edge)
  for (const id of ids) {
    const rec = byId.get(id);
    const link = (rec.links || []).find((l) => l.rel === 'supersedes');
    if (!link) continue;
    const t = refToId(link.ref);
    if (t === id) { D('warn', 'SUPERSEDE_SELF', 'record supersedes itself (link ignored)', { id }); continue; }
    if (!byId.has(t)) { D('warn', 'DANGLING_SUPERSEDES', `supersedes unknown record ${t}`, { id }); continue; }
    const tgt = byId.get(t);
    if (tgt.type !== rec.type && rec.x_fm?.change !== 'retype') D('warn', 'SUPERSEDE_TYPE_MISMATCH', `${rec.type} supersedes ${tgt.type} without x_fm.change=retype`, { id });
    if (t > id) D('warn', 'SUPERSEDE_ORDER', 'superseded record has a later id (clock skew?)', { id });
    target.set(id, t);
  }
  // 2. break cycles
  for (const id of ids) {
    const seen = new Set([id]);
    let cur = id;
    while (target.has(cur)) {
      const nx = target.get(cur);
      if (seen.has(nx)) { D('error', 'SUPERSEDE_CYCLE', `supersedes cycle through ${nx}; link of ${cur} ignored`, { id: cur }); target.delete(cur); break; }
      seen.add(nx); cur = nx;
    }
  }
  // 3. successors, fork resolution (last writer wins by id)
  const successors = new Map();
  for (const [id, t] of target) { if (!successors.has(t)) successors.set(t, []); successors.get(t).push(id); }
  const supersededBy = new Map();
  const forks = [];
  for (const [t, list] of successors) {
    list.sort();
    const winner = list[list.length - 1];
    supersededBy.set(t, winner);
    if (list.length > 1) {
      const losers = list.slice(0, -1);
      forks.push({ target: t, winner, losers });
      D('warn', 'FORK', `${list.length} records supersede ${t}; ${winner} wins (highest id), losers: ${losers.join(', ')}`, { id: t });
      for (const l of losers) supersededBy.set(l, winner);
    }
  }
  // 4. chains
  const rootOf = new Map();
  const rootFor = (id) => {
    if (rootOf.has(id)) return rootOf.get(id);
    let cur = id; const path = [];
    while (target.has(cur) && !rootOf.has(cur)) { path.push(cur); cur = target.get(cur); }
    const root = rootOf.get(cur) ?? cur;
    for (const p of path) rootOf.set(p, root);
    rootOf.set(id, root);
    return root;
  };
  const chains = new Map();
  for (const id of ids) { const r = rootFor(id); if (!chains.has(r)) chains.set(r, []); chains.get(r).push(id); }
  // 5. summaries and counts
  const records = {};
  const heads = [];
  const counts = { records: ids.length, invalid, heads: 0, chains: chains.size, byType: {}, byStatus: {}, byTag: {} };
  let asOf = null;
  for (const id of ids) {
    const rec = byId.get(id);
    const m = meta.get(id);
    const head = !supersededBy.has(id);
    const eff = head ? rec.status : 'superseded';
    if (!asOf || rec.t > asOf) asOf = rec.t;
    records[id] = {
      type: rec.type, status: rec.status, effectiveStatus: eff, head, writer: m.writer, source: m.source, file: m.file, line: m.line,
      t: rec.t, title: rec.title, severity: rec.severity, factory: rec.factory, repo: rec.scope?.repo ?? m.repo, machine: rec.scope?.machine,
      tags: rec.tags || [], supersedes: target.get(id) || null, supersededBy: supersededBy.get(id) || null, chain: rootOf.get(id),
    };
    if (head) {
      heads.push(id);
      counts.heads++;
      counts.byType[rec.type] = (counts.byType[rec.type] || 0) + 1;
      counts.byStatus[rec.status] = (counts.byStatus[rec.status] || 0) + 1;
      for (const t of rec.tags || []) counts.byTag[t] = (counts.byTag[t] || 0) + 1;
    }
  }
  // 6. duplicates among heads (suggestions only; nothing is merged automatically)
  const groups = new Map();
  const prov = new Map();
  for (const id of heads) {
    const rec = byId.get(id);
    if (['fm:Operation', 'fm:Metric', 'fm:Review'].includes(rec.type)) continue;
    const key = [rec.type, normTitle(rec.title), rec.scope?.machine || '', rec.scope?.repo || '', rec.factory || ''].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
    const pk = rec.x_fm?.provenance?.key;
    if (pk) { if (!prov.has(pk)) prov.set(pk, []); prov.get(pk).push(id); }
  }
  const duplicates = [];
  for (const [key, list] of groups) if (list.length > 1) duplicates.push({ by: 'content', key: sha256(key).slice(0, 12), ids: list });
  for (const [key, list] of prov) if (list.length > 1) duplicates.push({ by: 'provenance', key, ids: list });
  for (const d of duplicates) D('info', 'DUPLICATE_CONTENT', `${d.ids.length} head records look identical (${d.by}); supersede or reject all but one`, { id: d.ids[0] });
  const level = { error: 0, warn: 1, info: 2 };
  diagnostics.sort((a, b) => level[a.level] - level[b.level] || cmp(a.code, b.code) || cmp(String(a.id), String(b.id)));
  const index = {
    flx: 1, kind: 'fm.index', version: 1, asOf,
    counts, heads: heads.sort(), forks, duplicates,
    chains: Object.fromEntries([...chains].sort(([a], [b]) => cmp(a, b)).map(([r, l]) => [r, l])),
    diagnostics, records,
  };
  return { index, byId, meta };
}

export function writeIndex(file, index) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(index, null, 2) + '\n');
  return file;
}

/** Records of one chain ordered by time then id (for timelines). */
export function chainTimeline(index, byId, root) {
  return (index.chains[root] || []).map((id) => byId.get(id)).sort((a, b) => cmp(a.t, b.t) || cmp(a.id, b.id));
}

/** Resolves a full ULID or unique prefix (>= 6 chars) to an id present in the index. */
export function resolveId(index, token) {
  const t = String(token || '').toUpperCase().replace(/^RECORD:/, '');
  if (!/^[0-9A-HJKMNP-TV-Z]{6,26}$/.test(t)) throw new ForemanError('BAD_INPUT', `"${token}" is not a record id or id prefix (>= 6 chars)`);
  if (index.records[t]) return t;
  const hits = Object.keys(index.records).filter((k) => k.startsWith(t));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) throw new ForemanError('BAD_INPUT', `ambiguous id prefix ${t} (${hits.length} matches)`, { details: { matches: hits.slice(0, 10) } });
  throw new ForemanError('NOT_FOUND', `no record ${t}`, { next: ['foreman list --json'] });
}

/**
 * Derives the next record in a chain from `base` (a head). patch may set title/body/tags/severity/scope/status/links/evidence/x_fm.
 * Enforces head-only superseding, the transition table and persona authority.
 */
export function deriveRecord(index, byId, baseId, patch, ctx) {
  const base = byId.get(baseId);
  const meta = index.records[baseId];
  if (!meta.head) throw new ForemanError('NOT_HEAD', `${baseId} is already superseded by ${meta.supersededBy}`, { next: [`foreman supersede ${meta.supersededBy} ...`] });
  const status = patch.status || base.status;
  const persona = ctx.author?.persona;
  const tr = checkTransition({ type: base.type, from: base.status, to: status, persona });
  if (!tr.ok) throw new ForemanError(tr.code === 'NOT_AUTHORIZED' ? 'NOT_AUTHORIZED' : 'BAD_TRANSITION', tr.message);
  const links = [...(base.links || []).filter((l) => l.rel !== 'supersedes'), ...(patch.links || []), { rel: 'supersedes', ref: recordRef(baseId) }];
  const x = { ...(base.x_fm || {}), ...(patch.x_fm || {}), change: patch.change || (status !== base.status ? 'transition' : 'revision') };
  if (patch.reason) x.reason = patch.reason; else delete x.reason;
  if (x.change === 'transition') x.transition = { from: base.status, to: status }; else delete x.transition;
  return createRecord({
    type: base.type, title: patch.title ?? base.title, body: patch.body ?? base.body, author: ctx.author, status,
    factory: patch.factory ?? base.factory, scope: patch.scope ?? base.scope, severity: patch.severity ?? base.severity,
    tags: patch.tags ?? base.tags, links, evidence: [...new Set([...(base.evidence || []), ...(patch.evidence || [])])], x_fm: x,
  }, ctx);
}

/** Register layout and source discovery. */
export function loadSources({ registerDir, recordsDir, extra = [] }) {
  const sources = [{ id: 'central', dir: recordsDir || join(registerDir, 'records'), repo: undefined }];
  for (const name of ['sources.json', 'sources.local.json']) {
    const f = join(registerDir, name);
    if (!existsSync(f)) continue;
    try {
      for (const s of JSON.parse(readFileSync(f, 'utf8')).sources || []) sources.push({ id: s.id, dir: join(registerDir, s.path), repo: s.repo });
    } catch (e) { throw new ForemanError('BAD_INPUT', `${f}: ${e.message}`); }
  }
  for (const e of extra) {
    const [id, ...rest] = e.includes('=') ? e.split('=') : [basename(dirname(e)) || 'extra', e];
    sources.push({ id: id.replace(/[^a-z0-9_.-]/gi, '-').toLowerCase() || 'extra', dir: rest.join('='), repo: undefined });
  }
  return sources;
}

export function loadRegister(cfg, opts = {}) {
  const sources = loadSources(cfg);
  const entries = [];
  const diagnostics = [];
  for (const s of sources) {
    const r = readRecordsDir(s.dir, s);
    entries.push(...r.entries);
    diagnostics.push(...r.diagnostics);
  }
  const built = buildIndex(entries, { ...opts, diagnostics });
  built.index.sources = sources.map((s) => ({ id: s.id, repo: s.repo ?? null, records: entries.filter((e) => e.source.id === s.id).length }));
  return { ...built, sources };
}
