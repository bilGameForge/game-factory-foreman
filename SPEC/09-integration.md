# 09. Integration

Everything in this document is a **proposal** for another repository unless it says otherwise. The foreman edits none of them; each section says what that repo would add, what it gets, and how the contract is tested. Where a repo is not named here, the foreman needs nothing from it.

## game-factory-lines (the FLX owner)

| Need | Proposal |
|---|---|
| The `fm` vocabulary | Replace lines' bundled stub `vocab/fm.vocab.json` (v1.0.0) with the foreman's v1.2.0 pack. It is a superset: same prefix, same scheme ids and concept ids. Lines' tests that count `fm` concepts need updating. |
| Foreman-local kinds | Optionally adopt `fm.persona`, `fm.machine`, `fm.index`, `fm.report` as FLX kinds, or leave them foreman-local (ADR-04). |
| Vendoring | The foreman copies schemas and the validator from lines with `scripts/sync-flx.mjs` and checks drift with `--check` (roadmap P1). Lines needs only to keep `schemas/`, `vocab/flx.vocab.json` and `src/{schema,ulid,semver,vocab}.mjs` stable. |
| `flx.record` | No change. The foreman fits inside the existing shape (payload under `x_fm`). A future `x_fm` convention or a `data` field would be welcome but is not required. |
| Game mechanics | Lines owns the `gm` pack and `flx.game` (`.flx/game.json`) with `flx game coverage`. It ships `examples/shinobi-rx/game.json` and `examples/pallet-runner/game.json`, which the foreman uses as fixtures for the analyst's coverage metrics (06, M13 to M16). The foreman needs coverage output to stay machine-readable (`totals`, `branches`, `gaps` with stable gap codes). |
| Telemetry | The `gm:GameplayEventType` concepts are the contract for balance metrics (M15). Lines or the game repos emit them as `flx.event` documents from botplay and playtests. |

## game-factory (orchestrator)

