# 3. Recording and the lifecycle

[Back to the project README](../../README.md) | [Manual index](README.md)

![Record lifecycle](../diagrams/lifecycle/04_record_lifecycle.svg)

## Record types

| Type | Use it for | Initial status |
|---|---|---|
| `operation` | something that was run and how it went | `applied` (or `in_progress`) |
| `pitfall` | a trap that happened or will | `proposed` or `accepted` |
| `learning` | a practice worth keeping | `proposed` or `accepted` |
| `improvement` | a change to make to a process, tool or machine | `proposed` or `accepted` |
| `decision` | a choice with alternatives and rationale | `proposed` or `accepted` |
| `incident` | something that broke and cost time or money (needs a severity) | `in_progress` by default |
| `metric` | a measurement (`--data '{"metric":{"name":..,"value":..}}'`) | `applied` |
| `review` | a periodic review note | `applied` |

Most types need an area tag (`--tags area:build`). Tags are shorthands: `area:build`, `cause:env_drift`, `stack:godot`, `outcome:succeeded`, `detect:smoke`. An unknown tag is refused with the closest names. The vocabulary is in [vocab/fm.vocab.json](../../vocab/fm.vocab.json) and [SPEC/05](../../SPEC/05-taxonomies.md).

## Statuses

`proposed`, `accepted`, `in_progress`, `applied`, `verified`, `rejected`. (`superseded` is derived, never written.) Typical path: proposed, accepted, applied, verified. `rejected` can be reopened to `proposed`.

## Changing a record

Records are never edited. `foreman transition <id> <status>` and `foreman supersede <id> --title ...` each write a new record with a `supersedes` link and a full copy of the fields. `foreman show <id>` prints the chain:

```text
chain: 01MA9N77:proposed -> 01MA9N77:accepted -> 01MA9N77:applied -> 01MA9N77:verified
```

Use the id printed by the last write; only the head of a chain can be superseded.

## Who may do what

With `--persona` (or the third part of `--author`) the foreman checks the move. A Machinist cannot verify:

```text
foreman: NOT_AUTHORIZED: persona machinist may not move applied -> verified
```

Only an Inspector moves `applied` to `verified`. The Analyst can propose but not move anything. Without a persona the move is checked against the status graph only. Complete walkthrough: [how-to](../how-to.md#accept-it-then-fix-and-verify-it). The authority table is in [architecture](../architecture.md#personas-and-handoffs).

## Linking

`--link fixes:<ULID>` ties an improvement to the pitfall it fixes; other relations are `causedBy`, `relatesTo`, `evidence`. The ULID must be the full id.

Next: [chapter 4](04-ingesting-learnings.md).
