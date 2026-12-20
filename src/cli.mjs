// foreman CLI: every command returns {ok,data,error,next}; exit 0 ok, 1 failed, 2 bad input, 3 not found, 4 conflict.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { loadTaxonomy, ROOT } from './taxonomy.mjs';
import { loadPersonas, loadMachines, machineIds } from './catalog.mjs';
import { ForemanError, EXIT } from './errors.mjs';
import { TYPES, STATUSES, SEVERITIES, PERSONAS, TYPE_RULES } from './lifecycle.mjs';
import { createRecord, appendRecord, loadRegister, writeIndex, resolveId, deriveRecord, validateRecord, normalizeType, refToId, recordRef, chainTimeline, WRITER_RE } from './register.mjs';
import { ingestLearnings } from './ingest/learnings.mjs';
import { computeReport, renderDigest } from './report.mjs';
import { parseWhen, redactionConfig, createUlidFactory, isoNow } from './util.mjs';

const BOOL = new Set(['json', 'dry-run', 'redact', 'all', 'help', 'check', 'yes', 'lax']);
const MULTI = new Set(['tags', 'link', 'evidence', 'source']);
const VALUE = new Set(['title', 'body', 'severity', 'scope', 'status', 'factory', 'writer', 'author', 'persona', 'data', 'reason', 'type', 'tag', 'since', 'until', 'now', 'limit', 'register', 'records-dir', 'out', 'repo', 'root', 'machine', 'per-file', 'format', 'body-file', 'stale-days', 'rate-per-hour', 'source', 'tags', 'link', 'evidence', 'recurrence-days']);

export function parseArgs(argv) {
  const flags = {}; const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (!a.startsWith('--')) { pos.push(a); continue; }
    let [k, v] = a.slice(2).split(/=(.*)/s, 2);
    if (BOOL.has(k)) { flags[k] = true; continue; }
    if (!VALUE.has(k)) throw new ForemanError('BAD_INPUT', `unknown option --${k}`, { next: ['foreman help'] });
    if (v === undefined) { v = argv[++i]; if (v === undefined) throw new ForemanError('BAD_INPUT', `--${k} needs a value`); }
    if (MULTI.has(k)) (flags[k] ||= []).push(v); else flags[k] = v;
  }
  return { flags, pos };
}

const HELP = `foreman <command> [options]   (every command accepts --json)
  record <type> --title T [--body B|--body-file F] [--tags a,b] [--severity S] [--scope repo=..,machine=..] [--factory G] [--status S] [--data JSON] [--link rel:ref] [--evidence R] [--redact]
  list [--type T] [--status S] [--tag TAG] [--factory G] [--since 7d] [--all] [--limit N]
  show <id>                     supersede <id> [--title --body --tags --severity --scope --status --reason]
  transition <id> <status> [--reason R] [--evidence R]
  ingest learnings <file.md...> [--dry-run] [--out F] [--repo owner/name] [--root DIR] [--factory G] [--per-file N] [--limit N]
  index [--out F] [--source id=dir]     report [--since 7d] [--until T] [--format md|json] [--out F]
  validate [file.jsonl...]      machinery [id] [--check]      personas [id] [--check]
common: --register DIR  --records-dir DIR  --writer NAME  --author kind:id  --persona P  --now ISO
exit codes: 0 ok, 1 failed, 2 bad input, 3 not found, 4 conflict`;

const ok = (data, next = []) => ({ ok: true, data, error: null, next });
const splitList = (arr) => (arr || []).flatMap((s) => String(s).split(',')).map((s) => s.trim()).filter(Boolean);

function ctxFrom(flags, env) {
  const tax = loadTaxonomy();
  const registerDir = resolve(flags.register || env.FOREMAN_REGISTER || join(ROOT, 'register'));
  const recordsDir = flags['records-dir'] ? resolve(flags['records-dir']) : undefined;
  const nowMs = flags.now ? Date.parse(flags.now) : Date.now();
  if (Number.isNaN(nowMs)) throw new ForemanError('BAD_INPUT', `--now: cannot parse "${flags.now}"`);
  const privacyCfg = redactionConfig(env, existsSync(join(registerDir, 'redact.local.json')) ? JSON.parse(readFileSync(join(registerDir, 'redact.local.json'), 'utf8')) : {});
  let author;
  const spec = flags.author || env.FOREMAN_AUTHOR;
  if (spec) {
    const [kind, id, persona] = spec.split(':');
    if (!kind || !id) throw new ForemanError('BAD_INPUT', '--author must be kind:id[:persona] (kind: agent|human|ide|ci|service)');
    author = { kind, id, ...(persona ? { persona } : {}) };
  } else author = { kind: 'human', id: 'cli' };
  if (flags.persona) author.persona = flags.persona;
  if (author.persona && !PERSONAS.includes(author.persona)) throw new ForemanError('BAD_INPUT', `unknown persona "${author.persona}" (${PERSONAS.join(', ')})`);
  return { tax, registerDir, recordsDir, recordsPath: recordsDir || join(registerDir, 'records'), nowMs, privacyCfg, author, machineIds: machineIds(), ulid: createUlidFactory({ now: () => nowMs }), redact: !!flags.redact };
}

