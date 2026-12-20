# game-factory-foreman: specification

Index and reading order. Everything here is normative unless marked "proposal" (a change another repo would have to adopt).

| # | Document | Read it for |
|---|---|---|
| 00 | [Vision](00-vision.md) | what the foreman is, who it serves, goals and non-goals |
| 01 | [Architecture](01-architecture.md) | components, data flow, storage layout, trust boundaries |
| 02 | [Personas](02-personas.md) | the six personas, their authority table, designer ownership of `flx.game` |
| 03 | [Machinery catalog](03-machinery-catalog.md) | what a machine entry is, the schema field table, how entries stay honest |
| 04 | [Register](04-register.md) | record model, lifecycle, append-only and supersedes rules, multi-writer merge, index algorithm, retention, privacy |
| 05 | [Taxonomies](05-taxonomies.md) | the `fm` vocab pack: areas (with gameplay), causes, stacks, detection, outcomes |
| 06 | [Analyses and reports](06-analyses-and-reports.md) | metric formulas K1 to K8, M9 to M16, report templates |
| 07 | [Ingest](07-ingest.md) | the LEARNINGS markdown parser: rules, classification, edge cases |
| 08 | [Interfaces](08-interfaces.md) | CLI, HTTP and MCP surface, envelope, exit codes |
| 09 | [Integration](09-integration.md) | proposals for each existing repo, Plane mapping, visualizer overlay |
| 10 | [Test plan](10-test-plan.md) | case ids and what they pin down |
| 11 | [Roadmap](11-roadmap.md) | phases P0 to P5 with exit criteria |
| 12 | [Decisions](12-decisions.md) | ADRs with the alternatives that were rejected |
| 13 | [Risks](13-risks.md) | what can go wrong and what we do about it |

Suggested order for a newcomer: 00, 01, 04, 02, 06, then the rest as needed.

Conventions used throughout:

- "MUST", "SHOULD", "MAY" are used in the RFC 2119 sense.
- The data format is FLX (`flx/1`), owned by `game-factory-lines`. The foreman adds the `fm` vocabulary pack and keeps its own payload under `x_fm`.
- Times are ISO-8601 UTC with milliseconds. Ids are ULIDs. References to records are `record:<ULID>`.
- Examples use sibling-relative paths such as `../game-factory-lines`. No host names, user names or private paths appear in this repository.
