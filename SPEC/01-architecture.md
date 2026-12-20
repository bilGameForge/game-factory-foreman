# 01. Architecture

## Components

```mermaid
flowchart LR
  subgraph People_and_agents[Writers]
    A1[agent on host A]
    A2[agent on host B]
    H[human]
    CI[CI job]
  end
  subgraph Foreman[game-factory-foreman]
    CLI[bin/foreman]
    REG[src/register.mjs]
    ING[src/ingest/learnings.mjs]
    REP[src/report.mjs]
    CAT[personas/ and machinery/]
    VOC[vocab/fm.vocab.json]
  end
  subgraph Store[Files]
    R1[(register/records/WRITER.jsonl)]
    R2[(repo/.flx/records/WRITER.jsonl)]
    IDX[(register/index.json, derived)]
  end
  LES[game-factory-lines: schemas, gm pack, flx game coverage]
  VIS[ontology-graph-visualizer]
  PL[plane-sync / Plane]
  GF[game-factory capabilities and skills]

  A1 --> CLI
  A2 --> CLI
  H --> CLI
  CI --> CLI
  CLI --> REG
  CLI --> ING
  CLI --> REP
  REG --> R1
  REG --> R2
  R1 --> REG
  R2 --> REG
  REG --> IDX
  IDX --> REP
  CAT --> CLI
  VOC --> REG
  LES -. vendor/flx .-> REG
  GF -->|skills call foreman| CLI
  REP -->|digest, KPIs| H
  IDX -->|fm.record overlay| VIS
  IDX -->|selected records| PL
```

## Data flow

1. A writer calls `foreman record ...` (or appends a valid JSON line itself). The record is validated, redacted if asked, and appended to `<records-dir>/<writer>.jsonl`. One writer, one file, append only.
2. `foreman index` (or any read command) reads every configured source, validates each line, merges, resolves supersede chains and produces an in-memory index. `register/index.json` is a derived cache and is not committed.
3. `foreman report` reads the index and computes metrics. The same files always give the same report for the same `--now`.
4. Optional exporters (09) project the index into Plane items and visualizer events.

## Storage layout

| Path | Contents | Committed |
|---|---|---|
| `register/records/<writer>.jsonl` | the central register, one file per writer | yes (when the register is shared) |
| `<repo>/.flx/records/<writer>.jsonl` | records a game or tool repo keeps locally | in that repo |
| `register/sources.json` | extra record directories to merge (`{"sources":[{id, path, repo?}]}`, paths relative to the register directory) | optional |
| `register/sources.local.json` | machine-specific sources | no (gitignored) |
| `register/redact.local.json` | extra host and path names to redact | no (gitignored) |
| `register/index.json` | derived index | no (gitignored) |
| `personas/*.persona.json` + `.md` | persona definitions and generated pages | yes |
| `machinery/*.machine.json` + `README.md` | catalog and generated table | yes |
| `vocab/fm.vocab.json` | the `fm` pack | yes |
| `schemas/fm.*.v1.json` | schemas for the foreman-local document kinds | yes |
| `vendor/flx/` | copied schemas and validator from lines | yes, after sync |

## Document kinds

`flx.record` is a core FLX kind and is what the register stores. The foreman also defines four foreman-local kinds that are not (yet) part of the FLX schemas: `fm.persona`, `fm.machine`, `fm.index`, `fm.report`. They are plain JSON with `flx: 1` and a `kind`, validated by schemas in this repo. ADR-04 proposes upstreaming them.

## Trust boundaries

- Writers are trusted to be honest but not trusted to be careful. Every write path validates and can redact. A line that fails validation is excluded from the index with a diagnostic, never fatal.
- The register is public-safe by construction (G5). Redaction rules are code (`src/util.mjs`); site-specific names come from the environment or untracked local files at run time.
- Ingested records are always `proposed` with `x_fm.needsReview`. Only a human or an authorized persona moves them forward.

## Determinism

All reads sort by `(t, id)`; all JSON written by the index is key-sorted where order is not meaningful; ULIDs are monotonic per factory. Reports take an explicit `now`. This makes the index and the digest byte-identical across machines for the same inputs and makes the merge order-independent (04).
