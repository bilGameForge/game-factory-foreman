# Seed register (example only)

What `foreman ingest learnings` produced from the game-factory `docs/LEARNINGS*.md` files, kept as an example of the data and of the reports computed from it. It is **not** a real register: every record is `proposed`, flagged `needsReview`, and was classified and tagged by heuristics that make mistakes (SPEC/07).

| File | What it is |
|---|---|
| `records/ingest.jsonl` | 40 draft records (12 pitfalls, 28 learnings), a sample of at most five entries per file, from 8 LEARNINGS files |
| `index.json` | `foreman index` output for those records |
| `report.md` | `foreman report --since 14d` for the same records at 2026-12-08 |

Reproduce (adjust the path to a checkout of `game-factory`):

```bash
foreman ingest learnings ../game-factory/docs/LEARNINGS*.md --dry-run \
  --out examples/seed-register/records/ingest.jsonl \
  --repo bilGameForge/game-factory --root ../game-factory/ --per-file 5 --now 2026-12-01T12:00:00.000Z
foreman index  --register examples/seed-register --records-dir examples/seed-register/records \
  --out examples/seed-register/index.json --now 2026-12-08T12:00:00.000Z
foreman report --register examples/seed-register --records-dir examples/seed-register/records \
  --since 14d --now 2026-12-08T12:00:00.000Z --out examples/seed-register/report.md
```

Ids and times depend on `--now`, and the sample depends on the LEARNINGS content at that time, so a re-run on a newer checkout will differ. Site-specific host and path names were redacted at run time through the environment (`FOREMAN_REDACT_HOSTS`, `FOREMAN_REDACT_PATHS`); the run found no private material to substitute. Do not copy these records into a real register without review: a human should accept or reject each one and add a root-cause tag first.
