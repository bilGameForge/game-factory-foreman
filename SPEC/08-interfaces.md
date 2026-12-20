# 08. Interfaces

One command set, three surfaces. The CLI is implemented; the HTTP and MCP surfaces are specified here and planned (roadmap P4) as thin adapters over the same functions, in the same shape as `game-factory`'s capability registry.

## Envelope

Every command, on every surface, returns the factory envelope:

```json
{ "ok": true, "data": { }, "error": null, "next": ["foreman show 01H... --json"] }
```

On failure `ok` is false, `data` is null and `error` is `{code, message, details?}`. `next` is a list of suggested follow-up commands (empty when there are none). With `--json` the envelope is the only thing on stdout. Without it, a short human-readable text goes to stdout and errors go to stderr as `foreman: CODE: message` followed by `  next: ...` lines.

## Exit codes

| Code | Meaning | Error codes |
|---|---|---|
| 0 | ok | |
| 1 | failed (the command ran and found a problem) | `VALIDATION_FAILED` from `validate`, catalog check failures, `FAILED` for unexpected errors |
| 2 | bad input | `BAD_INPUT` (unknown option, missing value, invalid record, ambiguous id prefix, unknown tag) |
| 3 | not found | `NOT_FOUND` (record, machine, persona, file) |
| 4 | conflict | `NOT_HEAD`, `BAD_TRANSITION`, `NOT_AUTHORIZED`, `ID_COLLISION`, `CONFLICT` |

Note that `validate` exits 1 for invalid records because the input was well-formed but its content failed; `record` exits 2 for an invalid record because the command itself could not do what was asked.

## CLI (`bin/foreman`, also `npm run foreman -- ...`)

```
foreman record <type> --title T [--body B | --body-file F] [--tags a,b] [--severity S]
               [--scope repo=..,machine=..] [--factory G] [--status S] [--data JSON]
               [--link rel:ref] [--evidence R] [--redact]
foreman list [--type T] [--status S] [--tag TAG] [--factory G] [--since 7d] [--all] [--limit N]
foreman show <id>
foreman supersede <id> [--title --body --tags --severity --scope --status --reason --data --link --evidence]
foreman transition <id> <status> [--reason R] [--evidence R]
foreman ingest learnings <file.md...> [--dry-run] [--out F] [--repo owner/name] [--root DIR]
               [--factory G] [--per-file N] [--limit N]
foreman index [--out F] [--source id=dir]
foreman report [--since 7d] [--until T] [--format md|json] [--out F] [--stale-days N]
               [--recurrence-days N] [--rate-per-hour N]
foreman validate [file.jsonl|dir ...]
foreman machinery [id] [--check]
foreman personas [id] [--check]
common:  --register DIR  --records-dir DIR  --writer NAME  --author kind:id[:persona]
         --persona P  --now ISO  --json
```

Environment: `FOREMAN_REGISTER` (register directory), `FOREMAN_AUTHOR` (default author spec), `FOREMAN_REDACT_HOSTS`, `FOREMAN_REDACT_PATHS` (04, privacy). `--now` makes every time-dependent command reproducible.

Notes:

- `<type>` is case-insensitive and may omit the prefix: `pitfall`, `Pitfall`, `fm:Pitfall`.
- Write commands derive the writer file from the author (`<id>-<persona>`) unless `--writer` is given.
- `--tags` accepts shorthands (05). `--link rel:ref` takes a bare ULID as a record ref.
- `--author agent:build-bot:inspector` sets author kind, id and persona. `--persona` overrides the persona.
- `report` prints Markdown by default; `--json` returns the envelope with `{report, markdown, wrote}`.

## HTTP (planned, P4)

Served by `game-factory-gateway` under `/foreman/...` (09). Methods mirror the CLI one to one; request and response bodies are the envelope.

| Method and path | Command |
|---|---|
| `POST /foreman/records` | record (body: the CLI flags as JSON) |
| `GET /foreman/records?type=&status=&tag=&since=` | list |
| `GET /foreman/records/{id}` | show |
| `POST /foreman/records/{id}/supersede` | supersede |
| `POST /foreman/records/{id}/transition` | transition |
| `POST /foreman/ingest/learnings` | ingest (body: `{files:[{path,text}], dryRun}`) |
| `GET /foreman/index` | index |
| `GET /foreman/report?since=7d&format=json` | report |
| `GET /foreman/machinery[/{id}]`, `GET /foreman/personas[/{id}]` | catalogs |

Status mapping: 200 ok; 400 bad input; 404 not found; 409 conflict; 422 for `VALIDATION_FAILED`. The server is stateless: it reads and appends files in the configured register directory. It MUST apply the same redaction and validation as the CLI and MUST NOT accept a writer name or author persona that the caller's credentials do not permit (authorization is the gateway's job).

## MCP (planned, P4)

Tool names mirror the factory registry: `foreman.record`, `foreman.list`, `foreman.show`, `foreman.supersede`, `foreman.transition`, `foreman.ingest_learnings`, `foreman.index`, `foreman.report`, `foreman.machinery`, `foreman.personas`. Input schemas are the CLI options as JSON; outputs are the envelope. The server also exposes the persona prompts as MCP prompts (`foreman.persona.<id>`), so an IDE agent can adopt a persona by name.

## Library

`src/register.mjs` (`createRecord`, `appendRecord`, `buildIndex`, `loadRegister`, `deriveRecord`, `resolveId`), `src/ingest/learnings.mjs` (`ingestLearnings`), `src/report.mjs` (`computeReport`, `renderDigest`) are importable as ES modules with no dependencies. They never read `process.env` or the clock except through explicit arguments (`now`, `env`).
