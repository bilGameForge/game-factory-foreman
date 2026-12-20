# Changelog

All notable changes to this project are documented here. Format: Keep a Changelog; versions follow SemVer.

## [Unreleased]

## [0.1.0] - 2026-12-20
### Added
- `SPEC/` (00 to 13): vision, architecture, personas, machinery catalog, register, taxonomies, analyses and reports, ingest, interfaces, integration proposals, test plan, roadmap, ADRs, risks.
- Zero-dependency Node ESM skeleton: `src/register.mjs` (validate, append, read, supersedes resolution, index), `src/ingest/learnings.mjs`, `src/report.mjs`, `bin/foreman` CLI (`record`, `list`, `show`, `supersede`, `transition`, `ingest`, `index`, `report`, `validate`, `machinery`, `personas`).
- `fm` vocab pack (`vocab/fm.vocab.json`), schemas for `fm.machine` and `fm.persona`, six personas, machinery catalog (factory repos, tools and games).
- `vendor/flx/` and `scripts/sync-flx.mjs` (drift check against `game-factory-lines`).
- `examples/seed-register/`: proposed records ingested from a copy of game-factory `docs/LEARNINGS*.md`.
