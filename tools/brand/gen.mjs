#!/usr/bin/env node
// Generates the game-factory-foreman brand kit (amber, hard-hat over a ledger): docs/assets/{logo,icon,social}.svg, assets/logo.svg, docs/assets/icons/icon-*.svg, then PNGs via inkscape.
// Usage: node tools/brand/gen.mjs [--no-png]
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const C = { bg: '#070d1c', bg2: '#0b1530', cy: '#00e5ff', sky: '#38bdf8', gn: '#00ff9d', mg: '#ff4fd8', am: '#ffb02e', tx: '#e6f4ff', dim: '#7aa2c8' };
const MONO = "'JetBrains Mono','DejaVu Sans Mono','Menlo','Consolas',monospace";
const f = (n) => +n.toFixed(2);

const defs = `<defs>
  <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="tglow" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <linearGradient id="bgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.bg2}"/><stop offset="1" stop-color="${C.bg}"/></linearGradient>
  <linearGradient id="hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="${C.am}"/></linearGradient>
  <linearGradient id="book" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16264d"/><stop offset="1" stop-color="#0b1530"/></linearGradient>
</defs>`;

const hex = (cx, cy, r, rot = -90) => Array.from({ length: 6 }, (_, i) => { const a = (rot + i * 60) * Math.PI / 180; return `${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`; }).join(' ');
// emblem centred on (cx,cy) with outer hexagon radius R: hard-hat over a ledger
function emblem(cx, cy, R) {
  const k = R / 190, sw = (w) => f(w * k);
  const nodes = hex(cx, cy, R).split(' ').map((p) => { const [x, y] = p.split(','); return `<circle cx="${x}" cy="${y}" r="${sw(9)}" fill="${C.bg}" stroke="${C.am}" stroke-width="${sw(4)}"/>`; }).join('');
  const X = (v) => f(cx + v * k), Y = (v) => f(cy + v * k);
  // ledger (open book / register): rows of entries, a spine and a tick column
  const rows = [28, 46, 64].map((y) => `<line x1="${X(-52)}" y1="${Y(y)}" x2="${X(-6)}" y2="${Y(y)}"/><line x1="${X(10)}" y1="${Y(y)}" x2="${X(52)}" y2="${Y(y)}"/>`).join('');
  const ledger = `<rect x="${X(-74)}" y="${Y(6)}" width="${f(148 * k)}" height="${f(88 * k)}" rx="${sw(8)}" fill="url(#book)" stroke="${C.cy}" stroke-width="${sw(5)}" stroke-linejoin="round"/>
    <line x1="${X(0)}" y1="${Y(6)}" x2="${X(0)}" y2="${Y(94)}" stroke="${C.cy}" stroke-width="${sw(4)}"/>
    <g stroke="${C.sky}" stroke-width="${sw(4)}" stroke-linecap="round" opacity=".85">${rows}</g>
    <path d="${`M${X(-44)},${Y(16)} l${f(5*k)},${f(5*k)} l${f(10*k)},${f(-10*k)}`}" fill="none" stroke="${C.gn}" stroke-width="${sw(4.5)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // hard hat: dome, ridge and brim sitting on the ledger
  const hat = `<path d="M${X(-62)},${Y(-4)} A${sw(62)},${sw(66)} 0 0 1 ${X(62)},${Y(-4)} Z" fill="url(#hat)" stroke="${C.bg}" stroke-width="${sw(4)}" stroke-linejoin="round"/>
    <rect x="${X(-12)}" y="${Y(-72)}" width="${f(24 * k)}" height="${f(70 * k)}" rx="${sw(6)}" fill="#ffd27a" stroke="${C.bg}" stroke-width="${sw(4)}"/>
    <rect x="${X(-84)}" y="${Y(-8)}" width="${f(168 * k)}" height="${f(16 * k)}" rx="${sw(8)}" fill="${C.am}" stroke="${C.bg}" stroke-width="${sw(4)}"/>`;
  return `<g filter="url(#glow)">
    <polygon points="${hex(cx, cy, R)}" fill="url(#bgg)" stroke="${C.am}" stroke-width="${sw(6)}" stroke-linejoin="round"/>
    <polygon points="${hex(cx, cy, R * 0.86, -60)}" fill="none" stroke="${C.cy}" stroke-width="${sw(3)}" stroke-dasharray="${sw(14)} ${sw(9)}" opacity=".6"/>
    ${nodes}
  </g><g transform="translate(${cx} ${cy}) scale(1.3) translate(${-cx} ${-cy})">${ledger}${hat}</g>`;
}
const svg = (w, h, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${extra}>\n${defs}\n${body}\n</svg>\n`;
const grid = (w, h, step, op = 0.07) => { let d = ''; for (let x = 0; x <= w; x += step) d += `M${x},0V${h}`; for (let y = 0; y <= h; y += step) d += `M0,${y}H${w}`; return `<path d="${d}" stroke="${C.cy}" stroke-width="1" opacity="${op}" fill="none"/>`; };

// ---- square icon (no text) ----
const iconSvg = svg(512, 512, `<rect width="512" height="512" rx="96" fill="url(#bgg)"/>${grid(512, 512, 32)}<rect x="6" y="6" width="500" height="500" rx="90" fill="none" stroke="${C.cy}" stroke-width="4" opacity=".6"/>${emblem(256, 256, 190)}`);

// ---- register strip: a row of ledger entries (ticks and rules) ----
function conveyor(x, y, w) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="10" rx="5" fill="${C.bg2}" stroke="${C.am}" stroke-width="2"/>`;
  for (let i = 0, cx = x + 24; cx < x + w - 24; i++, cx += 44) s += `<g transform="translate(${cx} ${y - 14})"><rect x="-14" y="-4" width="28" height="16" rx="3" fill="${C.bg}" stroke="${i % 3 === 2 ? C.cy : C.am}" stroke-width="2"/><path d="M-8 4l3 3 6-6" fill="none" stroke="${C.gn}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="${i % 4 === 3 ? 0.25 : 1}"/><line x1="2" y1="4" x2="9" y2="4" stroke="${C.sky}" stroke-width="2" stroke-linecap="round"/></g>`;
  return s;
}
const chip = (x, y, t, col) => `<g><rect x="${x}" y="${y}" width="${t.length * 13 + 24}" height="30" rx="8" fill="${C.bg}" stroke="${col}" stroke-width="2"/><text x="${x + 12}" y="${y + 21}" font-family="${MONO}" font-size="16" font-weight="700" fill="${col}" letter-spacing="1.5">${t}</text></g>`;

