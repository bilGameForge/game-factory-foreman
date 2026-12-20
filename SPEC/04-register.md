# 04. Register

The register is the set of all `flx.record` documents written by every persona, agent and human. It is stored as JSON Lines, one file per writer, append only. Everything else (index, reports, Plane items, overlays) is derived from it.

## Record model

A record is a core FLX `flx.record` (`flx/1`). The shape is owned by `game-factory-lines` (`schemas/flx.record.v1.json`); the foreman fills it as follows. The record schema forbids unknown top-level fields (only `x_*` and `@context` are allowed), so all foreman-specific data lives under `x_fm`.

| Field | Required | Foreman rule |
|---|---|---|
| `flx` | yes | `1` |
| `kind` | yes | `"flx.record"` |
| `id` | yes | ULID (Crockford base32, first character 0 to 7); monotonic per writer process; globally unique |
| `t` | yes | ISO-8601 UTC with milliseconds; the time the record was written (not the time of the event; put that in the body or `x_fm`) |
| `type` | yes | one of the eight `fm:` types below |
| `title` | yes | 1 to 200 characters, single line |
| `body` | no | markdown, up to 20000 characters |
| `author` | yes | `{kind: agent, human, ide, ci or service; id; persona?; model?}` |
| `status` | yes | one of `proposed accepted in_progress applied verified rejected` (`superseded` is derived, never written) |
| `factory` | no | game or factory id the record is about (for example `catxzzon`) |
| `scope` | no | `{repo?, line?, station?, machine?}`; `machine` should be a catalog id (03) |
| `tags` | no | up to 32 CURIEs from the `fm` pack (05), optionally `gm:` concepts |
| `severity` | per type | `low medium high critical` |
| `links` | no | up to 64 `{rel, ref}`; `rel` is `causedBy fixes supersedes relatesTo evidence`; `ref` is `record:<ULID>` or a URL or file ref |
| `evidence` | no | up to 64 strings (URLs, `file:path#anchor`, run ids) |
| `x_fm` | no | foreman payload, see below |

### Types

| Type | What it is | Initial status | Allowed statuses | Needs |
|---|---|---|---|---|
| `fm:Operation` | something that was run (a build, a deploy, an audio pass) and how it went | `in_progress`, `applied` (default `applied`) | in_progress applied verified rejected | outcome tag recommended |
| `fm:Pitfall` | a trap: something that went wrong or will | `proposed`, `accepted` (default `proposed`) | all six | an area tag |
| `fm:Learning` | a practice that worked or a rule worth keeping | `proposed`, `accepted` | all six | an area tag |
| `fm:Improvement` | a change to a process, tool or machine to be made | `proposed`, `accepted` | all six | an area tag |
| `fm:Decision` | a choice with alternatives and rationale | `proposed`, `accepted` | proposed accepted applied rejected | an area tag |
| `fm:Incident` | something that broke and cost time or money | `proposed`, `accepted`, `in_progress` (default `in_progress`) | all six | an area tag and a severity; a root-cause tag before `applied` or `verified` |
| `fm:Metric` | a measurement | `applied` | applied | `x_fm.metric {name, value, unit?}` |
| `fm:Review` | a periodic review or acceptance note | `applied` | applied | none |

### `x_fm`

| Key | Type | Meaning |
|---|---|---|
| `change` | `revision`, `transition`, `retype`, `correction` | why this record supersedes its predecessor; set by the CLI |
| `reason` | string | free text for the change |
| `cost` | `{usd?, minutes_lost?, tokens?}` | numbers at or above zero; used by the cost metric (06) |
| `key` | string `[a-z0-9][a-z0-9_.:-]*`, up to 128 | explicit recurrence key; overrides the derived one (06, K4) |
| `metric` | `{name, value, unit?}` | required on `fm:Metric` |
| `needsReview` | boolean | true on ingested drafts until a human accepts or rejects |
| `provenance` | object | for ingested records: `{key, file, heading, line, sha256, parser, form, classifierScore}` |
| anything else | any | allowed; unknown keys are preserved and ignored |

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> proposed
  [*] --> accepted: initial (pitfall, learning, improvement, decision, incident)
  [*] --> in_progress: initial (operation, incident)
  [*] --> applied: initial (operation, metric, review)
  proposed --> accepted
  proposed --> rejected
  accepted --> in_progress
  accepted --> applied
  accepted --> rejected
  in_progress --> accepted
  in_progress --> applied
  in_progress --> rejected
  applied --> verified
  applied --> in_progress
  verified --> in_progress
  rejected --> proposed
