#!/usr/bin/env node
// Checks that every relative markdown link in README.md and docs/ resolves to an existing file.
// Usage: node tools/check-links.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d, out = []) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const files = [join(ROOT, 'README.md'), ...walk(join(ROOT, 'docs')).filter((f) => f.endsWith('.md'))];
let bad = 0, n = 0;
for (const f of files) {
  const text = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const href = m[1];
    if (/^(https?:|mailto:|#)/.test(href)) continue;
    n++;
    const target = resolve(dirname(f), decodeURIComponent(href.split('#')[0]));
    if (!existsSync(target)) { bad++; console.log(`${relative(ROOT, f)}: broken link ${href}`); }
  }
}
console.log(`check-links: ${n} relative links in ${files.length} files, ${bad} broken`);
process.exit(bad ? 1 : 0);