const load = (c, flags = {}) => loadRegister({ registerDir: c.registerDir, recordsDir: c.recordsDir, extra: flags.source || [] }, { tax: c.tax, privacyCfg: c.privacyCfg, machineIds: c.machineIds });

function writerFor(flags, c) {
  const w = flags.writer || (c.author.persona ? `${c.author.id}-${c.author.persona}` : c.author.id);
  const s = String(w).toLowerCase().replace(/[^a-z0-9_.-]/g, '-').replace(/^[^a-z]+/, 'w-').slice(0, 64);
  if (!WRITER_RE.test(s)) throw new ForemanError('BAD_INPUT', `cannot derive a writer name from "${w}"; pass --writer`);
  return s;
}
function parseScope(s) {
  if (!s) return undefined;
  const o = {};
  for (const kv of s.split(',')) { const [k, ...v] = kv.split('='); if (!k || !v.length) throw new ForemanError('BAD_INPUT', `--scope expects key=value pairs (got "${kv}")`); o[k.trim()] = v.join('=').trim(); }
  return o;
}
function parseJson(s, what) { try { return JSON.parse(s); } catch (e) { throw new ForemanError('BAD_INPUT', `${what}: invalid JSON (${e.message})`); } }
function parseLinks(arr) {
  return (arr || []).map((l) => { const i = l.indexOf(':'); if (i < 1) throw new ForemanError('BAD_INPUT', `--link expects rel:ref (got "${l}")`); const ref = l.slice(i + 1); return { rel: l.slice(0, i), ref: /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(ref) ? recordRef(ref) : ref }; });
}
const bodyFrom = (flags) => (flags['body-file'] ? readFileSync(flags['body-file'], 'utf8') : flags.body);
const summary = (id, m) => ({ id, type: m.type, status: m.effectiveStatus, severity: m.severity ?? null, title: m.title, factory: m.factory ?? null, t: m.t, tags: m.tags, head: m.head });

