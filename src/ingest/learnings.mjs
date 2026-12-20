// Markdown (docs/LEARNINGS*.md) -> draft fm:Pitfall / fm:Learning records. Deterministic; see SPEC/07.
import { basename } from 'node:path';
import { sha256, createUlidFactory, isoNow, redact, redactionConfig, deepMapStrings } from '../util.mjs';
import { validateRecord } from '../register.mjs';

export const PARSER = 'learnings/1';
const SKIP_HEADINGS = /^(see also|sources?|contents|table of contents|references|format|changelog|license|index)$/i;
const FORM_A_LABEL = /^\*\*(what happened|why|fix(?: \/ rule)?|rule|symptom|cause|resolution)\b/i;
const MAX_BODY = 4000;

export const slug = (s) => String(s).toLowerCase().replace(/`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'section';
const stripNum = (s) => s.replace(/^\s*\d+[.)]\s+/, '').trim();
const plain = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();

/** Parses markdown into { title, sections[] }. Each section: { path[], level, line, bullets[], paragraphs[] }. */
export function parseMarkdown(markdown) {
  let text = String(markdown ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  text = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  let lines = text.split('\n');
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    if (end > 0) lines = lines.map((l, i) => (i <= end ? '' : l));
  }
  const warnings = [];
  let title = null;
  const sections = [];
  let h2 = null; let h3 = null;
  let cur = null;
  let bullet = null;
  let fence = null;
  let lastBlank = true;
  const open = (path, level, line) => { cur = { path, level, line, bullets: [], paragraphs: [] }; sections.push(cur); bullet = null; };
  const heading = (level, raw, line) => {
    const t = raw.replace(/\s+#+\s*$/, '').trim();
    if (level === 1) { if (!title) title = plain(t); h2 = null; h3 = null; open([plain(t)], 1, line); }
    else if (level === 2) { h2 = stripNum(plain(t)); h3 = null; open([h2], 2, line); }
    else if (level === 3) { h3 = stripNum(plain(t)); open(h2 ? [h2, h3] : [h3], 3, line); }
    else { const p = `**${plain(t)}**`; if (bullet) bullet.lines.push(p); else if (cur) cur.paragraphs.push({ line, text: p }); }
  };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/\t/g, '    ');
    const ln = i + 1;
    const fm = /^\s*(`{3,}|~{3,})/.exec(raw);
    if (fence) {
      if (fm && fm[1][0] === fence[0] && fm[1].length >= fence.length && raw.trim() === fm[1]) fence = null;
      if (bullet) bullet.lines.push(raw); else if (cur) cur.paragraphs.push({ line: ln, text: raw });
      continue;
    }
    if (fm) {
      fence = fm[1];
      if (bullet) bullet.lines.push(raw); else if (cur) cur.paragraphs.push({ line: ln, text: raw });
      continue;
    }
    const atx = /^(#{1,6})\s+(.+?)\s*$/.exec(raw);
    if (atx && !/^\s{4,}/.test(raw)) { heading(atx[1].length, atx[2], ln); lastBlank = false; continue; }
    const next = lines[i + 1];
    if (raw.trim() && !/^\s*([-*+]|\d+[.)])\s/.test(raw) && next !== undefined && /^(=+|-{3,})\s*$/.test(next) && !/^\s/.test(raw) && (lastBlank || !bullet)) {
      heading(/^=/.test(next) ? 1 : 2, raw, ln); i++; lastBlank = false; continue;
    }
    if (!raw.trim()) { lastBlank = true; if (bullet) bullet.pendingBlank = true; continue; }
    const b = /^( {0,1})([-*+]|\d+[.)])\s+(.*)$/.exec(raw);
    if (b) {
      if (!cur) open([title || basename('root')], 1, ln);
      bullet = { line: ln, lines: [b[3]], pendingBlank: false };
      cur.bullets.push(bullet);
      lastBlank = false; continue;
    }
    if (bullet && (/^\s{2,}\S/.test(raw) || !lastBlank)) {
      bullet.lines.push(raw.replace(/^\s{2,4}/, ''));
      lastBlank = false; continue;
    }
    bullet = null;
    if (!cur) open([title || 'root'], 1, ln);
    cur.paragraphs.push({ line: ln, text: raw.trim() });
    lastBlank = false;
  }
  if (fence) warnings.push({ code: 'UNCLOSED_FENCE', message: 'unterminated code fence; rest of file treated as code' });
  for (const s of sections) s.bullets = s.bullets.map((b) => ({ line: b.line, text: b.lines.join('\n').trim() }));
  return { title, sections, warnings };
}

