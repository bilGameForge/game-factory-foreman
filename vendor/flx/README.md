# vendor/flx

A copy of the FLX schemas and validator owned by `game-factory-lines`, so this repository can validate `flx.record` documents without that repository being present.

**Status: not synced yet.** Until it is, the foreman uses its own record-shape check (`validateRecord` in `src/register.mjs`), which mirrors `schemas/flx.record.v1.json` and is cross-checked against the real schema by test FLX-01 whenever `../game-factory-lines` exists. Syncing is roadmap item P1 ([`SPEC/11-roadmap.md`](../../SPEC/11-roadmap.md)).

```bash
node scripts/sync-flx.mjs                 # copy from ../game-factory-lines and write MANIFEST.json
node scripts/sync-flx.mjs --from DIR      # copy from another checkout
node scripts/sync-flx.mjs --check         # report drift; exit 1 on drift; exit 0 when never synced or source absent
node scripts/sync-flx.mjs --check --strict   # also fail when never synced
```

What is copied: every `schemas/*.json` and `*.jsonld`, `vocab/flx.vocab.json`, and `src/{schema,ulid,semver,vocab}.mjs`. The `fm` pack is not copied: the foreman owns it (`vocab/fm.vocab.json`, ADR-05).

Do not edit files here by hand. Change them in `game-factory-lines` and sync; `--check` fails on local edits (`modified-local`) and on upstream changes not yet pulled (`changed-in-source`).
