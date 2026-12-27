# 02. Personas

A persona is a role an agent or human takes while working. It is data (`personas/<id>.persona.json`, schema `schemas/fm.persona.v1.json`), with a generated page (`personas/<id>.md`). The persona's id goes into `author.persona` on every record it writes and decides which status transitions it may perform.

## The six personas

| Persona | Mandate in one line | Writes | Model tier |
|---|---|---|---|
| foreman | Runs the floor: dispatches work, watches the lines, enforces gates, logs operations and incidents | Operation, Incident, Decision, Review | sonnet; haiku for routine logging |
| designer | Decides what the game is and feels like; accepts or rejects what the lines produce; owns each game's `flx.game` mechanics model | Decision, Improvement, Pitfall, Review | sonnet drafts; acceptance is a human call |
| machinist | Maintains the machinery and turns repeated pain into tools | Improvement, Operation, Learning, Pitfall | sonnet, haiku for mechanical edits |
| inspector | Checks the work, hunts regressions, independently verifies fixes | Pitfall, Review, Incident, Learning | sonnet |
| analyst | Mines the register for trends, proposes improvements, produces reports | Metric, Improvement, Learning, Pitfall, Review | sonnet |
| manager | Reads reports and KPIs; approves decisions, budgets and priorities | Decision, Review | a human |

Each persona file also has: `inputs`, `outputs`, `cadence` (events and schedules), `tools`, `collaborates`, `prompts` (a system prompt and named task prompts that can be pasted or loaded by a skill), and `checklists` (named lists with items).

## Archetypes

The six personas are one factory's names for duties that every factory has. The persona file states which duty in `archetype`, and the `fm:persona.*` concept has the matching `fm:archetype.*` concept as `broader`.

| Archetype | Duty | Persona here |
|---|---|---|
| owner | decides what is worth making; approves what costs money or cannot be undone; a person | manager |
| director | decides what the product is and whether the result is good enough | designer |
| supervisor | decides what runs next; holds the gates and the budget; records | foreman |
| maker | produces one part at a station | none: the agent or tool bound to the station |
| inspector | checks what someone else made, against what was asked for | inspector |
| analyst | finds what recurs and proposes, without deciding | analyst |
| toolmaker | keeps the tools working and turns repeated effort into tools | machinist |

A factory for another product keeps the duties and renames the personas. Two rules travel with them: whoever made something does not verify it, and whoever measures does not decide. The archetype grants nothing here; authority is only the table below.

## Authority

Authority is about status transitions only. Anyone may create a record in an initial status for its type (04). The table is enforced by `checkTransition` in `src/lifecycle.mjs` when the record carries `author.persona`, and is cross-checked against each persona file by `foreman personas --check` and by the verify script.

| Persona | May perform |
|---|---|
| foreman | proposed>accepted, proposed>rejected, accepted>in_progress, accepted>applied, in_progress>accepted, in_progress>applied, accepted>rejected, in_progress>rejected, applied>in_progress, rejected>proposed |
| designer | proposed>accepted, proposed>rejected, accepted>in_progress, accepted>applied, in_progress>applied, accepted>rejected, in_progress>rejected, rejected>proposed |
| machinist | accepted>in_progress, accepted>applied, in_progress>accepted, in_progress>applied, applied>in_progress |
| inspector | proposed>accepted, proposed>rejected, applied>verified, applied>in_progress, verified>in_progress, rejected>proposed |
| analyst | none (proposes only) |
| manager | proposed>accepted, proposed>rejected, accepted>rejected, rejected>proposed |

Design intent:

- Only the inspector verifies (`applied>verified`). The persona that did the work never verifies its own work.
- The analyst never changes status; it proposes. This keeps reports honest: the persona that measures does not move the measured.
- The machinist moves its own accepted work forward but cannot accept or reject.
- The manager decides what is worth doing; it does not do or verify it.
- A record whose author has no persona (a plain human or CI) is unrestricted by this table but still bound by the base transition graph (04).
- An unknown persona string is a warning (`W_PERSONA_UNKNOWN`), not an error, so new personas can be tried before the table is updated.

## The designer owns the game mechanics model

Each game keeps a `flx.game` document at `.flx/game.json` (schema and the `gm` vocabulary pack belong to `game-factory-lines`). It lists the game's abilities, each with an `action` that is a `gm:ActionType` concept (for example `gm:parry`), its effects, the abilities that counter it, which module implements it, its status (`idea`, `designed`, `implemented`, `tested`, `tuned`, `cut`) and its tests. The `gm` pack covers combat and offense, defense, movement, stealth, interaction, traversal and social actions, plus effect, resource and gameplay-event types (`gm:ActionType`, `gm:EffectType`, `gm:ResourceType`, `gm:GameplayEventType`).

The designer persona is responsible for keeping that model true:

1. Whenever a mechanic is added, changed or cut, the designer updates `.flx/game.json` in the same change and runs `flx game coverage .flx/game.json`.
2. Every Offense ability has a Defense (or evasion) counter, or a recorded `fm:Decision` saying why not. `flx game coverage` reports the gap `OFFENSE_NO_COUNTER`; the persona's `mechanics_model` checklist and the `update_game_model` task prompt tell the agent to resolve it one of the two ways.
3. The change itself is recorded as a Decision with alternatives; a trap found along the way (an unfair parry window) is recorded as a Pitfall tagged with the `fm:area.gameplay.*` area and the `gm:*` mechanic.

Persona text for the checklist (verbatim in `designer.persona.json`):

- "`.flx/game.json` was updated when a mechanic was added, changed or cut"
- "Every Offense ability has a Defense counter or a recorded Decision explaining why not"
- "Pitfalls about a mechanic carry its `gm:*` tag and an `fm:area.gameplay.*` tag"

Other personas relate to the model like this: the inspector files gameplay Pitfalls against a `gm:` concept and verifies fixes with botplay; the analyst turns `flx game coverage` output and `gm:*` telemetry events into the mechanic-coverage and balance-trend metrics (06, M13 to M16); the machinist maintains the botplay and coverage tooling; the foreman blocks a release when the coverage gate fails.

## How a persona is used

- As a prompt: `foreman personas designer --json` returns the JSON; a skill or an IDE rule loads `prompts.system` and the chosen `prompts.tasks.<name>`.
- As a checklist: the named checklists are meant to be pasted into a PR or handoff.
- As authority: pass `--author agent:<id>:<persona>` (or `--persona`) on write commands; the CLI refuses transitions the persona may not perform (exit 4, `NOT_AUTHORIZED`).

## Adding or changing a persona

1. Edit `personas/<id>.persona.json`; keep `authority.transitions` equal to the table above.
2. Update `AUTHORITY` in `src/lifecycle.mjs` and this document in the same change.
3. `npm run render` regenerates the `.md`; `npm run verify` fails if they are stale or disagree.
4. A brand-new persona id requires a schema enum change and a new `fm:persona.*` concept in the vocab pack (ADR-06).