```

The base graph is in `TRANSITIONS`; per-type rules (`TYPE_RULES`) restrict it further (for example a Decision cannot be `in_progress`). Rules:

1. A status change is a new record that supersedes the old one (see below). The first record of a chain MUST use an initial status for its type.
2. A transition outside the graph is `BAD_TRANSITION` (CLI exit 4).
3. When the author has a persona, the transition MUST be in that persona's authority list (02); otherwise `NOT_AUTHORIZED` (exit 4).
4. `superseded` is derived by the index and is never stored (ADR-03). A record that is superseded has effective status `superseded`.
5. Same-status changes (title, body, tags, severity, scope) are revisions and are always legal.
6. `rejected` is not final: `rejected>proposed` reopens an item.

## Append-only and supersedes

- Files are only ever appended to. Nothing edits or deletes a line. The one exception is the retention procedure below, which is a deliberate, reviewed rewrite done by a human.
- To change a record, write a new record whose `links` contain `{rel: "supersedes", ref: "record:<id of the head>"}`. The new record is a full snapshot (all fields), not a diff (ADR-02). `foreman supersede` and `foreman transition` build it from the current head, copy all fields, apply the patch and set `x_fm.change`.
- A chain is the set of records connected by supersedes. Its head is the record nothing supersedes. Reports use the head's content and the first time each status appeared in the chain (06).
- Only a head can be superseded by the CLI (`NOT_HEAD`, exit 4). A stale writer reloads and retries.
- A record has at most one `supersedes` link (`E_SUPERSEDES_MANY`).
- Superseding across types needs `x_fm.change = "retype"`; otherwise the index warns `SUPERSEDE_TYPE_MISMATCH`.

## Multi-writer

- One writer name per file: `register/records/<writer>.jsonl`. Writer names match `^[a-z][a-z0-9_.-]{0,63}$`. Two processes with the same writer name on different hosts conflict on git merges, so use distinct names (the CLI derives `<author-id>-<persona>`; ingest uses `ingest`).
- Each append is one `write` call of one line under 64 KiB, opened with append mode, so concurrent writers on one host never interleave inside a line.
- Many sources are merged: the central register directory, `register/sources.json`, `register/sources.local.json`, and `--source id=dir` flags. A record found only in a source repo without `scope.repo` is annotated with the source's repo in the index (not in the record).
- Merge is a union keyed by `id`. It does not depend on file order, line order or source order (test MW-01).
- The same record in two places is deduplicated silently (`DUPLICATE_ID_SAME`, info). The same id with different content is `ID_COLLISION` (error); the first by `(source, file, line)` wins and the other is ignored.
- Forks: two records superseding the same predecessor is a fork. The highest id wins (last writer wins, ULIDs sort by time); losers become superseded by the winner; `FORK` is reported and listed in `index.forks`. Nothing is lost: losers stay in the files and show in the chain timeline.
- Concurrent edits are therefore resolved without coordination, and surfaced rather than hidden.

## Aggregation and index algorithm

`buildIndex(entries)` is a pure function. Steps:

1. Sort entries by `(id, source, file, line)` for determinism.
2. Validate each record (`validateRecord`). Invalid ones are excluded with `INVALID_RECORD` (warn) and counted in `counts.invalid`. Unparseable lines are `BAD_JSON`; an unparseable last line is `TRUNCATED_LINE` (a writer crashed mid-append).
3. Deduplicate by id as above.
4. For each record take its `supersedes` link as an edge to a target. Drop self edges (`SUPERSEDE_SELF`) and edges to unknown ids (`DANGLING_SUPERSEDES`; the record stays a head). Warn `SUPERSEDE_ORDER` if the target has a later id (clock skew).
5. Break cycles (`SUPERSEDE_CYCLE`, error): walking from each record, the edge that closes a loop is removed.
6. Group successors per target. The highest id wins; report forks; every loser's `supersededBy` is the winner.
7. Compute chains (root = first record reached by following edges back) and per-record summaries: `type status effectiveStatus head writer source file line t title severity factory repo machine tags supersedes supersededBy chain`.
8. Count heads by type, status and tag.
9. Find duplicate heads (same type, normalized title, machine, repo and factory; or the same ingest provenance key). Operations, Metrics and Reviews are skipped. This is advice (`DUPLICATE_CONTENT`, info); nothing merges automatically.
10. Sort diagnostics by level, code, id. Set `asOf` to the newest record time.

Index shape (`kind: "fm.index"`): `{flx, kind, version, asOf, counts{records, invalid, heads, chains, byType, byStatus, byTag}, heads[], forks[], duplicates[], chains{root:[ids]}, diagnostics[], records{id: summary}, sources[]}`.

Diagnostic codes: `INVALID_RECORD BAD_JSON TRUNCATED_LINE DUPLICATE_ID_SAME ID_COLLISION SUPERSEDE_SELF DANGLING_SUPERSEDES SUPERSEDE_TYPE_MISMATCH SUPERSEDE_ORDER SUPERSEDE_CYCLE FORK DUPLICATE_CONTENT W_PERSONA_UNKNOWN W_MACHINE_UNKNOWN`.

## Validation error codes

`E_SHAPE E_UNKNOWN_FIELD E_FLX E_KIND E_ID E_TIME E_TYPE E_TITLE E_BODY E_AUTHOR E_FACTORY E_SCOPE E_TAGS E_TAG_UNKNOWN E_SEVERITY E_STATUS E_STATUS_DERIVED E_STATUS_TYPE E_LINKS E_SUPERSEDES_MANY E_EVIDENCE E_AREA_REQUIRED E_SEVERITY_REQUIRED E_CAUSE_REQUIRED E_STATUS_INITIAL E_X_FM E_METRIC E_PRIVACY`.

Until `vendor/flx` is synced (roadmap P1), the foreman validates the record shape with its own check, which is written to mirror `flx.record.v1.json`. The conformance test FLX-01 validates foreman output against lines' real schema whenever the sibling repo is present.

## Id resolution

CLI commands accept a full ULID, `record:<ULID>`, or any unique prefix of at least 6 characters (case-insensitive). Ambiguous prefixes are `BAD_INPUT` with the candidates in `error.details.matches`; a miss is `NOT_FOUND` (exit 3).

## Retention

- Default: keep everything. Files are small text and compress well in git.
- Archive: when a writer file exceeds 5 MiB or 10000 lines, a human may move records older than 12 months that are in a terminal chain state (head is `verified`, `rejected`, or a Metric/Review/Operation) into `register/archive/<writer>-<year>.jsonl`. The archive directory is a normal source, so the index still reads it. Chains MUST move whole, never split.
- Never archive a record that a live chain links to with `causedBy`, `fixes` or `relatesTo` without moving the target too, or `DANGLING` links appear in reports.
- Operations are the high-volume type. Operations older than 90 days MAY be summarized into one Metric per week and moved to the archive; the Metric's `evidence` lists the archive file.
- Deleting a record is not supported. A mistaken or private record is superseded with `x_fm.change = "correction"` and a blanked body; if it contained a secret the history must be rewritten in git by a human, the secret rotated, and this is an incident.

## Privacy

The register is public-safe (G5). Records MUST NOT contain secrets, personal data, machine names, private paths or LAN addresses.

- `validateRecord` rejects any string that matches a redaction rule (`E_PRIVACY`). `--redact` rewrites the input instead of rejecting it and reports how many substitutions were made.
- Built-in rules: private key blocks, GitHub tokens (classic and fine-grained), `sk-` style API keys, Google API keys, Slack tokens, bearer tokens, `key=value` assignments for api key, token, secret, password; email addresses (`<email>`); `user@host` (`<user>@<host>`); `/home/<user>`, `/Users/<user>`, `C:\Users\<user>` (all to `~`); RFC 1918 addresses (`<lan-ip>`); `*.local` names (`<host>`).
- Site-specific names are never written into this repository. They come from `FOREMAN_REDACT_HOSTS` and `FOREMAN_REDACT_PATHS` (comma-separated, replaced by `<build-host>` and `<scratch>`) or from the untracked `register/redact.local.json`.
- Ingest redacts every string of every draft and counts the substitutions.
- `scripts/verify.mjs` scans the repository (examples included) for private material on every run.
- Evidence references are URLs, repo-relative `file:` refs or run ids; never absolute local paths.