const COMMANDS = {
  record(pos, flags, c) {
    const type = normalizeType(pos[0]);
    if (!pos[0]) throw new ForemanError('BAD_INPUT', `record needs a type (${TYPES.map((t) => t.slice(3)).join('|')})`);
    if (!type) throw new ForemanError('BAD_INPUT', `unknown record type "${pos[0]}"`);
    if (!flags.title) throw new ForemanError('BAD_INPUT', 'record needs --title');
    if (flags.severity && !SEVERITIES.includes(flags.severity)) throw new ForemanError('BAD_INPUT', `--severity must be one of ${SEVERITIES.join(', ')}`);
    const x = flags.data ? parseJson(flags.data, '--data') : {};
    if (type === 'fm:Metric' && x.value === undefined && x.metric === undefined) throw new ForemanError('BAD_INPUT', 'Metric needs --data {"metric":{"name":..,"value":..}}');
    const { record, warnings, redacted } = createRecord({ type, title: flags.title, body: bodyFrom(flags), tags: splitList(flags.tags), severity: flags.severity, scope: parseScope(flags.scope), factory: flags.factory, status: flags.status, links: parseLinks(flags.link), evidence: flags.evidence, author: c.author, x_fm: x }, c);
    const w = writerFor(flags, c);
    const r = appendRecord(c.recordsPath, w, record);
    return ok({ record, file: r.file.replace(`${ROOT}/`, ''), writer: w, warnings, redacted }, [`foreman show ${record.id} --json`, 'foreman index --json']);
  },
  list(pos, flags, c) {
    const { index } = load(c, flags);
    const since = flags.since ? parseWhen(flags.since, new Date(c.nowMs)) : null;
    const type = flags.type ? normalizeType(flags.type) : null;
    if (flags.type && !type) throw new ForemanError('BAD_INPUT', `unknown type "${flags.type}"`);
    if (flags.status && !STATUSES.includes(flags.status)) throw new ForemanError('BAD_INPUT', `unknown status "${flags.status}"`);
    let tag = null;
    if (flags.tag) { const r = c.tax.resolveTag(flags.tag); if (r.error) throw new ForemanError('BAD_INPUT', r.error); tag = r.tag; }
    const tagOk = (m) => !tag || m.tags.some((t) => t === tag || t.startsWith(`${tag}.`));
    let rows = Object.entries(index.records).filter(([, m]) => (flags.all || m.head) && (!type || m.type === type) && (!flags.status || m.effectiveStatus === flags.status) && tagOk(m) && (!flags.factory || m.factory === flags.factory) && (!since || m.t >= since));
    rows = rows.sort(([a], [b]) => (a < b ? 1 : -1)).map(([id, m]) => summary(id, m));
    const total = rows.length;
    if (flags.limit) rows = rows.slice(0, Number(flags.limit));
    return ok({ total, records: rows }, rows[0] ? [`foreman show ${rows[0].id}`] : []);
  },
  show(pos, flags, c) {
    if (!pos[0]) throw new ForemanError('BAD_INPUT', 'show needs an id');
    const { index, byId } = load(c, flags);
    const id = resolveId(index, pos[0]);
    const m = index.records[id];
    const chain = chainTimeline(index, byId, m.chain).map((r) => ({ id: r.id, t: r.t, status: r.status, change: r.x_fm?.change ?? 'create', reason: r.x_fm?.reason }));
    const next = m.head ? [`foreman transition ${id} <status>`, `foreman supersede ${id} --body ...`] : [`foreman show ${m.supersededBy}`];
    return ok({ record: byId.get(id), effectiveStatus: m.effectiveStatus, head: m.head, supersededBy: m.supersededBy, chain }, next);
  },
  supersede(pos, flags, c) { return derive(pos, flags, c, null); },
  transition(pos, flags, c) {
    if (!pos[1]) throw new ForemanError('BAD_INPUT', `transition needs <id> <status> (${STATUSES.filter((s) => s !== 'superseded').join('|')})`);
    return derive([pos[0]], flags, c, pos[1]);
  },
  ingest(pos, flags, c) {
    if (pos[0] !== 'learnings') throw new ForemanError('BAD_INPUT', 'usage: foreman ingest learnings <file.md...>');
    const files = pos.slice(1);
    if (!files.length) throw new ForemanError('BAD_INPUT', 'ingest learnings needs at least one markdown file');
    const inputs = files.map((f) => { if (!existsSync(f)) throw new ForemanError('NOT_FOUND', `no such file ${f}`); return { path: resolve(f), text: readFileSync(f, 'utf8') }; });
    const existing = new Set();
    if (!flags['dry-run'] && !flags.out) for (const r of load(c, flags).byId.values()) if (r.x_fm?.provenance?.key) existing.add(r.x_fm.provenance.key);
    const res = ingestLearnings(inputs, { tax: c.tax, repo: flags.repo, root: flags.root ? resolve(flags.root) : undefined, factory: flags.factory, machine: flags.machine, perFile: flags['per-file'] ? Number(flags['per-file']) : undefined, limit: flags.limit ? Number(flags.limit) : undefined, now: c.nowMs, existingKeys: existing, privacyCfg: c.privacyCfg });
    let wrote = null;
    const jsonl = res.records.map((r) => JSON.stringify(r)).join('\n') + (res.records.length ? '\n' : '');
    if (flags.out) { mkdirSync(dirname(resolve(flags.out)), { recursive: true }); writeFileSync(resolve(flags.out), jsonl); wrote = flags.out; }
    else if (!flags['dry-run']) { for (const r of res.records) appendRecord(c.recordsPath, 'ingest', r); wrote = join(c.recordsPath, 'ingest.jsonl').replace(`${ROOT}/`, ''); }
    return ok({ dryRun: !!flags['dry-run'], wrote, stats: res.stats, warnings: res.warnings, skipped: res.skipped, records: flags['dry-run'] || flags.out ? res.records : res.records.map((r) => ({ id: r.id, type: r.type, title: r.title })) }, wrote ? ['foreman index --json', 'foreman list --status proposed --json'] : ['re-run without --dry-run to write']);
  },
  index(pos, flags, c) {
    const { index } = load(c, flags);
    const out = resolve(flags.out || join(c.registerDir, 'index.json'));
    writeIndex(out, index);
    const errors = index.diagnostics.filter((d) => d.level === 'error').length;
    return ok({ file: out.replace(`${ROOT}/`, ''), asOf: index.asOf, counts: index.counts, sources: index.sources, errors, warnings: index.diagnostics.filter((d) => d.level === 'warn').length }, ['foreman report --since 7d']);
  },
  report(pos, flags, c) {
    const { index, byId } = load(c, flags);
    const now = new Date(c.nowMs);
    const rep = computeReport(index, byId, { now, since: flags.since ? parseWhen(flags.since, now) : undefined, until: flags.until ? parseWhen(flags.until, now) : undefined, staleDays: flags['stale-days'] ? Number(flags['stale-days']) : undefined, recurrenceDays: flags['recurrence-days'] ? Number(flags['recurrence-days']) : undefined, ratePerHour: flags['rate-per-hour'] ? Number(flags['rate-per-hour']) : undefined });
    const format = flags.format || 'md';
    if (!['md', 'json'].includes(format)) throw new ForemanError('BAD_INPUT', '--format must be md or json');
    const markdown = renderDigest(rep);
    if (flags.out) { mkdirSync(dirname(resolve(flags.out)), { recursive: true }); writeFileSync(resolve(flags.out), format === 'md' ? markdown : JSON.stringify(rep, null, 2) + '\n'); }
    return { ...ok({ report: rep, markdown, wrote: flags.out || null }), _text: format === 'md' ? markdown : JSON.stringify(rep, null, 2) };
  },
  validate(pos, flags, c) {
    const files = pos.length ? pos : [];
    const results = []; let bad = 0;
    const dirs = files.length ? files : [c.recordsPath];
    for (const f of dirs) {
      if (!existsSync(f)) throw new ForemanError('NOT_FOUND', `no such file or directory ${f}`);
      const isFile = f.endsWith('.jsonl');
      const texts = isFile ? [[f, readFileSync(f, 'utf8')]] : loadDirTexts(f);
      for (const [name, text] of texts) text.split('\n').forEach((raw, i) => {
        if (!raw.trim()) return;
        let rec; try { rec = JSON.parse(raw); } catch (e) { bad++; results.push({ file: name, line: i + 1, errors: [{ code: 'BAD_JSON', message: e.message }] }); return; }
        const v = validateRecord(rec, { tax: c.tax, privacyCfg: c.privacyCfg, machineIds: c.machineIds });
        if (!v.ok) { bad++; results.push({ file: name, line: i + 1, id: rec.id, errors: v.errors }); }
      });
    }
    if (bad) throw new ForemanError('VALIDATION_FAILED', `${bad} invalid record line(s)`, { details: { problems: results.slice(0, 50) }, exit: 1 });
    return ok({ files: dirs.length, invalid: 0 });
  },
  machinery(pos, flags) {
    const r = loadMachines();
    if (flags.check && r.problems.length) throw new ForemanError('VALIDATION_FAILED', `${r.problems.length} problem(s) in the machinery catalog`, { details: { problems: r.problems }, exit: 1 });
    if (pos[0]) { const m = r.items.find((x) => x.id === pos[0]); if (!m) throw new ForemanError('NOT_FOUND', `no machine "${pos[0]}"`, { next: ['foreman machinery --json'] }); return ok({ machine: m }); }
    return ok({ count: r.items.length, machines: r.items.map((m) => ({ id: m.id, class: m.class, role: m.role, status: m.status, repo: m.repo.url, owner: m.owners.primary })), problems: r.problems });
  },
  personas(pos, flags) {
    const r = loadPersonas();
    if (flags.check && r.problems.length) throw new ForemanError('VALIDATION_FAILED', `${r.problems.length} problem(s) in personas`, { details: { problems: r.problems }, exit: 1 });
    if (pos[0]) { const p = r.items.find((x) => x.id === pos[0]); if (!p) throw new ForemanError('NOT_FOUND', `no persona "${pos[0]}"`, { next: ['foreman personas --json'] }); return ok({ persona: p }); }
    return ok({ count: r.items.length, personas: r.items.map((p) => ({ id: p.id, name: p.name, summary: p.summary, writes: p.writes.map((w) => w.type) })), problems: r.problems });
  },
};

