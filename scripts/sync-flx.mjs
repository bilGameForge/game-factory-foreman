#!/usr/bin/env node
// Copies the canonical FLX schemas and validator from ../game-factory-lines into vendor/flx, and checks for drift.
//   node scripts/sync-flx.mjs [--from DIR] [--json]           copy + write vendor/flx/MANIFEST.json
//   node scripts/sync-flx.mjs --check [--from DIR] [--strict]  drift check (exit 1 on drift, 0 when source is absent)
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const VENDOR = join(ROOT, 'vendor', 'flx');
export const DEFAULT_FROM = resolve(ROOT, '..', 'game-factory-lines');
// What is vendored: every schema, the core vocab pack, and the zero-dep helpers the validator needs.
export const INCLUDE = { dirs: [['schemas', /\.(json|jsonld)$/]], files: ['vocab/flx.vocab.json', 'vocab/gm.vocab.json', 'src/schema.mjs', 'src/ulid.mjs', 'src/semver.mjs', 'src/vocab.mjs'] };

const sha = (b) => createHash('sha256').update(b).digest('hex');

export function listSource(from) {
  const out = [];
  for (const [dir, re] of INCLUDE.dirs) {
    const d = join(from, dir);
    if (existsSync(d)) for (const f of readdirSync(d).sort()) if (re.test(f)) out.push(`${dir}/${f}`);
  }
  for (const f of INCLUDE.files) if (existsSync(join(from, f))) out.push(f);
  return out;
}
const hashTree = (base, files) => Object.fromEntries(files.map((f) => [f, sha(readFileSync(join(base, f)))]));

export function sync({ from = DEFAULT_FROM, vendor = VENDOR } = {}) {
  if (!existsSync(from)) return { ok: false, code: 'NOT_FOUND', exit: 3, message: `source not found: ${relative(ROOT, from) || from}` };
  const files = listSource(from);
  if (!files.length) return { ok: false, code: 'NOT_FOUND', exit: 3, message: 'source has none of the expected FLX files (schemas/, vocab/flx.vocab.json, src/)' };
  for (const f of files) { mkdirSync(dirname(join(vendor, f)), { recursive: true }); writeFileSync(join(vendor, f), readFileSync(join(from, f))); }
  let commit = null;
  try { commit = execFileSync('git', ['-C', from, 'rev-parse', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* source may be uncommitted */ }
  const manifest = { source: 'game-factory-lines', commit, files: hashTree(vendor, files) };
  writeFileSync(join(vendor, 'MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n');
  return { ok: true, exit: 0, copied: files.length, commit };
}

export function check({ from = DEFAULT_FROM, vendor = VENDOR, strict = false } = {}) {
  const mf = join(vendor, 'MANIFEST.json');
  if (!existsSync(mf)) return strict ? { ok: false, exit: 1, code: 'NOT_SYNCED', message: 'vendor/flx/MANIFEST.json missing; run scripts/sync-flx.mjs' } : { ok: true, exit: 0, synced: false, note: 'not synced yet (using the local record-shape check); see SPEC/11-roadmap.md P1' };
  const manifest = JSON.parse(readFileSync(mf, 'utf8'));
  const problems = [];
  for (const [f, h] of Object.entries(manifest.files)) {
    const p = join(vendor, f);
    if (!existsSync(p)) problems.push({ file: f, kind: 'missing-local' });
    else if (sha(readFileSync(p)) !== h) problems.push({ file: f, kind: 'modified-local' });
  }
  let sourceChecked = false;
  if (existsSync(from)) {
    sourceChecked = true;
    const files = listSource(from);
    const src = hashTree(from, files);
    for (const f of files) { if (!(f in manifest.files)) problems.push({ file: f, kind: 'new-in-source' }); else if (src[f] !== manifest.files[f]) problems.push({ file: f, kind: 'changed-in-source' }); }
    for (const f of Object.keys(manifest.files)) if (!(f in src)) problems.push({ file: f, kind: 'removed-in-source' });
  }
  return problems.length ? { ok: false, exit: 1, code: 'DRIFT', message: `${problems.length} file(s) drifted`, problems, sourceChecked } : { ok: true, exit: 0, synced: true, sourceChecked, files: Object.keys(manifest.files).length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const get = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const from = get('--from') ? resolve(get('--from')) : DEFAULT_FROM;
  const r = a.includes('--check') ? check({ from, strict: a.includes('--strict') }) : sync({ from });
  const env = { ok: r.ok, data: r.ok ? r : null, error: r.ok ? null : { code: r.code, message: r.message, details: r.problems }, next: r.ok ? [] : ['node scripts/sync-flx.mjs'] };
  if (a.includes('--json')) console.log(JSON.stringify(env, null, 2));
  else console.log(r.ok ? `sync-flx: ok ${JSON.stringify({ ...r, ok: undefined, exit: undefined })}` : `sync-flx: ${r.code}: ${r.message}${(r.problems || []).map((p) => `\n  ${p.kind}: ${p.file}`).join('')}`);
  process.exitCode = r.exit;
}
