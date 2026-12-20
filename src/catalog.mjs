// Loads and checks personas and the machinery catalog.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { validateSchema } from './schema.mjs';
import { ROOT } from './taxonomy.mjs';
import { AUTHORITY, PERSONAS } from './lifecycle.mjs';
import { redact } from './util.mjs';

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

function loadDir(dir, suffix, schemaFile) {
  const schema = readJson(join(ROOT, 'schemas', schemaFile));
  const items = [];
  const problems = [];
  if (!existsSync(dir)) return { items, problems };
  for (const f of readdirSync(dir).filter((n) => n.endsWith(suffix)).sort()) {
    let doc;
    try { doc = readJson(join(dir, f)); } catch (e) { problems.push({ file: f, message: `invalid JSON: ${e.message}` }); continue; }
    for (const m of validateSchema(schema, doc)) problems.push({ file: f, message: m });
    if (f.slice(0, -suffix.length) !== doc.id) problems.push({ file: f, message: `file name must be <id>${suffix} (id is "${doc.id}")` });
    const leak = redact(JSON.stringify(doc));
    if (leak.count) problems.push({ file: f, message: `contains private material (${Object.keys(leak.kinds).join(', ')})` });
    items.push(doc);
  }
  return { items, problems };
}

export function loadPersonas(root = ROOT) {
  const r = loadDir(join(root, 'personas'), '.persona.json', 'fm.persona.v1.json');
  for (const p of r.items) {
    const want = [...(AUTHORITY[p.id] || [])].sort().join(',');
    const have = [...(p.authority?.transitions || [])].sort().join(',');
    if (want !== have) r.problems.push({ file: `${p.id}.persona.json`, message: 'authority.transitions differ from src/lifecycle.mjs AUTHORITY' });
  }
  for (const id of PERSONAS) if (!r.items.some((p) => p.id === id)) r.problems.push({ file: `${id}.persona.json`, message: 'missing persona' });
  return r;
}

export function loadMachines(root = ROOT) {
  const r = loadDir(join(root, 'machinery'), '.machine.json', 'fm.machine.v1.json');
  const ids = new Set(r.items.map((m) => m.id));
  for (const m of r.items) {
    for (const d of m.dependsOn || []) if (!ids.has(d)) r.problems.push({ file: `${m.id}.machine.json`, message: `dependsOn unknown machine "${d}"` });
    if ((m.dependsOn || []).includes(m.id)) r.problems.push({ file: `${m.id}.machine.json`, message: 'depends on itself' });
  }
  return r;
}

export const machineIds = (root = ROOT) => new Set(loadMachines(root).items.map((m) => m.id));