import { readdirSync } from 'node:fs';
function loadDirTexts(dir) { return readdirSync(dir).filter((n) => n.endsWith('.jsonl')).sort().map((n) => [n, readFileSync(join(dir, n), 'utf8')]); }

function derive(pos, flags, c, status) {
  if (!pos[0]) throw new ForemanError('BAD_INPUT', 'needs a record id');
  const { index, byId } = load(c, flags);
  const id = resolveId(index, pos[0]);
  if (flags.severity && !SEVERITIES.includes(flags.severity)) throw new ForemanError('BAD_INPUT', `--severity must be one of ${SEVERITIES.join(', ')}`);
  const st = status || flags.status;
  if (st && !STATUSES.includes(st)) throw new ForemanError('BAD_INPUT', `unknown status "${st}"`);
  if (!status && !flags.title && !flags.body && !flags['body-file'] && !flags.tags && !flags.severity && !flags.scope && !flags.status && !flags.data && !flags.evidence && !flags.link) throw new ForemanError('BAD_INPUT', 'supersede needs at least one change (--title, --body, --tags, --severity, --scope, --status, ...)');
  const patch = { title: flags.title, body: bodyFrom(flags), tags: flags.tags ? splitList(flags.tags) : undefined, severity: flags.severity, scope: flags.scope ? { ...(byId.get(id).scope || {}), ...parseScope(flags.scope) } : undefined, status: st, reason: flags.reason, evidence: flags.evidence, links: parseLinks(flags.link), x_fm: flags.data ? parseJson(flags.data, '--data') : undefined };
  const { record, warnings } = deriveRecord(index, byId, id, patch, c);
  const w = writerFor(flags, c);
  const r = appendRecord(c.recordsPath, w, record);
  return ok({ record, supersedes: id, file: r.file.replace(`${ROOT}/`, ''), writer: w, warnings }, [`foreman show ${record.id} --json`]);
}

