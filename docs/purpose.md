# Purpose

[Back to the project README](../README.md) | [Docs index](README.md)

## The problem

The game factory (the orchestrator, the FLX format, the pipelines and the games) produces hard-won knowledge faster than it keeps it. Pitfalls live in per-game `LEARNINGS*.md` files, in chat transcripts and in people's heads. The same trap, a bundler that cannot follow a dynamic import or a build host that fills its disk, is found again in the next game. Nobody can say how often it recurs, how long fixes take, or whether a "fix" was ever checked.

## What the foreman is

A shop-floor supervisor made of three parts, plus tools that read them:

- **Personas**: six roles (Foreman, Designer, Machinist, Inspector, Analyst, Manager), each with a mandate, a list of statuses it may set, checklists and a ready-to-paste prompt.
- **Machinery catalog**: one JSON file per repo, tool, service or game the personas operate (21 today), with owner, health checks and known pitfalls.
- **Central register**: an append-only, multi-writer log of FLX `flx.record` documents with the foreman payload under `x_fm`.
- **Ingest, index and report**: turn LEARNINGS markdown into draft records, merge all writers into one index, and compute a weekly digest of eight KPIs.

The loop it supports: **observe, record, analyze, improve, verify.**

## Tenets

1. **Append only.** A record is never edited. A change is a new record that supersedes the old one. History is the audit trail.
2. **Many writers, no coordination.** One file per writer; the index merges them order-independently and reports forks, collisions and bad lines instead of failing.
3. **Authority is explicit.** Only an Inspector moves a fix from `applied` to `verified`. The Analyst proposes but never moves a status.
4. **Public-safe by construction.** A record with a secret, personal data, host name or private path is refused (or rewritten with `--redact`). The repository is scanned for the same on every `npm run verify`.
5. **Pure analysis.** Reports are functions of the register and an explicit clock. The same input gives the same digest.
6. **Zero runtime dependencies.** Node standard library only.
7. **Data, not code, for knowledge.** Personas, machinery and vocabulary are JSON; Markdown pages are generated from them.

## Non-goals

- It does not run builds, dispatch agents or enforce gates; it records that they happened and what was learned.
- It does not edit sibling repositories. Proposals for them go in [SPEC/09](../SPEC/09-integration.md).
- It is not a database or a service. HTTP and MCP surfaces are specified but not built ([SPEC/11](../SPEC/11-roadmap.md), P4).
- It does not guess root causes: ingested drafts carry no `cause` tag until a human adds one.
- It does not delete records. A mistaken record is superseded with a blanked body ([SPEC/04](../SPEC/04-register.md#retention)).

## Threat model and trust boundaries

| Boundary | Risk | Control |
|---|---|---|
| Writers to the register | a record leaks a token, e-mail, home path or LAN address into a public repo | `validateRecord` rejects built-in secret and path patterns (`E_PRIVACY`); `--redact` rewrites instead; site names come from `FOREMAN_REDACT_HOSTS` / `FOREMAN_REDACT_PATHS` or an untracked `register/redact.local.json`, never from a committed file |
| LEARNINGS markdown to drafts | untrusted prose becomes records | the parser is deterministic and conservative; every string is redacted; drafts are `proposed` and flagged `needsReview` |
| Persona authority | an agent promotes its own work | with a persona set, the transition must be in that persona's authority list (`NOT_AUTHORIZED`, exit 4) |
| Shared files | two writers with the same name collide on merges | one writer name per file; id collisions and forks are surfaced in the index |
| Vendored FLX | local edits drift from the owner's schemas | `scripts/sync-flx.mjs --check` fails on local edits and unpulled upstream changes |
| This repository | private material committed | `npm run verify` scans every file |

What is **not** protected: the persona is a claim made on the command line (`--persona`, `--author`), not an authenticated identity. The register is trusted-collaborator data, reviewed through git, not a security boundary.

See also [SPEC/01 (trust boundaries)](../SPEC/01-architecture.md) and [SPEC/13 (risks)](../SPEC/13-risks.md).