1. **Capability family `foreman.*`.** Register one capability per command (08): `foreman.record`, `foreman.list`, `foreman.show`, `foreman.supersede`, `foreman.transition`, `foreman.ingest_learnings`, `foreman.index`, `foreman.report`, `foreman.machinery`, `foreman.personas`. Each wraps `src/` functions through the existing registry, so the CLI, HTTP, MCP and generated clients come for free.
2. **Capability family `mechanics.*`.** `mechanics.catalog` returns the `gm` pack's concepts (action types, effects, resources, events) for authoring; `mechanics.check <game.json>` validates a `flx.game` document and runs `flx game coverage`, returning the envelope with gaps. These wrap lines' library; the foreman only records their results.
3. **Skills.** New skills in `skills/INDEX.json`, each a short, command-first document that calls the capabilities above:
   - `record-pitfall`: when something goes wrong or nearly does, record it with area, cause and evidence.
   - `record-learning`: when a practice works, record it.
   - `close-incident`: post-mortem template (06) and the transitions to `applied` and `verified`.
   - `weekly-digest`: run the report, read data quality first, write the manager one-pager.
   - `adopt-persona`: load a persona's system prompt and checklist by id.
   - `track-game-mechanics`: when a mechanic is added, changed or cut, update `.flx/game.json`, run `mechanics.check`, resolve every `OFFENSE_NO_COUNTER` by adding a counter or recording a Decision, and record the change (the designer's `update_game_model` task, 02).
4. **Gates.** The foreman persona's floor-walk checklist maps to existing gates; a failed `mechanics.check --strict` blocks a game's release gate. This is configuration in game-factory, not code in the foreman.
5. **LEARNINGS.** `docs/LEARNINGS*.md` stay as human-written sources. A CI step runs `foreman ingest learnings docs/LEARNINGS*.md --repo bilGameForge/game-factory --dry-run` and posts the count of new drafts; humans review them in the register, not in the markdown.
6. **Tracker.** `.tracker/` runs and swarm plans are operations. A small adapter appends an `fm:Operation` per run with `fm:outcome.*` and a link to the run id (below, "gantt-swarm-tracker").

## game-factory-gateway

Mount the foreman's HTTP surface (08) under `/foreman/` and route the `mechanics.*` family and `foreman.*` family through the same gateway rules as other capabilities. The gateway is where authorization lives: it MUST decide which callers may write which `author.persona` and which writers may transition which records. Read routes can be open to anyone who can read the repository.

## plane-sync and Plane

Plane stays the project-management system; the register is the operational memory. The bridge is a one-way projection of selected records into Plane work items, using plane-sync's existing idempotent `external_id` scheme.

| Foreman | Plane |
|---|---|
| chain head of an `fm:Improvement` or `fm:Incident` with status `accepted` or later | one work item per chain |
| `external_id` | `<repo>:agent-task:fm-<root ULID>` (the chain root, so a superseding record updates the same item) |
| title, body | title, description (body, plus a link to the record) |
| status `proposed` | backlog group |
| `accepted` | unstarted group |
| `in_progress` | started group |
| `applied`, `verified` | completed group |
| `rejected` | cancelled group |
| severity `critical`, `high`, `medium`, `low` | priority urgent, high, medium, low |
| `fm:area.*` and `fm:cause.*` tags | labels |
| `taxonomy/themes.json` | areas roll up into plane-sync's themes (for example `fm:area.audio.*` into the audio theme) so Plane's module and cycle views group the same way |

Rules: Plane never writes back into the register; a human closing a Plane item does not close the record (the inspector's `verified` is the proof). Pitfalls and Learnings are not projected by default; only work that someone must do is.

## gantt-swarm-tracker

An adapter emits an `fm:Operation` for each finished swarm run (title: the plan name; `x_fm.cost.usd` and `tokens` from the tracker; tag `fm:outcome.*`; `evidence` the run id). This gives K8 and K6 their raw material without anyone typing.

## ontology-graph-visualizer and the FLX overlay

The visualizer already reads FLX. The register adds two overlays, both derived from the index and requiring no new FLX kinds:

1. **Records on stations.** A record whose `scope.station` (or `scope.machine`) names a node is drawn as a badge on that node. The pack's `stateMappings` give each record a canonical state (05: proposed as planned, accepted as queued, in_progress as running, applied and verified as succeeded, rejected as cancelled), so the existing state colors apply; severity sets badge size.
2. **Activity as events.** Each record becomes one `flx.event` of type `flx:note` (or `flx:Annotation`, whichever lines defines) with `subject` the machine or station, `message` the title, `ref` the `record:<id>` and `t` the record time, so the visualizer's timeline scrubber replays operations, incidents and fixes in order. Superseding records appear as updates to the same subject.

The mapping is a pure function of the index (`foreman index --json`), so the visualizer can run it client side. Recurrence groups (06) can be drawn as edges between records sharing a key.

## OntoLogic

OntoLogic is the shared ontology tooling. The foreman's `fm` pack is plain FLX vocabulary, which OntoLogic can load as SKOS-like concept schemes (Area, RootCause, and so on). No change is needed in either repo; the proposal is that OntoLogic imports `fm.vocab.json` and the `gm` pack as reference ontologies so a reviewer can browse "which mechanics have recurring pitfalls".

## Game repositories

- Each game keeps `.flx/records/<writer>.jsonl` for records about itself and `.flx/game.json` for its mechanics (owned by the designer persona). The foreman merges the former as a source (`--source <game>=<dir>` or `register/sources.json`).
- A game's CI runs `flx game coverage .flx/game.json --strict` and `foreman validate .flx/records`.
- LEARNINGS files stay per game; ingest picks them up.

## Contract tests

Each integration has a test on the foreman side that does not need the other repo to run (fixtures) and, where the sibling exists, a conformance test against it: FLX-01 to FLX-04 for lines (10). The Plane mapping and the overlay are specified as pure functions in the roadmap (P4) with their own cases.
