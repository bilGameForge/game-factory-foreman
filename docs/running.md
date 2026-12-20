# Running the foreman

[Back to the project README](../README.md) | [Docs index](README.md)

Reference for `bin/foreman`. Call it as `node bin/foreman <command>` or `npm run foreman -- <command>`; the examples use `foreman` as an alias for the former.

## Synopsis (the real `foreman help`)

```text
foreman <command> [options]   (every command accepts --json)
  record <type> --title T [--body B|--body-file F] [--tags a,b] [--severity S] [--scope repo=..,machine=..] [--factory G] [--status S] [--data JSON] [--link rel:ref] [--evidence R] [--redact]
  list [--type T] [--status S] [--tag TAG] [--factory G] [--since 7d] [--all] [--limit N]
  show <id>                     supersede <id> [--title --body --tags --severity --scope --status --reason]
  transition <id> <status> [--reason R] [--evidence R]
  ingest learnings <file.md...> [--dry-run] [--out F] [--repo owner/name] [--root DIR] [--factory G] [--per-file N] [--limit N]
  index [--out F] [--source id=dir]     report [--since 7d] [--until T] [--format md|json] [--out F]
  validate [file.jsonl...]      machinery [id] [--check]      personas [id] [--check]
common: --register DIR  --records-dir DIR  --writer NAME  --author kind:id  --persona P  --now ISO
exit codes: 0 ok, 1 failed, 2 bad input, 3 not found, 4 conflict
```

`--help` is not a flag; use `foreman help`. Unknown options are `BAD_INPUT`.

## Commands

### record

`foreman record <type> --title T [options]` appends one record. `<type>` is `operation`, `pitfall`, `learning`, `improvement`, `decision`, `incident`, `metric` or `review` (case-insensitive, `fm:` prefix optional).

| Option | Meaning |
|---|---|
| `--title T` | required, 1 to 200 characters |
| `--body B` / `--body-file F` | Markdown body, up to 20000 characters |
| `--tags a,b` | tags; shorthands such as `area:build`, `cause:env_drift`, a full CURIE, or a unique bare name; repeatable |
| `--severity S` | `low`, `medium`, `high`, `critical` |
| `--scope k=v,...` | keys `repo`, `line`, `station`, `machine` (`machine` should be a catalog id) |
| `--factory G` | game or factory id the record is about |
| `--status S` | initial status; must be allowed as an initial status for the type |
| `--data JSON` | JSON object merged into `x_fm` (for example `{"cost":{"usd":12,"minutes_lost":90}}`; a Metric needs `{"metric":{"name":..,"value":..}}`) |
| `--link rel:ref` | `rel` is `causedBy`, `fixes`, `supersedes`, `relatesTo` or `evidence`; a bare ULID becomes `record:<ULID>`; repeatable |
| `--evidence R` | URL, repo-relative `file:` ref or run id; repeatable |
| `--redact` | rewrite private material instead of refusing the record |