// ---- hero banner 1200x360 ----
const heroSvg = svg(1200, 360, `<rect width="1200" height="360" fill="url(#bgg)"/>${grid(1200, 360, 40)}
${emblem(190, 170, 132)}
<text x="360" y="140" font-family="${MONO}" font-size="56" font-weight="800" fill="${C.tx}" letter-spacing="5" filter="url(#tglow)">GAME FACTORY</text>
<text x="360" y="226" font-family="${MONO}" font-size="84" font-weight="800" fill="${C.am}" letter-spacing="6" filter="url(#tglow)">FOREMAN</text>
<text x="364" y="266" font-family="${MONO}" font-size="19" fill="${C.dim}" letter-spacing="1.5">personas · machinery · an append-only register</text>
${chip(364, 288, 'CLI', C.am)}${chip(458, 288, 'FLX', C.cy)}${chip(552, 288, 'JSONL', C.gn)}${chip(670, 288, 'REPORTS', C.sky)}
${conveyor(790, 330, 380)}
<g opacity=".9"><text x="1170" y="64" text-anchor="end" font-family="${MONO}" font-size="15" fill="${C.dim}" letter-spacing="2">SIX PERSONAS · 21 MACHINES</text>
<text x="1170" y="90" text-anchor="end" font-family="${MONO}" font-size="15" fill="${C.gn}" letter-spacing="2">append only · public-safe</text></g>`);

// ---- social card 1280x640 ----
const socialSvg = svg(1280, 640, `<rect width="1280" height="640" fill="url(#bgg)"/>${grid(1280, 640, 40)}
${emblem(640, 230, 150)}
<text x="640" y="450" text-anchor="middle" font-family="${MONO}" font-size="76" font-weight="800" fill="${C.tx}" letter-spacing="8" filter="url(#tglow)">GAME FACTORY <tspan fill="${C.am}">FOREMAN</tspan></text>
<text x="640" y="500" text-anchor="middle" font-family="${MONO}" font-size="24" fill="${C.dim}" letter-spacing="2">the shop-floor supervisor and register of the game factory</text>
${chip(390, 530, 'CLI', C.am)}${chip(484, 530, 'FLX', C.cy)}${chip(578, 530, 'JSONL', C.gn)}${chip(696, 530, 'REPORTS', C.sky)}
${conveyor(240, 600, 800)}`);

