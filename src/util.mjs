// Shared helpers: ULID, hashing, stable JSON, time, redaction. Zero dependencies.
import { randomBytes, createHash } from 'node:crypto';

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ULID_RE = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
export const ENTITY_ID_RE = /^[a-z][a-z0-9_.-]{0,127}$/;
export const CURIE_RE = /^[a-z][a-z0-9]{1,15}:[A-Za-z][A-Za-z0-9_.-]{0,127}$/;
export const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function encodeTime(ms) {
  if (!Number.isInteger(ms) || ms < 0 || ms > 281474976710655) throw new RangeError('ULID time out of range');
  let out = '';
  for (let i = 0; i < 10; i++) { out = B32[ms % 32] + out; ms = Math.floor(ms / 32); }
  return out;
}
export function decodeTime(id) {
  if (!ULID_RE.test(id)) throw new TypeError('not a ULID');
  let ms = 0;
  for (let i = 0; i < 10; i++) ms = ms * 32 + B32.indexOf(id[i]);
  return ms;
}

/** Monotonic ULID factory. `now` and `random` are injectable for tests. */
export function createUlidFactory({ now = () => Date.now(), random = (n) => randomBytes(n) } = {}) {
  let lastMs = -1;
  let digits = null;
  return function next(atMs) {
    const ms = atMs ?? now();
    if (ms <= lastMs && digits) {
      // same (or earlier) millisecond: keep ordering by incrementing the random part
      let i = 15;
      while (i >= 0) { if (digits[i] === 31) { digits[i] = 0; i--; } else { digits[i]++; break; } }
      if (i < 0) throw new Error('ULID random part overflow');
      return encodeTime(lastMs) + digits.map((d) => B32[d]).join('');
    }
    lastMs = ms;
    digits = Array.from(random(16), (b) => b & 31);
    return encodeTime(ms) + digits.map((d) => B32[d]).join('');
  };
}
const defaultFactory = createUlidFactory();
export const ulid = (atMs) => defaultFactory(atMs);

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

export function stableStringify(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
}

export const isoNow = (d = new Date()) => d.toISOString();
export function isIsoZ(s) { return typeof s === 'string' && ISO_RE.test(s) && !Number.isNaN(Date.parse(s)); }

/** `7d`, `36h`, `90m`, a date, or an ISO instant -> ISO string relative to `now`. */
export function parseWhen(spec, now = new Date()) {
  if (spec === undefined || spec === null || spec === '') return null;
  const m = /^(\d+)([dhmw])$/.exec(String(spec));
  if (m) {
    const unit = { m: 60e3, h: 3600e3, d: 86400e3, w: 7 * 86400e3 }[m[2]];
    return new Date(now.getTime() - Number(m[1]) * unit).toISOString();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(spec)) return new Date(spec + 'T00:00:00.000Z').toISOString();
  const t = Date.parse(spec);
  if (Number.isNaN(t)) throw new RangeError(`cannot parse time "${spec}" (use 7d, 36h, YYYY-MM-DD or ISO-8601)`);
  return new Date(t).toISOString();
}

// ---------------------------------------------------------------------------------------------
// Privacy: no secrets, no PII, no private paths or build-host names in the register.
// Site-specific names (build hosts, scratch mounts) come from env or an untracked local file so
// they never need to be written into this repository.
// ---------------------------------------------------------------------------------------------
const RULES = [
  ['secret', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '<secret>'],
  ['secret', /\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{20,}\b/g, '<secret>'],
  ['secret', /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '<secret>'],
  ['secret', /\bsk-[A-Za-z0-9_-]{20,}\b/g, '<secret>'],
  ['secret', /\bAIza[0-9A-Za-z_-]{30,}\b/g, '<secret>'],
  ['secret', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, '<secret>'],
  ['secret', /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g, 'Bearer <secret>'],
  ['secret', /\b((?:api[_-]?key|token|secret|passw(?:or)?d)\s*[:=]\s*)(?!<)["']?[A-Za-z0-9._~+/=-]{8,}["']?/gi, '$1<secret>'],
  ['email', /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g, (m) => (m.startsWith('git@') ? m : '<email>')],
  ['host', /\b(?!git@)[A-Za-z_][A-Za-z0-9_-]*@[A-Za-z0-9][A-Za-z0-9-]*\b(?!\.)/g, '<user>@<host>'],
  ['path', /\/home\/[^/\s`'"),;:]+/g, '~'],
  ['path', /\/Users\/[^/\s`'"),;:]+/g, '~'],
  ['path', /[A-Za-z]:\\Users\\[^\\\s`'"),;:]+/g, '~'],
  ['ip', /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.(?:\d{1,3}|x)\b/g, '<lan-ip>'],
  ['host', /\b[a-z0-9][a-z0-9-]*\.local\b/gi, '<host>'],
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function redactionConfig(env = process.env, extra = {}) {
  const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    hosts: [...list(env.FOREMAN_REDACT_HOSTS), ...(extra.hosts || [])],
    paths: [...list(env.FOREMAN_REDACT_PATHS), ...(extra.paths || [])],
  };
}

/** Returns { text, count, kinds } with private material replaced by placeholders. Idempotent. */
export function redact(input, cfg = redactionConfig()) {
  let text = String(input ?? '');
  let count = 0;
  const kinds = {};
  const bump = (kind, n) => { if (n) { count += n; kinds[kind] = (kinds[kind] || 0) + n; } };
  const apply = (kind, re, rep) => {
    let n = 0;
    text = text.replace(re, (...a) => {
      const m = a[0];
      const out = typeof rep === 'function' ? rep(m) : m.replace(new RegExp(re.source, re.flags.replace('g', '')), rep);
      if (out !== m) n++;
      return out;
    });
    bump(kind, n);
  };
  for (const [kind, re, rep] of RULES) apply(kind, re, rep);
  for (const p of cfg.paths) apply('path', new RegExp(esc(p.replace(/\/+$/, '')) + '(?=[/\\s`\'"),;:]|$)', 'g'), '<scratch>');
  for (const h of cfg.hosts) apply('host', new RegExp('\\b' + esc(h) + '\\b', 'gi'), '<build-host>');
  return { text, count, kinds };
}
export const hasPrivate = (s, cfg) => redact(s, cfg).count > 0;

export function deepMapStrings(v, fn) {
  if (typeof v === 'string') return fn(v);
  if (Array.isArray(v)) return v.map((x) => deepMapStrings(x, fn));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepMapStrings(x, fn)]));
  return v;
}
export function collectStrings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => collectStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => collectStrings(x, out));
  return out;
}

export const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** Nearest-rank percentile (p in 0..100). */
export const percentile = (xs, p) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)];
};
export const round1 = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
