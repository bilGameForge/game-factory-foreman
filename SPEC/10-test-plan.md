# 10. Test plan

Run with `npm test` (`node --test`) or `npm run verify` (repository checks first, then the tests). Tests use temporary directories under `TMPDIR`, a fixed clock (`T0 = 2026-12-01T12:00:00Z`) and a deterministic id factory; nothing depends on the host, the network or the real register. Tests that need a sibling repo skip themselves when it is absent.

## Case ids

The id prefix names the area; every id below exists as a test with that title prefix.

| Ids | File | What they pin down |
|---|---|---|
| REC-01 to REC-12 | `test/record.test.mjs` | record shape: required fields, unknown fields, id/time/type/title, per-type rules (area, severity, cause), tag validation, derived status, links, Metric payload, initial statuses, `x_fm` shapes, author and scope, createRecord problem listing |
| ULID-01 | `test/record.test.mjs` | ULID format, ordering, monotonic within a millisecond |
| PRV-01 to PRV-04 | `test/record.test.mjs` | redaction of paths, IPs, emails, ssh targets and tokens; idempotent; validation rejects private material; site names come from configuration |
| TAX-01, TAX-02 | `test/record.test.mjs` | tag resolution and shorthands; required areas including gameplay and its seven sub-areas; `gm:` tags accepted |
| LIF-01 to LIF-08 | `test/lifecycle.test.mjs` | transition graph, illegal jumps, type restrictions, persona authority, revisions, `superseded` never written, reopening, initial statuses |
| SUP-01 to SUP-07 | `test/register.test.mjs` | chains, head-only superseding, fork last-writer-wins, dangling, cycle and self links, retype, `deriveRecord` |
| IDX-01 | `test/register.test.mjs` | id prefix resolution, ambiguity, misses |
| MW-01 to MW-07 | `test/register.test.mjs` | multi-writer merge independent of order, dedupe, collision, invalid and truncated lines, duplicate content, source repo annotation, single-line appends, source loading |
| ING-01 to ING-16 | `test/ingest.test.mjs` | LEARNINGS parser: Form A, bullets, CRLF/BOM/comments/setext/fences, nesting, skip lists, heading paths, classification, tagging, redaction, provenance and idempotency, caps, empty and oversized input, factory from file name, lists; plus the real corpus when present |
| RPT-01 to RPT-13 | `test/report.test.mjs` | K1 to K8, M9 to M12 and M16 formulas against hand-computed fixtures; determinism; empty register; half-open window; chain views |
| CLI-01 to CLI-13 | `test/cli.test.mjs` | envelopes and exit codes 0/1/2/3/4 for every command, list filters, ingest dry-run and idempotency, index determinism, report formats, validate, catalogs, help, redaction, a real spawn of `bin/foreman` |
| CAT-01 to CAT-07 | `test/catalog.test.mjs` | schemas, persona set and authority, designer/analyst mechanics content, closed machinery graph and public URLs, no private material, generated docs fresh, persona archetypes agree with the vocabulary |
| SYN-01 to SYN-04 | `test/sync.test.mjs` | vendor sync, manifest, drift kinds, missing source, never-synced strict and lax |
| FLX-01 to FLX-04 | `test/flx.test.mjs` | conformance against `../game-factory-lines`: every record type and ingested records validate with lines' own validator; the `fm` pack builds a registry with lines' packs; `gm` terms exist |

## Not yet covered (tracked in the roadmap)

- M13 to M15 computation from `flx game coverage` output and telemetry (P3), since the inputs are not produced by the foreman.
- HTTP and MCP adapters (P4).
- Plane projection and visualizer overlay as pure functions (P4).
- Validation of `gm:` tags against the vendored pack (P2).
- Concurrency stress with several processes appending at once (P2); today MW-06 checks the append contract only.

## Quality gates

`npm run verify` fails on: unparseable JSON or JSONL; catalog problems; stale generated docs; vocabulary sanity; any private path, host name or secret pattern anywhere in the repository (including examples); SPEC structure (every `NN-*.md` listed in `SPEC/README.md`, titled, with working relative links); package metadata (name, bin, type, engines, zero dependencies); invalid example records; vendored-FLX drift; and any failing test.