function renderText(cmd, env) {
  const d = env.data;
  const row = (r) => `${r.id.slice(0, 10)}  ${r.type.slice(3).padEnd(11)} ${r.status.padEnd(11)} ${(r.severity || '-').padEnd(8)} ${r.title}`;
  switch (cmd) {
    case 'list': return [...d.records.map(row), `${d.records.length}/${d.total} record(s)`].join('\n');
    case 'show': { const r = d.record; return [`${r.id}  ${r.type}  ${d.effectiveStatus}${d.head ? '' : ` (superseded by ${d.supersededBy})`}`, r.title, '', r.body || '', '', `tags: ${(r.tags || []).join(', ')}`, `chain: ${d.chain.map((x) => `${x.id.slice(0, 8)}:${x.status}`).join(' -> ')}`].join('\n'); }
    case 'record': case 'supersede': case 'transition': return `wrote ${d.record.id} (${d.record.type}, ${d.record.status}) to ${d.file}`;
    case 'ingest': return `${d.dryRun ? 'dry run: ' : ''}${d.stats.records} record(s) from ${d.stats.files} file(s) (${d.stats.pitfalls} pitfalls, ${d.stats.learnings} learnings, ${d.stats.skipped} skipped, ${d.stats.redactions} redactions)${d.wrote ? ` -> ${d.wrote}` : ''}${d.warnings.length ? `\nwarnings: ${d.warnings.map((w) => w.code).join(', ')}` : ''}`;
    case 'index': return `index: ${d.counts.records} records, ${d.counts.heads} current, ${d.counts.chains} chains; ${d.errors} errors, ${d.warnings} warnings -> ${d.file}`;
    case 'validate': return `ok: ${d.files} source(s), no invalid records`;
    case 'machinery': return d.machines ? d.machines.map((m) => `${m.id.padEnd(28)} ${m.class.padEnd(8)} ${m.status.padEnd(10)} ${m.owner}`).join('\n') : JSON.stringify(d.machine, null, 2);
    case 'personas': return d.personas ? d.personas.map((p) => `${p.id.padEnd(10)} ${p.summary}`).join('\n') : JSON.stringify(d.persona, null, 2);
    default: return JSON.stringify(d, null, 2);
  }
}

export function run(argv, { env = process.env, out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s) } = {}) {
  let json = argv.includes('--json');
  let cmd = null;
  try {
    const { flags, pos } = parseArgs(argv);
    json = !!flags.json;
    cmd = pos.shift();
    if (!cmd || cmd === 'help' || flags.help) { out(HELP + '\n'); return EXIT.OK; }
    if (!COMMANDS[cmd]) throw new ForemanError('BAD_INPUT', `unknown command "${cmd}"`, { next: ['foreman help'] });
    const c = ctxFrom(flags, env);
    const res = COMMANDS[cmd](pos, flags, c);
    const text = res._text; delete res._text;
    if (json) out(JSON.stringify(res, null, 2) + '\n'); else out((text ?? renderText(cmd, res)) + '\n');
    return EXIT.OK;
  } catch (e) {
    const fe = e instanceof ForemanError ? e : new ForemanError('FAILED', e?.message || String(e), { exit: 1 });
    const env2 = { ok: false, data: null, error: { code: fe.code, message: fe.message, ...(fe.details ? { details: fe.details } : {}) }, next: fe.next };
    if (json) out(JSON.stringify(env2, null, 2) + '\n'); else err(`foreman: ${fe.code}: ${fe.message}\n${fe.next.map((n) => `  next: ${n}\n`).join('')}`);
    return fe.exit;
  }
}
