# vendor/flx

A copy of the FLX schemas and validator owned by `game-factory-lines`, so this repository can validate `flx.record` documents without that repository being present.

**Status: synced.** `MANIFEST.json` pins the source commit `e43b4ee65274150bbb9d6fb346efbe744dd3d38d` of `game-factory-lines` and a SHA-256 for each of the 14 copied files. The foreman still validates records with its own shape check (`validateRecord` in `src/register.mjs`), which mirrors `schemas/flx.record.v1.json` and is cross-checked against the real schema in the sibling `game-factory-lines` checkout by test FLX-01 (skipped when it is absent). Swapping in the vendored validator is roadmap item P1 ([`SPEC/11-roadmap.md`](../../SPEC/11-roadmap.md)).

To resync after `game-factory-lines` changes: pull the sibling checkout, run `node scripts/sync-flx.mjs` (rewrites the files and `MANIFEST.json` with the new commit), then `node scripts/sync-flx.mjs --check --strict` and `npm run verify`, and commit the result.

```bash
node scripts/sync-flx.mjs                 # copy from ../game-factory-lines and write MANIFEST.json
node scripts/sync-flx.mjs --from DIR      # copy from another checkout
node scripts/sync-flx.mjs --check         # report drift; exit 1 on drift; exit 0 when never synced or source absent
node scripts/sync-flx.mjs --check --strict   # also fail when never synced
```

What is copied: every `schemas/*.json` and `*.jsonld`, `vocab/flx.vocab.json`, and `src/{schema,ulid,semver,vocab}.mjs`. The `fm` pack is not copied: the foreman owns it (`vocab/fm.vocab.json`, ADR-05).

Do not edit files here by hand. Change them in `game-factory-lines` and sync; `--check` fails on local edits (`modified-local`) and on upstream changes not yet pulled (`changed-in-source`).
