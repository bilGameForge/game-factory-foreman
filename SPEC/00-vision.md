# 00. Vision

## One sentence

The foreman is the shop-floor supervisor of the game factory: personas that know how to run it, a catalog of the machinery they run, and one central register where everything they learn is written down so that people and agents can analyze it.

## Why

The factory (`game-factory`, the lines format, the pipelines, the games) already produces large amounts of hard-won knowledge. Today it lives in per-game `docs/LEARNINGS-*.md` files, chat transcripts and people's heads. The same traps are rediscovered game after game: a bundler that cannot follow dynamic imports, a build host whose disk fills, an agent swarm with too many concurrent members, a parry window that feels wrong. Nothing counts how often, what it cost, whether a fix held, or whether an improvement was ever adopted.

The foreman closes that loop: observe, record, analyze, improve, verify.

## What it is made of

1. **Personas** (`personas/`): six roles with a mandate, authority, checklists and ready-to-paste prompts. Foreman, designer, machinist, inspector, analyst, manager.
2. **Machinery** (`machinery/`): a catalog of the repos, tools, services and games, each with an owner, what it consumes and produces, its health checks and known pitfalls.
3. **The register** (`register/`, `src/register.mjs`): an append-only, multi-writer log of operations, pitfalls, learnings, improvements, decisions, incidents, metrics and reviews. Records are FLX `flx.record` documents.
4. **Analyses** (`src/report.mjs`): deterministic metrics and a weekly digest that the analyst and manager personas consume.
5. **Ingest** (`src/ingest/learnings.mjs`): turns existing LEARNINGS markdown into draft records so the history is not lost.

## Who it serves

| Reader | Uses it to |
|---|---|
| A running agent | look up the persona checklist for the job at hand; record a pitfall in one command |
| A human lead | review proposed records, accept or reject, see what is stuck |
| The analyst persona | compute recurrence, time to fix, adoption, cost; propose improvements |
| Management | read the digest and KPIs; approve budget and priorities |
| The pipeline visualizer | overlay operations and incidents on the factory graph using the same FLX format |

## Goals

- G1. Recording must cost one command or one JSON line. If it is harder than writing a note, nobody will do it.
- G2. The register is the single source for analyses. Reports are pure functions of it, reproducible from a copy of the files.
- G3. Many writers (agents on different hosts, humans, CI) can append concurrently without coordination and merge without conflicts.
- G4. History is never rewritten. Corrections are new records that supersede old ones.
- G5. Nothing private enters the register: no secrets, no personal data, no machine names or private paths.
- G6. The format is the same one the pipeline visualizer reads (FLX), so operations and incidents can be drawn on the factory graph.
- G7. Zero runtime dependencies; Node 20 or newer.

## Non-goals

- Not a ticket tracker. Plane remains the project-management system; the foreman maps selected records to Plane items (09) but does not replace it.
- Not a scheduler or executor. The game-factory capability registry runs work; the foreman records what happened and what was learned.
- Not a metrics time-series database. Metric records are sparse, human-meaningful measurements, not per-second telemetry.
- Not an access-control system. The register is a repository of files; who may write is decided by who can push.
- Not the owner of FLX. Schemas and the core vocabulary belong to `game-factory-lines`; the foreman proposes changes there (12, ADR-04).
- Not the owner of the game mechanics ontology (`gm` pack). The foreman records against it.

## Success looks like

- Every pitfall in the existing LEARNINGS files exists as a reviewed record, with a root cause and an area.
- The weekly digest shows recurrence falling and the adoption rate of accepted improvements rising.
- A new game starts with the designer persona's checklist and a `.flx/game.json` from day one, and its mechanic coverage is visible in the digest.