const isUrlOnly = (t) => /^\s*<?https?:\/\/\S+>?\s*$/.test(t);

/** Turns sections into entries: Form A (heading = one entry with labelled bullets), B (each bullet), P (paragraph). */
export function extractEntries(parsed) {
  const entries = [];
  const seen = new Map();
  for (const s of parsed.sections) {
    const name = s.path[s.path.length - 1];
    if (SKIP_HEADINGS.test(name)) continue;
    const labelled = s.bullets.filter((b) => FORM_A_LABEL.test(b.text));
    let id = slug(s.path.join(' '));
    const n = (seen.get(id) || 0) + 1; seen.set(id, n); if (n > 1) id = `${id}-${n}`;
    if (labelled.length >= 2) {
      entries.push({ form: 'A', path: s.path, section: id, line: s.line, titleText: name, body: s.bullets.map((b) => b.text).join('\n\n'), raw: s.bullets.map((b) => b.text).join('\n') });
      continue;
    }
    s.bullets.forEach((b, i) => {
      const t = b.text;
      if (plain(t).length < 20 || isUrlOnly(t)) return;
      const lead = /^\*\*(.+?)\*\*/.exec(t);
      let title = lead && plain(lead[1]).length >= 8 && plain(lead[1]).length <= 160 ? plain(lead[1]) : null;
      if (title) title = title.replace(/[.:;,\s]+$/, '');
      if (!title) {
        const first = plain(t).split(/(?<=[.!?])\s|:\s/)[0];
        title = first.length <= 100 ? first : first.slice(0, 100).replace(/\s+\S*$/, '');
        title = title.replace(/[.:;,\s]+$/, '');
      }
      entries.push({ form: 'B', path: s.path, section: id, line: b.line, titleText: title, body: t, raw: t, index: i });
    });
    if (!s.bullets.length) {
      const para = s.paragraphs.map((p) => p.text).join(' ').trim();
      if (s.level >= 2 && plain(para).length >= 60) entries.push({ form: 'P', path: s.path, section: id, line: s.paragraphs[0].line, titleText: name, body: para, raw: para });
    }
  }
  return entries;
}

