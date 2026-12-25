# 03. Machinery catalog

"Machinery" is everything the personas operate or build with: orchestrating repos, generators, trackers, visualizers, gateways, formats and the games themselves. Each entry is `machinery/<id>.machine.json` (kind `fm.machine`, schema `schemas/fm.machine.v1.json`). `machinery/README.md` is generated from them.

## Purpose

- Give every record a stable `scope.machine` to point at, so incidents and pitfalls aggregate per machine.
- Give an agent a one-stop answer to "what is this, who owns it, how do I check it is healthy, what bites people".
- Make the dependency graph explicit so the analyst can ask "which machines are involved in recurring pitfalls".

## Field table

| Field | Type | Required | Meaning |
|---|---|---|---|
| `flx` | `{emits[], consumes[], adapter?}` | yes | how the machine takes part in FLX: the event, record or file types it emits and consumes, and the adapter that maps its native data to FLX, if any |
| `kind` | `"fm.machine"` | yes | document kind |
| `id` | string, `[a-z][a-z0-9_.-]*`, up to 64 | yes | stable id; equals the repo name where there is one; equals the file name stem |
| `name` | string | yes | display name |
| `class` | `repo`, `tool`, `service`, `product` | yes | what sort of thing it is; a game is a `product` |
| `role` | `fm:role.*` concept | yes | orchestrator, generator, builder, tracker, visualizer, gateway, register, format, pm, product |
| `summary` | string, up to 500 | yes | one or two sentences |
| `repo` | `{url, visibility, defaultBranch?}` | yes | `url` is a GitHub URL under `github.com/bilGameForge/<name>` or `github.com/bsommers/<name>`; `visibility` is `public`, `private`, `unpublished` or `unknown` |
| `status` | `active`, `incubating`, `deprecated`, `archived` | yes | lifecycle of the machine |
| `owners` | `{primary, secondary[]?}` | yes | persona ids that answer for it |
| `languages` | string[] | no | main implementation languages |
| `capabilities` | `{id, summary, surface[]?}[]` | no | what it does; `surface` is any of cli, http, mcp, lib, file, web |
| `interfaces` | `{entry?, envelope?, exitCodes?}` | no | entry point, whether it speaks the factory envelope (`factory`, `bare`, `none`) and its exit-code convention |
| `dependsOn` | machine id[] | no | must exist in the catalog; no self-reference |
| `health` | `{id, kind, description, check?, target?, cadence?}[]` | no | how to tell it is healthy; `kind` is command, file, metric or manual |
| `pitfalls` | `{ref, note?}[]` | no | well-known traps; `ref` is a `record:<ULID>` or a public URL |
| `docs` | https URL[] | no | public documentation links |
| `tags` | CURIE[] | no | `fm:` or `gm:` tags |

## Rules

1. Only public GitHub URLs. A machine whose repo is private says `"visibility": "private"` and still gives the URL; one not yet published says `"unpublished"`; one whose visibility has not been verified says `"unknown"`. Nothing here may mention a build host, home directory or LAN address; the verify script scans for these.
2. `id` must be the file name stem, `dependsOn` must be closed over the catalog, and persona authority must match (`foreman machinery --check`).
3. Entries describe, they do not duplicate. Link to the repo's own docs rather than copying them. Documentation links are public https URLs.
4. An entry is claimed by a `scope.machine` on a record. An unknown machine id is a warning (`W_MACHINE_UNKNOWN`), so records can name a new machine before it is cataloged.

## Initial catalog

Orchestration and generators: `game-factory`, `game-pipeline`, `audio-build-subsys`, `ai-audio-pipeline`. Tracking and visualization: `gantt-swarm-tracker`, `ontology-graph-visualizer`, `plane-sync`. Formats and ontology: `game-factory-lines`, `ontologic`. Services and registers: `game-factory-gateway`, `game-factory-foreman`. Games (products): `rat-ops`, `adventures-of-dumb-bunny`, `arthurian`, `catxzzon`, `cheesemageddon`, `clubpharmacy`, `pawfall`, `super-mamsclub-fighter`, `shinobi-rx`, `pallet-runner`. The generated table is in [`machinery/README.md`](../machinery/README.md).

Known gaps: the visibility of `game-pipeline` and `ontologic`, and the repo URLs of `shinobi-rx` and `pallet-runner`, are recorded as `unknown` until a human confirms them (13, risk R9).

## Keeping it honest

- `npm run verify` validates every entry, closes the dependency graph and checks the generated README is current.
- The machinist persona's `tool_done` checklist includes "update the machinery entry".
- A pitfall that recurs on one machine (06, K4) is a prompt to add it to that machine's `pitfalls`.
