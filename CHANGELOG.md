# Changelog

All notable changes to this project are documented here. Format: Keep a Changelog; versions follow SemVer.

## [Unreleased]
- Persona archetypes: seven duties that every factory has, as `fm:archetype.*` concepts (fm 1.3.0) and an optional `archetype` field on personas. Authority is unchanged.
- Refresh the vendored gm vocabulary to 1.2.0 (scenes, backdrops, hazards, danger pacing).
- Connect Designer and Foreman handoffs to the Game Factory Console and refresh the mechanics vocabulary.
### Docs
- Full documentation suite: `docs/` (index, getting started, purpose, architecture, running, how-to, seven-chapter user manual, diagram gallery).
- Nine diagrams-as-code figures under `docs/diagrams/` (system context, architecture, persona handoffs, record lifecycle, ingest pipeline, report flow, vendoring, transition sequence, multi-writer merge) with `render.sh`.
- Brand kit (amber, hard-hat over a ledger): `tools/brand/gen.mjs`, `docs/assets/`, `assets/logo.*`.
- `tools/check-links.mjs` relative-link checker; README hero, preview and docs navigation.
- `vendor/flx/README.md` now describes the real sync state (pinned `game-factory-lines` commit, how to resync).
- Test fixtures and `SPEC/04` no longer contain literal home-directory path strings.

## [0.1.0] - 2026-12-20
### Added
- `SPEC/` (00 to 13): vision, architecture, personas, machinery catalog, register, taxonomies, analyses and reports, ingest, interfaces, integration proposals, test plan, roadmap, ADRs, risks.
- Zero-dependency Node ESM skeleton: `src/register.mjs` (validate, append, read, supersedes resolution, index), `src/ingest/learnings.mjs`, `src/report.mjs`, `bin/foreman` CLI (`record`, `list`, `show`, `supersede`, `transition`, `ingest`, `index`, `report`, `validate`, `machinery`, `personas`).
- `fm` vocab pack (`vocab/fm.vocab.json`), schemas for `fm.machine` and `fm.persona`, six personas, machinery catalog (factory repos, tools and games).
- `vendor/flx/` and `scripts/sync-flx.mjs` (drift check against `game-factory-lines`).
- `examples/seed-register/`: proposed records ingested from a copy of game-factory `docs/LEARNINGS*.md`.
