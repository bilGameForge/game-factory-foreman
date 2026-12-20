# 6. Working with the register

[Back to the project README](../../README.md) | [Manual index](README.md)

![Multi-writer merge](../diagrams/register/09_multi_writer_merge.svg)

## Layout

```text
register/
  records/<writer>.jsonl   the shared register, append only
  sources.json             optional extra source directories
  sources.local.json       optional, untracked
  redact.local.json        optional, untracked extra names to redact
  index.json               derived, untracked
```

## Writers

Each author writes to its own file, named from `--author` (`<id>-<persona>`) or `--writer`. Use distinct names per agent or host so git merges never touch the same file. Lines are appended with one write each, so concurrent writers on one machine do not interleave.

## The index

`foreman index` merges all files order-independently. It never fails on bad data; it reports it. Notable diagnostics: `BAD_JSON`, `TRUNCATED_LINE` (a writer crashed mid-append), `ID_COLLISION` (same id, different content; first wins), `FORK` (two records supersede the same one; highest id wins, nothing is lost), `DANGLING_SUPERSEDES`. The full list is in [SPEC/04](../../SPEC/04-register.md#aggregation-and-index-algorithm).

## Privacy

The register is public-safe. Validation refuses private keys, tokens, API keys, e-mail addresses, `user@host`, home-directory paths, LAN addresses and `.local` names. `--redact` rewrites them. Add your own host and scratch-path names with `FOREMAN_REDACT_HOSTS` and `FOREMAN_REDACT_PATHS`, or in the untracked `register/redact.local.json`. Evidence refs are URLs, repo-relative `file:` refs or run ids, never absolute paths.

If a secret did reach a committed file: supersede the record with `x_fm.change = "correction"`, rotate the secret, have a human rewrite git history, and record an incident.

## Vendored FLX

![Vendoring](../diagrams/vendoring/07_vendoring_sync.svg)

Record shapes follow FLX, owned by `game-factory-lines`. `vendor/flx/` is a read-only copy. Never edit it; change lines, then `node scripts/sync-flx.mjs`. `node scripts/sync-flx.mjs --check` tells you about drift.

## Retention

Keep everything by default. A human may archive old, finished chains to `register/archive/` (whole chains only). Deleting is not supported. See [SPEC/04](../../SPEC/04-register.md#retention).

Next: [chapter 7](07-troubleshooting-and-faq.md).
