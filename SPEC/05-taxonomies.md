# 05. Taxonomies (the `fm` vocabulary pack)

The foreman's controlled vocabulary is an FLX vocabulary pack, `vocab/fm.vocab.json` (kind `flx.vocab`, prefix `fm`, extends the core `flx` pack). Records reference its concepts by CURIE in `tags`, for example `fm:area.build`. The pack is validated against lines' `buildRegistry` with no issues (test FLX-03).

Ownership: `game-factory-foreman` owns the `fm` pack. `game-factory-lines` currently bundles a smaller stub `fm` pack (v1.0.0, same prefix); the foreman pack (v1.3.0) is a strict superset of it (same scheme ids, same concept ids), and lines should replace the stub with this file (ADR-05, 09). The `gm` (game mechanics) pack is owned by lines; the foreman only references it.

Tag style: ids are local names (`area.build`); the CURIE adds the prefix (`fm:area.build`). The concept namespace is the first dotted segment, so `fm:area.gameplay.defense` is in the Area scheme and is narrower than `fm:area.gameplay`. Tag the narrowest concept that is true; the parent is implied, and `foreman list --tag fm:area.gameplay` matches children.

The CLI accepts shorthands and resolves them: `area:build`, `area.build`, `cause:env_drift`, a full CURIE, or a unique bare name or alias (for example `tests` resolves to `fm:area.testing`, `bundling` to `fm:area.build.bundling`). An unknown tag is `BAD_INPUT` with the closest names.

## Classes

`OperationalRecord` with the eight record types (`Operation Pitfall Learning Improvement Decision Incident Metric Review`), each an `isA` of `flx:Record`; plus `PersonaRole`, `Machinery`, `Repo`, `Tool`, `Service`, `Product`, `Register`.

## Schemes

### Area (where in the factory it applies)

| Area | Narrower |
|---|---|
| `build` | `build.bundling`, `build.packaging` |
| `assets` | `assets.models_3d`, `assets.sprites`, `assets.textures` |
| `audio` | `audio.music`, `audio.sfx` |
| `art` | `art.rendering`, `art.ui` |
| `design` | `design.level` |
| `gameplay` | `gameplay.combat`, `gameplay.defense`, `gameplay.movement`, `gameplay.stealth`, `gameplay.interaction`, `gameplay.balance`, `gameplay.feel` |
| `testing` (alias `tests`) | `testing.smoke`, `testing.balance` |
| `tooling`, `automation`, `observability` | |
| `agents` | `agents.orchestration`, `agents.model_choice` |
| `cost`, `docs`, `release`, `process`, `infra`, `security` | `release.web`, `release.platforms` |

### Gameplay area

`fm:area.gameplay` is for anything about how the game plays rather than how it is built or what it looks like:

| Concept | Covers |
|---|---|
| `gameplay.combat` | offense, attacks, hit and hurt boxes, damage, combos, projectiles |
| `gameplay.defense` | block, parry, dodge, i-frames, armor, counters, guard rules |
| `gameplay.movement` | walk, run, jump, climb, traversal, camera-relative control |
| `gameplay.stealth` | detection, alert levels, hiding, takedowns, distraction |
| `gameplay.interaction` | pickups, doors, crafting, dialogue, deliveries, objectives |
| `gameplay.balance` | difficulty, tuning, win rates, economy and resource curves |
| `gameplay.feel` | hit-stop, screen shake, input buffering, animation timing, responsiveness |

### Using `gm:` concepts alongside `fm:`

Records MAY tag concepts from the `gm` pack (owned by lines) to say which mechanic they are about. The pack's concept ids are namespaced by scheme, so a parry is `gm:action.defense.parry`, a stealth takedown is `gm:action.stealth.takedown`, a gameplay event type is for example `gm:hit` or `gm:parried`. Discussions and the persona prompts abbreviate this as "`gm:parry`"; the canonical tag is the full concept id. A gameplay record SHOULD carry one `fm:area.gameplay.*` tag and at least one `gm:` tag, for example:

```json
{"type":"fm:Pitfall","title":"Parry window too tight on the first boss","tags":["fm:area.gameplay.defense","fm:area.gameplay.feel","gm:action.defense.parry","fm:cause.design_flaw","fm:detect.playtest"]}
```

Until the lines `gm` pack is vendored, the foreman validates a `gm:` tag by shape only (a CURIE with prefix `gm`). Once `vendor/flx` includes the pack, validation SHOULD check the concept exists (roadmap P2). The `gm` pack's four record-adjacent schemes are `ActionType` (movement, offense, defense, stealth, interaction, traversal and narrative branches), `EffectType`, `ResourceType` and `GameplayEventType`.

### RootCause (`fm:cause.*`)

`spec_gap contract_drift design_flaw tooling_defect env_drift api_change external_dependency misconfiguration test_gap knowledge_gap process_gap human_factor resource_limit concurrency data_quality`. Fifteen concepts. One root cause per Pitfall or Incident; pick the deepest honest one. Required before an Incident reaches `applied`.

### Stack (`fm:stack.*`)

`godot bevy threejs blender node python rust web meshy ffmpeg chrome imagemagick`.

### Detection (`fm:detect.*`)

How it was found: `unit_test ci smoke bot review visual playtest user_report tooling_check`. `user_report` marks an escape (06, M12).

### Outcome (`fm:outcome.*`)

For Operations: `succeeded failed partial aborted skipped`.

### PitfallCategory (`fm:pitfall.*`)

`cost credentials tooling quality process security flaky performance`. Optional second axis; compatible with lines' stub pack.

### Persona (`fm:persona.*`), MachineRole (`fm:role.*`), Severity, Status

- Persona: `foreman designer machinist inspector analyst manager`.
- Archetype (`fm:archetype.*`): `owner director supervisor maker inspector analyst toolmaker`. Each persona concept has its archetype as `broader`.
- MachineRole: `orchestrator generator builder tracker visualizer gateway register format pm product` (03).
- Severity: `low medium high critical`. Severity is also a record field; the scheme exists so reports can group by concept.
- Status: the seven statuses, for display and for the visualizer overlay.

## State mappings for the visualizer

The pack declares `stateMappings` from `fm.record` statuses to FLX canonical states so the visualizer can show records on stations:

| fm.record status | canonical state |
|---|---|
| proposed | planned |
| accepted | queued |
| in_progress | running |
| applied | succeeded |
| verified | succeeded |
| rejected | cancelled |
| superseded | none (not drawn) |

## Rules for changing the pack

1. Adding a concept is a minor version bump. Renaming or removing one is a major bump and needs a migration note in `CHANGELOG.md`; records are never rewritten, so a retired id stays in old records and the pack keeps it as a deprecated alias of its replacement.
2. Every concept has a label and a definition. Areas and causes need a definition that lets two people agree which one applies.
3. `npm run verify` sanity-checks the pack, and test FLX-03 builds the registry with the lines validator (when the sibling repo is present) and fails on any error-level issue.
4. Lines and the foreman release the pack together: copy `vocab/fm.vocab.json` over lines' stub in one change (09).
