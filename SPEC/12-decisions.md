# 12. Decisions

Architecture decision records. Format: context, decision, alternatives considered, consequences. "Revisit" marks a decision to re-examine at P5.

## ADR-01: JSONL, one file per writer, append only

Context: many writers (agents on several hosts, humans, CI), no shared service, history must be reviewable in git.
Decision: records are single-line JSON in `<records-dir>/<writer>.jsonl`; writers only append.
Alternatives: one shared file (git merge conflicts on every concurrent append); one file per record (thousands of tiny files, slow to read and noisy in diffs); SQLite (binary, unmergeable, opaque diffs); a service (a runtime dependency and a single point of failure).
Consequences: merges never conflict if writer names are distinct; reading cost grows with the register, addressed by caching and archiving (P5); corrupt lines are possible after a crash and are tolerated by the index.

## ADR-02: Changes are full-snapshot superseding records, not patches

Decision: a change is a new record with a `supersedes` link and every field, not a delta.
Alternatives: patch records (reading requires replaying a chain and a lost middle record corrupts everything after); in-place edits (breaks append-only and git review).
Consequences: any single record is self-contained and valid; chains are cheap to reason about; storage is larger (fine for text of this size). The CLI builds snapshots so users never hand-write them.

## ADR-03: `superseded` is derived, never written

Decision: a record's status field never holds `superseded`; the index computes it when something supersedes the record.
Alternatives: writing a second record marking the old one superseded (two writes that can disagree, and an append to the old record's chain by someone who may not be allowed to).
Consequences: one write does a change and retires its predecessor; the status of the old record is correct even if the writer crashed afterwards; the lines schema still lists `superseded` as a legal value for other tools and the foreman reads but never writes it (`E_STATUS_DERIVED`).

## ADR-04: Foreman payload under `x_fm`; foreman-local document kinds

Context: lines' `flx.record` schema forbids unknown top-level fields except `x_*` and `@context`, and has no free-form `data` field.
Decision: foreman data goes under `x_fm`. Personas, machines, indexes and reports are documents of foreman-local kinds `fm.persona`, `fm.machine`, `fm.index`, `fm.report`, validated by schemas in this repo.
Alternatives: ask lines to add a `data` field first (blocks on another repo); stuff data into `body` (unqueryable); adopt the kinds into FLX immediately (premature before they have been used).
Consequences: works today with the existing validator (FLX-01); lines can later promote `x_fm` fields or kinds. Revisit at P5.

## ADR-05: The foreman owns the `fm` pack; lines' stub is a subset

Context: lines bundles a minimal `fm` pack so its own tests have a second pack; the foreman needs far more concepts (areas, causes, detection, machine roles, gameplay areas).
Decision: `vocab/fm.vocab.json` here is canonical and a strict superset of the stub (same scheme and concept ids, including the `PitfallCategory` scheme and the Machinery class). Lines should replace its stub with this file.
Alternatives: extend lines' stub in place (the foreman would depend on release timing of another repo for each tag); a different prefix such as `fx` (breaks lines' existing `fm` tags and tests, and two packs for one concern).
Consequences: the same-prefix collision disappears once lines adopts the file; until then FLX-03 builds a registry that swaps the stub for the foreman pack.

## ADR-06: Personas and authority as data plus one table in code

Decision: authority lives in `AUTHORITY` (code, enforced) and in each persona's JSON (data, for humans and prompts); `foreman personas --check` and the verify script fail if they differ.
Alternatives: code only (prompts drift from behaviour); JSON only (enforcement needs the JSON at runtime on every write, and a typo silently grants rights).
Consequences: two places to edit, one check to keep them equal. Adding a persona touches the schema enum, the pack, the table and a JSON file.

## ADR-07: Fork resolution by highest id (last writer wins), reported

Decision: when several records supersede the same predecessor, the highest id wins and the fork is reported.
Alternatives: first writer wins (rewards slow writers' stale view, loses the newer edit); manual resolution before the index builds (blocks reads); merge fields automatically (invents content).
Consequences: deterministic and order-independent; no data is lost (losers stay visible in the chain); a human sees `FORK` in data quality and can supersede a merged result. ULID order approximates time order, so clock skew can pick a surprising winner (risk R4).

## ADR-08: Generic redaction rules in code; site names from configuration

Decision: secrets, emails, `user@host`, home paths, private IPs and `.local` names are removed or rejected by built-in rules; build-host names and scratch mounts come from `FOREMAN_REDACT_HOSTS` / `FOREMAN_REDACT_PATHS` or an untracked local file.
Alternatives: list real host names in the repository (leaks exactly what must not be published); no redaction, rely on discipline (fails the first time an agent pastes a log).
Consequences: validation rejects private strings by default, so agents learn to redact; site-specific names are the user's responsibility to configure. The leak scan in `verify` uses patterns built at run time so the scanner does not itself contain a leak.

## ADR-09: Ingested drafts are proposed, flagged, and keyed for idempotency

Decision: ingest output is always `proposed` with `x_fm.needsReview` and a provenance key derived from file, heading path and text.
Alternatives: auto-accept (turns noisy heuristics into facts); no idempotency (every run duplicates the corpus).
Consequences: nothing ingested affects K1 or K5 until a human accepts it; edited source entries re-ingest as new drafts and the old ones surface as duplicates for review.

## ADR-10: Zero dependencies, Node 20 or newer

Decision: standard library only, ES modules, `node --test`.
Alternatives: a schema library and a CLI framework (supply-chain surface, install step for every agent host).
Consequences: a small hand-written JSON-Schema subset validator (`src/schema.mjs`) is part of this repo; once `vendor/flx` is synced, lines' validator is used for `flx.record` and ours only for foreman kinds.

## ADR-11: A local record-shape check until FLX is vendored

Decision: `validateRecord` mirrors `flx.record.v1.json` field by field; test FLX-01 proves agreement whenever lines is present; roadmap P1 replaces it with the vendored validator.
Alternatives: block the foreman on vendoring (lines was being built concurrently); skip validation (invalid records in a shared register).
Consequences: possible drift is caught by FLX-01 and by `sync-flx --check`.

## ADR-12: Reports are pure functions of the index with an explicit clock

Decision: `computeReport(index, byId, {now, since, until, ...})` reads no clock or environment.
Alternatives: report on "now" implicitly (not reproducible, untestable).
Consequences: the digest can be regenerated byte for byte; tests use hand-computed fixtures.
