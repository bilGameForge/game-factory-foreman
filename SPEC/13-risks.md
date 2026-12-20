# 13. Risks

| Id | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R1 | Nobody records anything; the register is empty and reports are noise | high at first | high | one-command recording, skills that prompt for it, ingest to seed history, digest shows data quality first, K7 shames stale proposals | foreman persona, manager |
| R2 | Ingested drafts are mistaken for facts | medium | medium | always `proposed` with `needsReview`; data-quality section counts them; K1 and K5 ignore unreviewed work | analyst |
| R3 | A secret, private path or host name lands in the register and is published | medium | high | validation rejects it, `--redact` rewrites it, verify scans everything including examples, configuration keeps site names out of the repo; a leak is handled as an incident: rewrite history, rotate, record | inspector |
| R4 | Clock skew between writers makes fork resolution pick the wrong winner or orders a chain oddly | low | medium | `SUPERSEDE_ORDER` and `FORK` diagnostics; ULIDs monotonic per process; humans resolve visible forks by superseding | machinist |
| R5 | Heuristic classification and tagging in ingest are wrong often enough to waste review time | medium | medium | the score is stored; per-file sampling for first runs; the parser is versioned; reviewers can retype with `x_fm.change = retype`; improve rules from review outcomes | analyst |
| R6 | The `fm` pack drifts from lines' stub, or lines adopts a different pack | medium | medium | ADR-05, FLX-03 conformance, release the pack together, tracking issue in lines | machinist |
| R7 | The foreman's local record check diverges from `flx.record.v1` | medium until P1 | medium | FLX-01 in the tests; vendored validator in P1; `sync-flx --check` in CI | machinist |
| R8 | The register grows large and slow | low for a year | medium | line and size budgets, archive procedure (04), index caching (P5) | machinist |
| R9 | The machinery catalog goes stale or contains wrong repo facts (visibility unknown for some entries) | high | low | verify closes the graph and checks URLs; machinist checklist updates entries; unknowns are marked `unknown` rather than guessed | machinist |
| R10 | Metrics are gamed or misread (counting records instead of fixes, comparing unlike weeks) | medium | medium | every figure has its n; definitions are written down (06); analyst never moves status; only the inspector verifies | manager |
| R11 | Merge conflicts in git when two writers share a file name | medium | low | distinct writer names derived from author and persona; the index tolerates duplicate and truncated lines | foreman persona |
| R12 | Gameplay metrics (M13 to M15) depend on inputs that do not exist yet (coverage output stability, telemetry events) | medium | medium | specified here, implemented in P3 only after lines and two games emit them; M16 works today from tags | analyst, designer |
| R13 | Persona authority is bypassed by writing JSONL by hand | medium | low | the register is trust-based by design (files in git); the index can flag records whose transition the author's persona could not perform; CI runs `foreman validate`; the gateway enforces for remote writers | manager |
| R14 | Plane and the register disagree about status | medium | low | projection is one way and idempotent; Plane never writes back; `verified` is only ever set in the register | machinist |
| R15 | `x_fm` becomes an untyped dumping ground | medium | low | only documented keys are interpreted; additions need a SPEC change and a validation rule; unknown keys are preserved but ignored | analyst |

## Open questions

1. Does lines want to adopt the foreman `fm` pack and the `fm.*` document kinds (ADR-04, ADR-05)?
2. Which repositories are public? `game-pipeline` and `ontologic` are marked `unknown`, and the repository URLs of `shinobi-rx` and `pallet-runner` are unverified.
3. Where does the shared register live (this repository's `register/records/`, a dedicated repository, or per-game directories merged as sources)? P1 decides.
4. Who is allowed to verify? The table says inspector; in practice a human often does. Should a human with no persona be allowed `applied>verified`? Today yes (unrestricted without a persona).
5. Does the `gm` pack get an alias scheme so that `gm:parry` works as written in informal discussion, or do we always require the full concept id (05)?
