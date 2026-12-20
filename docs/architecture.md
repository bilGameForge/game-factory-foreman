# Architecture

[Back to the project README](../README.md) | [Docs index](README.md)

The foreman is a small Node ESM program over a directory of JSON Lines. Everything else (index, reports, drafts) is derived from the register. The authoritative design is in [SPEC/](../SPEC/README.md); this page is the map.

## System context

![System context](diagrams/context/01_system_context.svg)

The foreman sits between the people and agents who run the factory and the sibling repositories that define and build it. `game-factory-lines` owns the FLX format (vendored here), `game-factory` is the orchestrator whose skills would call the foreman (proposal in [SPEC/09](../SPEC/09-integration.md)), and the catalog describes the games and tools. It never edits a sibling.

## Layers and components

![Containers and components](diagrams/architecture/02_containers.svg)

| Layer | Files | Role |
|---|---|---|
| Surface | `bin/foreman`, `src/cli.mjs` | argument parsing, the envelope, exit codes |
| Rules | `src/lifecycle.mjs` | record types, status graph, per-type rules, persona `AUTHORITY` |
| Register | `src/register.mjs` | validate, append, read, resolve supersedes, build the index |
| Vocabulary | `src/taxonomy.mjs`, `src/schema.mjs`, `vocab/fm.vocab.json` | tag shorthands and concepts |
| Ingest | `src/ingest/learnings.mjs` | LEARNINGS markdown to draft records (`learnings/1`) |
| Analysis | `src/report.mjs` | KPIs K1 to K8, digest |
| Catalog | `src/catalog.mjs`, `personas/`, `machinery/`, `schemas/` | the six personas and the 21 machines, validated against `fm.persona` and `fm.machine` |
| Vendored | `vendor/flx/`, `scripts/sync-flx.mjs` | FLX schemas and helpers copied from `game-factory-lines` |

## Personas and handoffs

![Persona handoffs](diagrams/personas/03_persona_handoffs.svg)

| Persona | Writes | Status moves it may make |
|---|---|---|
| Foreman | Operation, Incident, Decision, Review | accept or reject proposals; start, apply and reopen work; reopen rejected |
| Designer | Decision, Improvement, Pitfall, Review | accept or reject; start and apply; reopen rejected |
| Machinist | Improvement, Operation, Learning, Pitfall | start and apply accepted work; return in-progress to accepted |
| Inspector | Pitfall, Review, Incident, Learning | accept or reject proposals; **applied to verified**; reopen |
| Analyst | Metric, Improvement, Learning, Pitfall, Review | none (proposes, never moves status) |
| Manager | Decision, Review | accept or reject proposals; reject accepted; reopen rejected |

The exact `from>to` lists are `AUTHORITY` in `src/lifecycle.mjs`; each persona JSON repeats them and a test (CAT-02) keeps the two in step.

## Record lifecycle

![Record lifecycle](diagrams/lifecycle/04_record_lifecycle.svg)

An observation becomes a `Pitfall` or `Learning` (initially `proposed`), is triaged to `accepted` or `rejected`, is linked to an `Improvement` through a `fixes` link, is `applied` by a Machinist and `verified` by an Inspector. A regression sends it back to `in_progress`. The base status graph is in [SPEC/04](../SPEC/04-register.md#lifecycle); `superseded` is derived by the index and never stored.

## Status change as a validated append

![Transition sequence](diagrams/sequence/08_transition_sequence.svg)

`foreman transition` loads the head of the chain, checks the move against the status graph, the type rules and the persona's authority, builds a full snapshot with a `supersedes` link and appends one line to the writer's file. On failure nothing is written and the exit code is 4.

## Many writers, one index

![Multi-writer merge](diagrams/register/09_multi_writer_merge.svg)

`register/records/<writer>.jsonl` has one file per writer. `buildIndex` is a pure function: it unions records by id, validates them, resolves supersede chains (highest id wins a fork), and emits `fm.index` with heads, counts and diagnostics. Order of files and lines does not matter ([SPEC/04](../SPEC/04-register.md#aggregation-and-index-algorithm)).

## Ingest pipeline

![Ingest pipeline](diagrams/ingest/05_ingest_pipeline.svg)

The parser is deterministic and conservative. Entries are scored for Pitfall versus Learning, tagged by keyword rules, redacted, and keyed (`provenance.key`) so a second run adds nothing. Output is `proposed` with `x_fm.needsReview`. Details: [SPEC/07](../SPEC/07-ingest.md).

## Management report flow

![Report flow](diagrams/reports/06_report_flow.svg)

`computeReport(index, records, {now, since, until})` takes an explicit clock; it never reads the environment. The Markdown digest leads with data quality, then K1 to K8 and per-topic sections ([SPEC/06](../SPEC/06-analyses-and-reports.md)).

## Vendoring from game-factory-lines

![Vendoring and sync](diagrams/vendoring/07_vendoring_sync.svg)

`scripts/sync-flx.mjs` copies the FLX schemas, the `flx` and `gm` vocabulary packs and four zero-dependency helpers into `vendor/flx/`, and writes `MANIFEST.json` with the source commit and a SHA-256 per file. `--check` reports `modified-local` and `changed-in-source`. The `fm` pack is not copied: this repository owns it (ADR-05).

## Data formats

| Thing | Format | Where |
|---|---|---|
| Record | FLX `flx.record` (`flx/1`), foreman fields in `x_fm` | `register/records/<writer>.jsonl`, one JSON object per line |
| Index | `fm.index` JSON | `register/index.json` (derived, untracked) |
| Report | `fm.report` JSON, Markdown digest | `foreman report` |
| Persona | `fm.persona` JSON | `personas/*.persona.json` (pages generated) |
| Machine | `fm.machine` JSON | `machinery/*.machine.json` (table generated) |
| Vocabulary | FLX vocab pack `fm` | `vocab/fm.vocab.json` |
| Envelope | `{ok, data, error, next}` | every command with `--json` |

Record fields: `flx`, `kind`, `id` (ULID), `t`, `type` (`fm:Operation`, `fm:Pitfall`, `fm:Learning`, `fm:Improvement`, `fm:Decision`, `fm:Incident`, `fm:Metric`, `fm:Review`), `title`, `body`, `author`, `status`, `factory`, `scope`, `tags`, `severity`, `links`, `evidence`, `x_fm`. See [SPEC/04](../SPEC/04-register.md#record-model) for the rules per field.

## Decisions

The twelve architecture decision records are in [SPEC/12](../SPEC/12-decisions.md). The ones that shape everything else:

| ADR | Decision |
|---|---|
| 01 | JSONL, one file per writer, append only |
| 02 | Changes are full-snapshot superseding records, not patches |
| 03 | `superseded` is derived, never written |
| 04 | Foreman payload under `x_fm` |
| 05 | The foreman owns the `fm` pack |
| 07 | Forks resolved by highest id, and reported |
| 08 | Generic redaction in code; site names from configuration |
| 09 | Ingested drafts are proposed, flagged and idempotent |
| 10 | Zero dependencies, Node 20 or newer |
| 12 | Reports are pure functions with an explicit clock |