const PITFALL_WORDS = /\b(fail(?:ed|s|ure|ing)?|broke|breaks?|broken|crash(?:es|ed)?|wrong|bugs?|errors?|trap|pitfall|mistakes?|regress\w*|kills?|killed|403|stall(?:s|ed)?|race|flak(?:y|e)|drift|leak\w*|blank|shimmer\w*|clipped|mush|invisible|disappear\w*|stale|swallow\w*|overflow|lost|drain\w*|filled|starved|freez\w*|froze|hid(?:e|es|den)|smear\w*|ragged|misses|missed)\b/gi;
const NEGATIVE_RULE = /\b(never|do not|don't|must not|cannot|can't|not found)\b/i;
const POSITIVE_WORDS = /\b(worked|works well|beats|paid off|is how|good first|lifted|reusable|cheap|keeps?)\b/i;
const PITFALL_HEAD = /(traps?|pitfalls?|mistakes?|gotchas?|bugs?|breaks?|failures?|what went wrong|checks agents can't do)/i;
const LEARN_HEAD = /(what worked|conventions?|workflow|rules?|best practices?|contract|process|tooling, docs|swarm)/i;

export function classify(entry) {
  let score = 0;
  const hay = `${entry.titleText}\n${entry.raw}`;
  if (entry.form === 'A' && /\*\*what happened/i.test(entry.raw)) score += 3;
  if (/\b(symptom|what happened)\b/i.test(hay)) score += 2;
  const words = new Set((hay.match(PITFALL_WORDS) || []).map((w) => w.toLowerCase()));
  score += Math.min(2, words.size);
  if (NEGATIVE_RULE.test(hay)) score += 1;
  if (POSITIVE_WORDS.test(hay)) score -= 1;
  const head = entry.path.join(' ');
  if (PITFALL_HEAD.test(head)) score += 2;
  if (LEARN_HEAD.test(head)) score -= 2;
  return { type: score >= 2 ? 'fm:Pitfall' : 'fm:Learning', score };
}

const AREA_RULES = [
  ['gameplay.combat', /\b(combat|attack|hit ?box|hurtbox|damage|combo|projectile)\b/i],
  ['gameplay.defense', /\b(block|parry|dodge|i-frames|armor)\b/i],
  ['gameplay.balance', /\b(balance|botplay|difficulty|tun(?:e|ing)|win rate)\b/i],
  ['gameplay.feel', /\b(hit-?stop|screen shake|game feel|input buffer\w*|camera follow)\b/i],
  ['build', /\b(build|bundl\w*|esbuild|cargo|compile\w*|packag\w*|artifact|dist|bevy|import map)\b/i],
  ['assets', /\b(assets?|models?|glb|textures?|sprites?|mesh\w*|meshy|blender|plates?|hdri|pbr|cc0|atlas|rig\w*)\b/i],
  ['audio', /\b(audio|music|sound|sfx|lufs|wav|loops?|lyria|drum\w*)\b/i],
  ['art', /\b(art|render\w*|shaders?|colou?rs?|palette|outline|silhouettes?|lighting|fog|camera|hud|screenshots?|pixel\w*|albedo)\b/i],
  ['design', /\b(design|levels?|gameplay|bosse?s?|fair\w*|waves?)\b/i],
  ['testing', /\b(tests?|smoke|qa|bots?|mutation|assert\w*|verify|flaky|lint)\b/i],
  ['tooling', /\b(tools?|cli|scripts?|capabilit\w+|registry|flags?|dashboard|tracker)\b/i],
  ['agents', /\b(agents?|swarm|subagents?|orchestrat\w*|model tiers?|opus|sonnet|haiku|prompts?|contract|ownership|checkpoints?)\b/i],
  ['cost', /\b(cost|budget|tokens?|usage window|usd)\b/i],
  ['docs', /\b(docs?|readme|lore|guide)\b/i],
  ['release', /\b(release|publish\w*|pages|deploy\w*|ship\w*|windows|macos|installer|ports?)\b/i],
  ['infra', /\b(disk|tmpfs|ram|symlink\w*|remote|xvfb|gpu|wayland|host|sandbox|vulkan)\b/i],
  ['security', /\b(secrets?|licen[cs]e\w*|brand|private|credentials?)\b/i],
];
const STACK_RULES = [
  ['godot', /\bgodot\b/i], ['bevy', /\bbevy\b/i], ['threejs', /\bthree(?:\.js)?\b(?= r\d|\.js| |$)/i], ['blender', /\bblender\b/i], ['node', /\bnode(?:\.js)?\b/i], ['python', /\bpython\b/i],
  ['rust', /\brust\b/i], ['web', /\b(browser|canvas|html|web build|web game)\b/i], ['meshy', /\bmeshy\b/i], ['ffmpeg', /\bffmpeg\b/i], ['chrome', /\bchrome\b/i], ['imagemagick', /\bimagemagick\b/i],
];
export function tagEntry(entry, tax) {
  const hay = `${entry.path.join(' ')}\n${entry.titleText}\n${entry.raw}`;
  const scored = AREA_RULES.map(([a, re], i) => [a, (hay.match(new RegExp(re.source, re.flags + 'g')) || []).length, i]).filter((x) => x[1] > 0 && tax.has(`fm:area.${x[0]}`));
  scored.sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  const areas = scored.slice(0, 3).map((x) => `fm:area.${x[0]}`);
  if (!areas.length) areas.push('fm:area.process');
  const stacks = STACK_RULES.filter(([, re]) => re.test(hay)).map(([s]) => `fm:stack.${s}`).filter((t) => tax.has(t)).slice(0, 3);
  return [...areas, ...stacks];
}

function severityFor(text) {
  if (/\b(crash\w*|kill\w*|drain\w*|filled|whole swarm|unusable|could not load|loads? nothing|blank canvas|data loss)\b/i.test(text)) return 'high';
  if (/\b(cosmetic|minor|typo)\b/i.test(text)) return 'low';
  return 'medium';
}
function clip(body, warn, title) {
  if (body.length <= MAX_BODY) return body;
  warn.push({ code: 'ENTRY_TRUNCATED', message: `body of "${title}" truncated from ${body.length} chars` });
  const cut = body.slice(0, MAX_BODY - 60);
  const at = Math.max(cut.lastIndexOf('\n\n'), cut.lastIndexOf('. '));
  return `${cut.slice(0, at > 1000 ? at + 1 : cut.length).trimEnd()}\n\n[truncated; see source]`;
}

/** Round-robin over sections so a per-file cap still samples the whole document. */
export function selectEntries(entries, perFile) {
  if (!perFile || entries.length <= perFile) return entries;
  const bySec = new Map();
  for (const e of entries) { if (!bySec.has(e.section)) bySec.set(e.section, []); bySec.get(e.section).push(e); }
  for (const l of bySec.values()) l.sort((a, b) => Number(b.raw.length >= 80 && b.raw.length <= 900) - Number(a.raw.length >= 80 && a.raw.length <= 900) || a.line - b.line);
  const picked = new Set();
  const queues = [...bySec.values()];
  while (picked.size < perFile && queues.some((q) => q.length)) for (const q of queues) { if (picked.size >= perFile) break; const e = q.shift(); if (e) picked.add(e); }
  return entries.filter((e) => picked.has(e));
}

/**
 * Ingests markdown files' text. files: [{ path, text }]. Options: tax, repo, root, factory, machine, perFile, limit,
 * now (ms), existingKeys (Set), privacyCfg, idFactory.
 */
export function ingestLearnings(files, opts) {
  const { tax } = opts;
  const nowMs = opts.now ?? Date.now();
  const ulid = opts.idFactory || createUlidFactory({ now: () => nowMs });
  const cfg = opts.privacyCfg || redactionConfig();
  const records = []; const skipped = []; const warnings = [];
  const keys = new Set(opts.existingKeys || []);
  const stats = { files: 0, entries: 0, records: 0, pitfalls: 0, learnings: 0, skipped: 0, redactions: 0 };
  for (const f of files) {
    stats.files++;
    const rel = opts.root && f.path.startsWith(opts.root) ? f.path.slice(opts.root.length).replace(/^\/+/, '') : basename(f.path);
    if (!String(f.text).trim()) { warnings.push({ file: rel, code: 'INGEST_EMPTY', message: 'file is empty' }); continue; }
    const sha = sha256(f.text);
    const parsed = parseMarkdown(f.text);
    for (const w of parsed.warnings) warnings.push({ file: rel, ...w });
    let entries = extractEntries(parsed);
    if (!entries.length) warnings.push({ file: rel, code: 'NO_ENTRIES', message: 'no bullet or section entries found' });
    stats.entries += entries.length;
    entries = selectEntries(entries, opts.perFile);
    const m = /^LEARNINGS-(.+)\.md$/i.exec(basename(f.path));
    const factory = opts.factory || (m ? m[1].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : undefined);
    const machine = opts.machine || (opts.repo ? opts.repo.split('/').pop().toLowerCase() : undefined);
    for (const e of entries) {
      if (opts.limit && records.length >= opts.limit) { skipped.push({ file: rel, reason: 'limit', title: e.titleText }); stats.skipped++; continue; }
      const key = sha256([rel, e.path.join(' > '), plain(e.raw)].join('\0')).slice(0, 16);
      if (keys.has(key)) { skipped.push({ file: rel, reason: 'already-ingested', key, title: e.titleText }); stats.skipped++; continue; }
      keys.add(key);
      const cls = classify(e);
      let body = e.body.replace(/\n{3,}/g, '\n\n').trim();
      body = clip(body, warnings, e.titleText);
      const heading = e.path.join(' > ');
      const anchor = e.section;
      const evidence = opts.repo ? `https://github.com/${opts.repo}/blob/main/${rel}#${anchor}` : `file:${rel}#${anchor}`;
      let rec = {
        flx: 1, kind: 'flx.record', id: ulid(nowMs), t: isoNow(new Date(nowMs)), type: cls.type,
        title: e.titleText.slice(0, 200), body,
        author: { kind: 'service', id: 'foreman-ingest', persona: 'analyst' },
        ...(factory ? { factory } : {}),
        scope: { ...(opts.repo ? { repo: opts.repo } : {}), ...(machine ? { machine } : {}) },
        tags: tagEntry(e, tax),
        ...(cls.type === 'fm:Pitfall' ? { severity: severityFor(e.raw) } : {}),
        status: 'proposed', evidence: [evidence],
        x_fm: { needsReview: true, provenance: { key, file: rel, heading, line: e.line, sha256: sha, parser: PARSER, form: e.form, classifierScore: cls.score } },
      };
      if (!Object.keys(rec.scope).length) delete rec.scope;
      let n = 0;
      rec = deepMapStrings(rec, (s) => { const r = redact(s, cfg); n += r.count; return r.text; });
      stats.redactions += n;
      const v = validateRecord(rec, { tax, privacyCfg: cfg });
      if (!v.ok) { warnings.push({ file: rel, code: 'ENTRY_INVALID', message: `${e.titleText}: ${v.errors.map((x) => x.message).join('; ')}` }); continue; }
      records.push(rec);
      stats.records++; stats[cls.type === 'fm:Pitfall' ? 'pitfalls' : 'learnings']++;
    }
  }
  return { records, skipped, warnings, stats };
}
