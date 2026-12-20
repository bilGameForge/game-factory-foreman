#!/usr/bin/env node
// Lint-ish repo checks; `npm run verify` runs this and then `node --test`.
import { readFileSync, readdirSync, statSync, existsSync, accessSync, constants } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { ROOT, loadPack, loadTaxonomy } from '../src/taxonomy.mjs';
import { loadPersonas, loadMachines } from '../src/catalog.mjs';
import { validateRecord } from '../src/register.mjs';
import { targets } from './render-docs.mjs';
import { check as syncCheck } from './sync-flx.mjs';

const problems = [];
const bad = (area, msg) => problems.push(`${area}: ${msg}`);
const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    if (['.git', 'node_modules', 'out', '.foreman'].includes(n)) continue;
    const p = join(d, n);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const files = walk(ROOT);
const rel = (f) => relative(ROOT, f);

// 1. JSON parses
for (const f of files.filter((x) => x.endsWith('.json'))) { try { JSON.parse(readFileSync(f, 'utf8')); } catch (e) { bad('json', `${rel(f)}: ${e.message}`); } }
for (const f of files.filter((x) => x.endsWith('.jsonl'))) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (l.trim()) try { JSON.parse(l); } catch (e) { bad('jsonl', `${rel(f)}:${i + 1}: ${e.message}`); } });

// 2. catalog
for (const p of [...loadPersonas().problems, ...loadMachines().problems]) bad('catalog', `${p.file}: ${p.message}`);
for (const [file, text] of targets()) if (!existsSync(file) || readFileSync(file, 'utf8') !== text) bad('render', `${rel(file)} is stale (npm run render)`);

// 3. vocab pack sanity
const pack = loadPack();
const local = /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/;
const known = new Set();
for (const k of ['classes', 'properties']) for (const x of pack[k]) { if (!local.test(x.id)) bad('vocab', `bad id ${x.id}`); if (known.has(x.id)) bad('vocab', `duplicate ${x.id}`); known.add(x.id); }
const concepts = new Set();
for (const s of pack.schemes) { if (known.has(s.id)) bad('vocab', `scheme id clashes: ${s.id}`); known.add(s.id); for (const c of s.concepts) { if (!local.test(c.id)) bad('vocab', `bad concept id ${c.id}`); if (concepts.has(c.id)) bad('vocab', `duplicate concept ${c.id}`); concepts.add(c.id); } }
for (const s of pack.schemes) for (const c of s.concepts) for (const b of c.broader || []) if (!concepts.has(b.replace(/^fm:/, ''))) bad('vocab', `${c.id}: unknown broader ${b}`);
for (const c of pack.classes) for (const sup of c.subClassOf || []) if (sup.startsWith('fm:') && !known.has(sup.slice(3))) bad('vocab', `${c.id}: unknown superclass ${sup}`);

// 4. repo hygiene: no private paths, hosts or secrets in published files (this script and test fixtures are exempt)
const j = (...p) => p.join('');
const LEAK = [
  [new RegExp(j('/ho', 'me/[a-z]')), 'home path'], [new RegExp(j('/Us', 'ers/[A-Za-z]')), 'home path'], [new RegExp(j('/data', 'napps')), 'scratch mount'],
  [new RegExp(`\\b(${j('om', '1')}|${j('mon', 'ster')}|${j('big', 'mac')})\\b`), 'build host'], [/\b(?:192\.168|10\.\d+)\.\d+\.\d+\b/, 'LAN address'], [/\b(?:ghp_|github_pat_|sk-[A-Za-z0-9]{20})/, 'token'],
];
const exempt = (f) => rel(f).startsWith('test/') || rel(f) === 'scripts/verify.mjs' || rel(f).startsWith('.git/');
for (const f of files.filter((x) => !exempt(x) && /\.(md|json|jsonl|mjs|txt|ya?ml)$/.test(x) || x.endsWith('foreman'))) {
  const t = readFileSync(f, 'utf8');
  for (const [re, what] of LEAK) { const m = re.exec(t); if (m) bad('leak', `${rel(f)}: ${what} "${m[0]}"`); }
}

// 5. SPEC structure and links
const spec = files.filter((f) => rel(f).startsWith('SPEC/') && f.endsWith('.md'));
const index = existsSync(join(ROOT, 'SPEC/README.md')) ? readFileSync(join(ROOT, 'SPEC/README.md'), 'utf8') : '';
if (!index) bad('spec', 'SPEC/README.md missing');
for (const f of spec) {
  const t = readFileSync(f, 'utf8');
  if (!t.startsWith('# ')) bad('spec', `${rel(f)} must start with a "# " title`);
  if (/^\d\d-/.test(f.split('/').pop()) && !index.includes(f.split('/').pop())) bad('spec', `${rel(f)} is not listed in SPEC/README.md`);
}
for (const f of files.filter((x) => x.endsWith('.md') && !x.includes('/personas/'))) {
  const t = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of t.matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    const href = m[1];
    if (/^[a-z]+:/i.test(href) || href.startsWith('mailto:')) continue;
    if (!existsSync(resolve(dirname(f), href))) bad('links', `${rel(f)}: broken link ${href}`);
  }
}

// 6. package and bin
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
if (pkg.dependencies || pkg.devDependencies) bad('package', 'must stay zero-dependency');
if (pkg.name !== 'game-factory-foreman' || pkg.type !== 'module' || pkg.bin?.foreman !== 'bin/foreman') bad('package', 'name/type/bin mismatch');
try { accessSync(join(ROOT, 'bin/foreman'), constants.X_OK); } catch { bad('package', 'bin/foreman is not executable'); }

// 7. committed example records validate
const tax = loadTaxonomy();
for (const f of files.filter((x) => rel(x).startsWith('examples/') && x.endsWith('.jsonl'))) readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
  if (!l.trim()) return;
  const v = validateRecord(JSON.parse(l), { tax });
  if (!v.ok) bad('examples', `${rel(f)}:${i + 1}: ${v.errors.map((e) => e.code).join(',')}`);
});

// 8. vendored FLX drift (tolerates an absent source)
const s = syncCheck({});
if (!s.ok) bad('vendor', `${s.message}: ${(s.problems || []).map((p) => `${p.kind} ${p.file}`).join(', ')}`);

if (problems.length) { console.error(problems.map((p) => `FAIL ${p}`).join('\n')); console.error(`verify: ${problems.length} problem(s)`); process.exit(1); }
console.log(`verify: ok (${files.length} files, ${spec.length} spec docs)`);
