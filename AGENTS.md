# AGENTS.md

Instructions for agents working in this repository. Human-oriented overview: [README.md](README.md). Specification: [SPEC/](SPEC/README.md).

## Commands

```bash
npm run verify     # repo checks (JSON, catalog, generated docs, leak scan, SPEC links) + node --test
npm test           # tests only
npm run render     # regenerate personas/*.md and machinery/README.md from the JSON
node scripts/sync-flx.mjs --check    # vendored FLX drift (exit 0 if never synced)
```

Run `npm run verify` before every commit; it must pass. Tests need no network. Put temporary output outside the repository and outside `/tmp` if your environment keeps large scratch elsewhere.

## Rules that are easy to break

1. **No private material, ever.** No build-host names, machine names, home directories, LAN addresses, emails or tokens in any file, including tests, examples and docs. Use `../<sibling>` relative paths in examples. Site-specific names are supplied at run time through `FOREMAN_REDACT_HOSTS` and `FOREMAN_REDACT_PATHS` and are never written down. `verify` scans everything and will fail.
2. **Public GitHub URLs only** (`https://github.com/bsommers/<name>`) in `machinery/`.
3. **Do not edit sibling repositories** (`../game-factory`, `../game-factory-lines`, `../game-factory-gateway`, and so on). Proposals go in `SPEC/09-integration.md`.
4. **The register is append only.** Code must never rewrite or delete a record line. Changes are superseding records. `superseded` is never written.
5. **Keep payloads under `x_fm`.** The `flx.record` shape allows no other custom top-level fields.
6. **Reports are pure.** `computeReport` must not read the clock or the environment; pass `now`.
7. **Zero runtime dependencies.** Node standard library only.
8. **Generated files** (`personas/*.md`, `machinery/README.md`) are produced by `npm run render`; edit the JSON, not the output.
9. **Persona authority** exists in two places (`AUTHORITY` in `src/lifecycle.mjs` and each persona JSON). Change both, plus `SPEC/02-personas.md`.

## Adding things

- A record type or status rule: `src/lifecycle.mjs`, `src/register.mjs` (`validateRecord`), `SPEC/04-register.md`, tests REC/LIF.
- A tag or taxonomy concept: `vocab/fm.vocab.json` (bump `version`), `SPEC/05-taxonomies.md`, test TAX.
- A metric: `src/report.mjs`, `SPEC/06-analyses-and-reports.md` (formula first), a RPT test with a hand-computed fixture.
- An ingest rule: `src/ingest/learnings.mjs`, `SPEC/07-ingest.md`; bump `PARSER` when output for existing input changes.
- A machine: `machinery/<id>.machine.json`, then `npm run render`.
- A CLI command: `src/cli.mjs`, `SPEC/08-interfaces.md`, a CLI test checking the envelope and exit codes.

## Conventions

- ES modules, 2-space indent, single quotes, semicolons.
- Test ids (`REC-`, `LIF-`, `SUP-`, `MW-`, `ING-`, `RPT-`, `CLI-`, `CAT-`, `SYN-`, `FLX-`) are part of the test plan; keep them unique and listed in `SPEC/10-test-plan.md`.
- Errors are `ForemanError(code, message, {details, next, exit})`; exit codes 0 ok, 1 failed, 2 bad input, 3 not found, 4 conflict.
- Commit locally with a clear message. Do not push or create repositories unless asked.
