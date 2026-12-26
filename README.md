<p align="center"><img src="docs/assets/logo.svg" alt="Game Factory Foreman" width="900"></p>

# game-factory-foreman

> **Bootstrap first.** Before using Game Factory tools in any game, read the [Game Factory Handbook](https://github.com/bilGameForge/game-factory-handbook#readme) and its [agent instructions](https://github.com/bilGameForge/game-factory-handbook/blob/main/AGENTS.md). Use its catalog to select tools, then follow the local setup instructions.

<!-- game-skills:start -->
## Game skills: everything stays coordinated

This applies to people and AI agents alike. Skills for this game factory live in [game-skills](https://github.com/bilGameForge/game-skills). Planned skill: `record-game-learnings`, built on the register here.

When you change a command, flag, format, paid behaviour or workflow here, update the skills that describe it in [game-skills](https://github.com/bilGameForge/game-skills) and this repo's [handbook](https://github.com/bilGameForge/game-factory-handbook) page in the same working session. If you cannot, write "game-skills update needed" or "Handbook update needed" in your pull request or checkpoint.

Check the [skill catalog](https://github.com/bilGameForge/game-skills/blob/HEAD/docs/CATALOG.md) before writing a new skill. New game skills go in game-skills, not here.
<!-- game-skills:end -->

The shop-floor supervisor of the game factory: **personas** that know how to run it, a **catalog of the machinery** (repos, tools, services, games) they operate, and a **central register** where operations, pitfalls, learnings, improvements, decisions and incidents are recorded for analysis by the people and agents who run the factory and by management.

Records are FLX (`flx/1`) `flx.record` documents, the same data format the pipeline visualizer reads, so activity can be drawn on the factory graph.

Status: 0.1.0, skeleton. The specification is complete ([`SPEC/`](SPEC/README.md)); the register, LEARNINGS ingester, report and CLI work and are tested. HTTP and MCP surfaces, Plane projection and the visualizer overlay are specified but not built (roadmap P4).

![Personas, handoffs and the register](docs/diagrams/personas/03_persona_handoffs.png)

*Six personas read and write one append-only register. The full set of figures is in the [diagram gallery](docs/diagrams/README.md).*

## Getting Started

Node 20 or newer, no dependencies. Step-by-step with expected output: [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md).

```bash
npm run verify                          # repository checks + all tests
alias foreman='node bin/foreman'

foreman personas                        # the six personas
foreman personas designer --json        # prompts, checklists, authority
foreman machinery                       # 21 machines: repos, tools, services, games

foreman record pitfall --title "Bundler cannot follow dynamic import" \
  --body "The shipped bundle booted with missing modules." \
  --tags area:build,cause:tooling_defect --scope machine=game-factory \
  --author agent:me:inspector --redact
foreman list --status proposed
foreman transition <id> accepted --author human:me
foreman report --since 7d               # weekly digest (Markdown), --format json for data

foreman ingest learnings ../game-factory/docs/LEARNINGS*.md --dry-run --repo bilGameForge/game-factory
```

Every command takes `--json` and returns `{ok, data, error, next}`; exit codes are 0 ok, 1 failed, 2 bad input, 3 not found, 4 conflict ([SPEC/08](SPEC/08-interfaces.md)).

## Documentation

| Read this | For |
|---|---|
| [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) | prerequisites, install, verify, first record |
| [docs/purpose.md](docs/purpose.md) | the problem, tenets, non-goals, trust boundaries |
| [docs/architecture.md](docs/architecture.md) | layers, data formats, decisions, every system diagram |
| [docs/running.md](docs/running.md) | CLI reference, environment, exit codes, JSON envelope |
| [docs/how-to.md](docs/how-to.md) | copy-paste recipes with real output |
| [docs/usermanual/](docs/usermanual/README.md) | the user manual, seven chapters |
| [docs/diagrams/](docs/diagrams/README.md) | gallery of every figure |
| [SPEC/](SPEC/README.md) | the full specification and decision records |

## What is here

| Path | What |
|---|---|
| `SPEC/` | the specification: vision, architecture, personas, catalog, register, taxonomies, analyses, ingest, interfaces, integration, test plan, roadmap, decisions, risks |
| `personas/` | six personas (foreman, designer, machinist, inspector, analyst, manager) as JSON plus generated pages |
| `machinery/` | one JSON file per machine plus a generated table |
| `register/` | the shared register: `records/<writer>.jsonl` (see its README) |
| `vocab/fm.vocab.json` | the `fm` FLX vocabulary pack: areas (including gameplay), causes, stacks, detection, outcomes |
| `schemas/` | schemas for the foreman-local kinds `fm.persona` and `fm.machine` |
| `src/` | `register.mjs` (records, lifecycle, index), `ingest/learnings.mjs`, `report.mjs`, `cli.mjs`, helpers |
| `bin/foreman` | the CLI |
| `scripts/` | `verify.mjs`, `render-docs.mjs`, `sync-flx.mjs` |
| `vendor/flx/` | copy of lines' schemas and validator (not synced yet; see its README) |
| `examples/seed-register/` | dry-run output of the ingester over the existing LEARNINGS files (example only) |
| `test/` | `node --test` suites |

## Ideas in one minute

- **Append only.** A record is never edited. A change is a new record that supersedes the old one; "superseded" is derived by the index.
- **Many writers, no coordination.** One file per writer; the index merges them in an order-independent way and reports forks, collisions and bad lines instead of failing.
- **Personas have authority.** Only an inspector verifies a fix; the analyst proposes but never moves status.
- **Public-safe by construction.** Records with secrets, personal data, host names or private paths are refused (or rewritten with `--redact`).
- **The designer owns the game mechanics model** (`.flx/game.json`), and every Offense ability needs a Defense counter or a recorded Decision why not; records can tag `gm:` mechanic concepts.
- **Reports are pure functions** of the register and an explicit clock (K1 to K8 and M9 to M16, defined in [SPEC/06](SPEC/06-analyses-and-reports.md)).

## Relationship to the other repositories

Part of the game factory family: [game-factory](https://github.com/bilGameForge/game-factory) (orchestrator), [game-factory-lines](https://github.com/bilGameForge/game-factory-lines) (FLX format), [game-factory-gateway](https://github.com/bilGameForge/game-factory-gateway) (mesh router) and [game-factory-handbook](https://github.com/bilGameForge/game-factory-handbook) (the handbook for all of them).

`game-factory-lines` owns the FLX format and the `gm` mechanics pack; this repository owns the `fm` pack. `game-factory` is the orchestrator whose skills would call the foreman. Proposals for each are in [SPEC/09](SPEC/09-integration.md); nothing here edits another repository.

## License

Apache-2.0, see [LICENSE](LICENSE).

<!-- game-factory-handbook:start -->
## Game toolchain

From the parent of both checkouts, use the [handbook bootstrap](https://github.com/bilGameForge/game-factory-handbook/tree/docs/game-bootstrap/bootstrap) with Node 20+ to check this repository offline.

`node game-factory-handbook/scripts/bootstrap.mjs status --repo game-factory-foreman`

Inside this checkout, follow these steps.

Inspect the six personas with `node bin/foreman personas`. Foreman records decisions and incidents in an append-only FLX register.
<!-- game-factory-handbook:end -->
