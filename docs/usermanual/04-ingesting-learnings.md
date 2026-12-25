# 4. Ingesting LEARNINGS

[Back to the project README](../../README.md) | [Manual index](README.md)

![Ingest pipeline](../diagrams/ingest/05_ingest_pipeline.svg)

Games keep prose notes in `docs/LEARNINGS*.md`. The ingester converts their sections and bullets into draft Pitfall and Learning records so that history is not lost.

```bash
foreman ingest learnings ../game-factory/docs/LEARNINGS*.md --dry-run --repo bilGameForge/game-factory
```

```text
dry run: 226 record(s) from 8 file(s) (39 pitfalls, 187 learnings, 0 skipped, 2 redactions)
```

Always start with `--dry-run`. Then drop it to append to `register/records/ingest.jsonl`, or use `--out FILE` to write elsewhere. Useful options: `--per-file 5` (a sample), `--limit N`, `--root DIR` (clean file paths), `--factory` and `--machine` overrides.

## What you get

- Every draft is `proposed`, authored by `service:foreman-ingest` as persona `analyst`, and flagged `x_fm.needsReview`.
- Pitfall versus Learning is a keyword score; the score is stored in `x_fm.provenance.classifierScore`. Area, stack and (for pitfalls) severity are heuristics too. **No root cause is guessed.**
- Secrets, paths and host names are redacted in every string; the count is printed.
- Re-running adds nothing: each entry's provenance key is already present (`already-ingested`). Editing an entry changes its key, so the edited entry is imported again and the old draft shows as a duplicate to supersede.

## Review the drafts

```bash
foreman list --status proposed
foreman show <id>
foreman transition <id> accepted --author human:me --persona foreman
```

A reviewer should fix the classification (`foreman supersede <id> --tags ...`) and add a `cause:` tag when accepting. The reports show how many drafts still await review.

A worked sample is in [examples/seed-register/](../../examples/seed-register/README.md). Parser rules: [SPEC/07](../../SPEC/07-ingest.md). Next: [chapter 5](05-reports-and-kpis.md).