// ---- category icons 64x64 ----
const G = { cy: C.cy, gn: C.gn, mg: C.mg, am: C.am, sky: C.sky };
const glyphs = {
  personas: [`<circle cx="32" cy="25" r="7"/><path d="M19 47c0-8 6-13 13-13s13 5 13 13"/><path d="M24 20a8 7 0 0116 0z" fill="${C.am}" stroke="${C.am}"/>`, C.am],
  machinery: [`<circle cx="32" cy="32" r="8"/><path d="M32 16v6M32 42v6M16 32h6M42 32h6M21 21l4 4M39 39l4 4M43 21l-4 4M25 39l-4 4"/>`, C.sky],
  register: [`<rect x="17" y="18" width="30" height="28" rx="3"/><path d="M32 18v28M22 26h6M22 32h6M22 38h6M36 26h6M36 32h6M36 38h6"/>`, C.cy],
  records: [`<path d="M20 18h24v28H20z"/><path d="M25 25l3 3 5-6M25 36h14"/>`, C.gn],
  ingest: [`<path d="M18 20h20l8 8v18H18z"/><path d="M38 20v8h8M24 36h12"/><path d="M26 31l-6 5 6 5" stroke="${C.am}"/>`, C.sky],
  report: [`<path d="M18 46V22M18 46h30"/><rect x="23" y="34" width="5" height="12" fill="${C.am}" stroke="${C.am}"/><rect x="32" y="26" width="5" height="20" fill="${C.am}" stroke="${C.am}"/><rect x="41" y="30" width="5" height="16" fill="${C.am}" stroke="${C.am}"/>`, C.am],
  vendor: [`<path d="M32 16l14 8v16l-14 8-14-8V24z"/><path d="M18 24l14 8 14-8M32 32v16"/>`, C.cy],
  cli: [`<rect x="16" y="20" width="32" height="24" rx="4"/><path d="M22 28l5 4-5 4M31 38h9"/>`, C.gn],
  taxonomy: [`<circle cx="32" cy="20" r="4"/><circle cx="20" cy="42" r="4"/><circle cx="44" cy="42" r="4"/><path d="M30 24l-8 14M34 24l8 14"/>`, C.mg],
  privacy: [`<path d="M32 16l14 5v11c0 8-6 13-14 16-8-3-14-8-14-16V21z"/><path d="M26 32l4 4 8-9"/>`, C.mg],
};
const iconSvgs = Object.fromEntries(Object.entries(glyphs).map(([name, [body, col]]) => [name, svg(64, 64, `<rect x="4" y="4" width="56" height="56" rx="12" fill="${C.bg}" stroke="${col}" stroke-width="1.75"/><path d="M20 4v56M36 4v56M52 4v56M4 20h56M4 36h56M4 52h56" stroke="${col}" stroke-width=".5" opacity=".12"/><g fill="none" stroke="${col}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${body}</g>`)]));

// ---- write ----
const out = (rel, s) => { const p = join(ROOT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s); return p; };
const png = process.argv.includes('--no-png') ? () => {} : (rel, w) => { const p = join(ROOT, rel); execFileSync('inkscape', [p, '--export-type=png', `--export-filename=${p.replace(/\.svg$/, '.png')}`, `--export-width=${w}`], { stdio: 'ignore' }); };
for (const [rel, s, w] of [['assets/logo.svg', iconSvg, 512], ['docs/assets/icon.svg', iconSvg, 512], ['docs/assets/logo.svg', heroSvg, 1200], ['docs/assets/social.svg', socialSvg, 1280]]) { out(rel, s); png(rel, w); }
for (const [n, s] of Object.entries(iconSvgs)) { const rel = `docs/assets/icons/icon-${n}.svg`; out(rel, s); png(rel, 128); }
console.log(`brand kit written: 4 hero/icon/social + ${Object.keys(iconSvgs).length} subsystem icons`);
