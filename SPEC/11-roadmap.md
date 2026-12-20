# 11. Roadmap

Phases are ordered by value and risk. Each has exit criteria that can be checked by command or by inspection. Dates are deliberately absent; a phase ends when its criteria hold.

## P0: Skeleton (done in this repository)

Scope: specification (this directory); personas (6) and machinery catalog (21 entries) as validated JSON with generated pages; the `fm` vocabulary pack v1.2.0 including the gameplay area; the register library, lifecycle, redaction, index and report; the LEARNINGS ingester; the `foreman` CLI; `scripts/sync-flx.mjs`, `scripts/render-docs.mjs`, `scripts/verify.mjs`; the seed example.

Exit criteria:

- `npm run verify` passes with no network access.
- Tests REC, LIF, SUP, IDX, MW, ING, RPT, CLI, CAT, SYN pass; FLX tests pass when `../game-factory-lines` exists.
- `examples/seed-register/` holds dry-run ingest output of at most a few dozen proposed records, redacted.
- Nothing in the repository names a build host or a private path.

## P1: Real register and vendored FLX

Scope: run `scripts/sync-flx.mjs` to vendor lines' schemas and validator (**TODO: until then the foreman uses its own record-shape check; replace it with the vendored `flx.record` validation and keep the local check only for foreman-specific rules**); create the shared register repository or directory with `register/records/`; document the writer naming convention; first real ingest of all `docs/LEARNINGS*.md` into the register as proposed drafts; a first human review pass of the highest-severity drafts.

Exit criteria:

- `node scripts/sync-flx.mjs --check --strict` exits 0; `vendor/flx/MANIFEST.json` committed.
- `foreman validate register/records` exits 0 against the vendored schema.
- At least 90 percent of ingested drafts are either accepted (with a cause tag) or rejected within two weeks of ingestion; K7 is at most 5.
- Lines has adopted the foreman `fm` pack (09), or a tracking issue is open there.

## P2: Daily use by the personas

Scope: persona prompts wired into game-factory skills (`record-pitfall`, `record-learning`, `close-incident`, `adopt-persona`); `foreman.*` capabilities in game-factory (09); validation of `gm:` tags against the vendored `gm` pack; concurrency test with several writer processes; `register/sources.json` with the first game repos; pre-commit hook that runs `foreman validate`.

Exit criteria:

- Agents in at least three games record pitfalls through the skills during real work (at least 20 new records written by someone other than ingest).
- A concurrency test appends from at least 8 processes and the index shows no corrupt lines.
- A `gm:` tag that is not in the pack is rejected with a nearest-name hint.
- Median review latency (M11) is under 3 days.

## P3: Analysis

Scope: weekly digest automated in CI; manager one-pager and monthly analysis by the analyst persona; mechanic metrics M13 to M15: a `mechanics_report` step that runs `flx game coverage`, reads gameplay telemetry (`gm:` events) and writes `fm:Metric` records; digest gameplay section with series and persistent-gap list; recurrence keys reviewed so K4 is meaningful (cause coverage at least 80 percent).

Exit criteria:

- Digest is generated on a schedule from the committed register and matches `foreman report` byte for byte for the same `--now`.
- `fm:Metric` series exist for at least two games (`mechanics.implemented_pct`, `mechanics.tested_pct`, `mechanics.offense_no_counter`, `balance.parry_rate`).
- The data-quality section reports cause coverage of at least 80 percent.
- At least one Improvement was proposed by the analyst from a recurring key, accepted, applied and verified (the loop closed once).

## P4: Surfaces and overlays

Scope: HTTP routes in game-factory-gateway and MCP tools (08); Plane projection (09) as a pure function plus plane-sync adapter; visualizer overlay as a pure function over the index and the `flx:note` event export; `gantt-swarm-tracker` adapter emitting operations.

Exit criteria:

- Contract tests for the HTTP and MCP surfaces return exactly the CLI envelopes.
- A record chain projects to one Plane item with a stable `external_id`, and a superseding record updates it (idempotent re-run changes nothing).
- The visualizer shows an incident badge on a station and replays it on the timeline from the exported events.
- Tracker runs produce operations without manual entry.

## P5: Hardening and scale

Scope: archive procedure implemented as `foreman archive` (dry-run first); id and line size budgets enforced in CI; index caching keyed by file hashes so the index of a 100k-record register builds in under a second; optional SQLite export for ad-hoc queries (derived, never primary); privacy audit tooling (`foreman audit` scanning the register for redaction rule hits and unknown hosts); upstream of `fm.*` kinds into FLX if lines agrees.

Exit criteria:

- A 100000-record synthetic register indexes in under 5 seconds cold and under 1 second warm on a laptop.
- `foreman archive --dry-run` and the real run produce an index identical to before except for source ids.
- `foreman audit` exits 0 on the committed register.
- Every ADR marked "revisit" has been revisited and either confirmed or superseded.

## Dependencies between phases

P1 needs lines' schemas to exist (they do). P2 needs game-factory to accept new skills and capabilities. P3 needs lines' `flx game coverage` and telemetry events to be in use by at least two games. P4 needs the gateway. P5 is independent once P1 has produced a real register.