Rules per type (an area tag for most types, a severity for an Incident, and so on) are in [SPEC/04](../SPEC/04-register.md#types).

### list, show

`list` prints heads (current records) newest first. Filters: `--type`, `--status`, `--tag` (a parent tag matches its children), `--factory`, `--since 7d` (or an ISO time), `--limit N`; `--all` includes superseded records. `show <id>` prints one record and its chain. An id may be the full ULID, `record:<ULID>`, or any unique prefix of at least 6 characters. In the list, ids are shown as 10-character prefixes; `--link` needs the full ULID (use `show` or `--json`).

### supersede, transition

`supersede <id>` writes a new snapshot that replaces the head: `--title --body --tags --severity --scope --status --reason` (plus `--data`, `--link`, `--evidence`). `transition <id> <status> [--reason R] [--evidence R]` is the same with a status change. Only the head of a chain can be superseded (`NOT_HEAD`). When the author has a persona, the move must be in its authority list.

### ingest learnings

`ingest learnings <file.md...>` turns LEARNINGS markdown into draft Pitfall and Learning records.

| Option | Meaning |
|---|---|
| `--dry-run` | print, write nothing |
| `--out F` | write only to this file, not the register |
| `--repo owner/name` | repository the files came from; sets `scope.repo`, `scope.machine` and evidence URLs |
| `--root DIR` | strip this prefix from file paths in provenance |
| `--factory G`, `--machine M` | override the factory (default: from `LEARNINGS-<GAME>.md`) and machine |
| `--per-file N` | sample at most N entries per file |
| `--limit N` | overall cap |

### index, report, validate

- `index [--out F] [--source id=dir]` merges every writer file into `fm.index` JSON (default `register/index.json`); `--source` adds another directory of records and may repeat.
- `report [--since 7d] [--until T] [--format md|json] [--out F]` prints the digest. Extra options: `--stale-days N` (default 14), `--recurrence-days N` (default 90), `--rate-per-hour N` (cost of lost minutes, default 0). The window is half open, `[since, until)`, and `until` defaults to `--now`.
- `validate [file.jsonl...]` checks files (default: the whole register); exit 1 if any line is invalid.

### machinery, personas

`machinery [id]` and `personas [id]` list the catalog or print one entry as JSON; `--check` validates the catalog and exits 1 on problems.

### Common options

| Option | Meaning |
|---|---|
| `--json` | print only the envelope |
| `--register DIR` | register directory (default `register/` in the repo, or `FOREMAN_REGISTER`) |
| `--records-dir DIR` | read and write records here instead of `<register>/records` |
| `--writer NAME` | writer file name (default `<author-id>-<persona>`, or `<author-id>`) |
| `--author kind:id[:persona]` | kind is `agent`, `human`, `ide`, `ci` or `service`; default `human:cli` |
| `--persona P` | set or override the persona (`foreman designer machinist inspector analyst manager`) |
| `--now ISO` | the clock; makes ids, times and reports reproducible |

## Environment variables

| Variable | Use |
|---|---|
| `FOREMAN_REGISTER` | register directory when `--register` is absent |
| `FOREMAN_AUTHOR` | default `--author` (`kind:id[:persona]`) |
| `FOREMAN_REDACT_HOSTS` | comma-separated host names to replace with `<build-host>` |
| `FOREMAN_REDACT_PATHS` | comma-separated path prefixes to replace with `<scratch>` |

## Config files

| File | Tracked | Use |
|---|---|---|
| `register/records/<writer>.jsonl` | yes | the register |
| `register/sources.json` | optional | `{"sources":[{"id","path","repo"}]}`, paths relative to `register/` |
| `register/sources.local.json` | no | machine-specific sources |
| `register/redact.local.json` | no | `{"hosts":[...],"paths":[...]}` extra names to redact |
| `register/index.json` | no | derived by `foreman index` |

## Exit codes

| Code | Meaning | Error codes |
|---|---|---|
| 0 | ok | |
| 1 | failed (the command ran and found a problem) | `VALIDATION_FAILED`, `FAILED` |
| 2 | bad input | `BAD_INPUT` |
| 3 | not found | `NOT_FOUND` |
| 4 | conflict | `NOT_HEAD`, `BAD_TRANSITION`, `NOT_AUTHORIZED`, `ID_COLLISION`, `CONFLICT` |

## JSON envelope

Every command with `--json` prints exactly one object:

```json
{ "ok": true, "data": { }, "error": null, "next": ["foreman show 01MA9N7730FFZY0VRE7NHEA7CA"] }
```

On failure `ok` is false, `data` is null and `error` is `{code, message, details?}`. `next` lists suggested follow-up commands. Without `--json` the output is short text, and errors go to stderr as `foreman: CODE: message`.

## Other scripts

| Command | Use |
|---|---|
| `npm run verify` | repository checks (JSON, catalog, generated docs, leak scan, SPEC links) then `node --test` |
| `npm test` | tests only |
| `npm run render` | regenerate `personas/*.md` and `machinery/README.md` from the JSON |
| `node scripts/sync-flx.mjs [--from DIR] [--json]` | copy FLX from `game-factory-lines` into `vendor/flx/` |
| `node scripts/sync-flx.mjs --check [--from DIR] [--strict] [--json]` | drift check; `--strict` also fails when never synced |
| `node tools/check-links.mjs` | check that every relative link in the README and docs resolves |
| `node tools/brand/gen.mjs [--no-png]` | regenerate the brand kit |
| `docs/diagrams/render.sh [dir\|script] [--lint]` | render or lint the diagrams |
