# 06. Analyses and reports

All metrics are pure functions of the index and records (`src/report.mjs`, `computeReport`). They take an explicit `now`; the same register and `now` always give the same numbers. Every figure in a report comes with its sample size `n`, and "n/a" is printed when there is nothing to divide.

## Definitions used below

- **Chain**: the records linked by supersedes (04). Metrics are computed per chain, using the head record's current content.
- **t0 of a chain**: the `t` of its oldest record (by time, then id).
- **firstAt[status]**: the earliest `t` in the chain at which a record had that status. Reopening does not reset it.
- **Resolved at**: `firstAt.applied`, else `firstAt.verified`.
- **Window**: `[since, until)`, half open. Default `until = now` and `since = until - 7 days`.
- **Created in window**: chains whose t0 is in the window.
- **Hours**: `(later - earlier) / 3600000`.
- **Median**: the middle value, mean of the two middle values for an even count. **p90**: nearest rank.
- **Rounding**: one decimal (`round1`).

## KPIs (shown in every digest)

| Id | Name | Formula | Unit |
|---|---|---|---|
| K1 | Open high/critical items | count of chains whose head type is Pitfall, Incident or Improvement, head status in `accepted`, `in_progress` (proposed is not open), severity `high` or `critical` | items |
| K2 | Incident MTTR (median) | median of `resolvedAt - t0` over Incident chains resolved in the window | hours |
| K3 | Time to fix (median) | same over Pitfall and Incident chains resolved in the window; also reports p90 | hours |
| K4 | Recurrence rate | over Pitfall and Incident chains created in the last `recurrenceDays` (default 90) up to `now` that have a recurrence key: `100 * (sum of group sizes for groups of 2 or more) / (keyed chains)` | % |
| K5 | Improvement adoption | cohort = Improvement chains that ever reached `accepted`; `100 * (cohort heads in applied or verified) / cohort size` | % |
| K6 | Incident cost in window | sum over Incident chains created in the window of `x_fm.cost.usd` plus `minutes_lost / 60 * ratePerHour` (the rate is a parameter, default 0) | USD |
| K7 | Stale proposals | chains whose head is `proposed` and older than `staleDays` (default 14) at `now` | records |
| K8 | Operation success rate | over Operations created in the window: `100 * succeeded / (succeeded + failed + partial)`; aborted, skipped and untagged are excluded from the denominator | % |

**Recurrence key.** `x_fm.key` if present; otherwise, if the head has an `fm:cause.*` tag, `<machine or repo or "-">|<cause>|<first fm:area.* tag, default area.process>`; otherwise no key (counted as "unkeyed" and reported, never guessed). Chains sharing a key form a group. A **regression** is a keyed chain that was created after another chain with the same key had reached `verified`.

## Further metrics

| Id | Name | Formula |
|---|---|---|
| M9 | Learning incorporation | same cohort logic as K5, over Learning chains |
| M10 | Verification rate | `100 * (adopted improvements verified) / (adopted improvements)`; the share of fixes that an inspector independently confirmed |
| M11 | Review latency | median hours from t0 to the first `accepted` or `rejected`, over chains created in the window that have one; also the count that have none |
| M12 | Escape rate | among Pitfall and Incident chains created in the window that carry a detection tag: `100 * (detect.user_report) / (all with a detection tag)` |
| M13 | Mechanic coverage | per game, from `flx game coverage .flx/game.json`: per `gm:ActionType` branch ability counts, `implementedPct` and `testedPct` (shares of live abilities in `implemented/tested/tuned` and `tested/tuned`), and abilities without tests. Recorded as `fm:Metric` records (below) |
| M14 | Counter coverage | per game: the number of `OFFENSE_NO_COUNTER` gaps in `flx game coverage` (offense abilities with no live defense or evasion counter), and how many of them have a recorded `fm:Decision` tagged with that ability's `gm:` concept |
| M15 | Balance trend | per game and mechanic, from `gm:` gameplay telemetry events in botplay and playtest runs; weekly series of: hit rate = `hit / (hit + blocked + parried + whiffed)`, parry rate = `parried / (hit + blocked + parried + whiffed)`, deaths per run, median run duration. A trend is flagged when the latest week differs from the median of the previous four by more than 20 percent and `n` is at least 30 events |
| M16 | Mechanic load | per `gm:` tag: counts of head Pitfalls, Learnings, Decisions and Improvements carrying it (the table in the digest), and per `fm:area.gameplay.*` area |

M1 to M8 do not exist; K1 to K8 are the first eight metrics.

### Data quality (always printed first)

Index diagnostics by level, invalid lines, duplicate groups, forks, chains awaiting human review (`x_fm.needsReview`), stale proposals, cause coverage (`100 * (Pitfall/Incident heads with an `fm:cause.*` tag) / (Pitfall/Incident heads)`), machine coverage (`100 * (heads with scope.machine) / heads`) and unkeyed pitfalls. A KPI is only as good as these.

## Mechanic coverage and balance trends (M13 to M16)

Inputs:

- `flx game coverage <game.json>` output (lines, `src/game.mjs`): `{game, totals{abilities, entities, byStatus, implementedPct, testedPct}, branches[{concept, abilities, statuses, withoutTests}], unbranched, gaps[{code, ability, message}]}`. Gap codes: `OFFENSE_NO_COUNTER`, `ABILITY_NO_TESTS`, `STATUS_IDEA_ONLY`, `EMPTY_BRANCH` (info).
- Gameplay telemetry: FLX `flx.event` documents whose type is a `gm:GameplayEventType` concept (`hit blocked parried whiffed ko death respawn detected alerted lost_track pickup crafted delivered objective_completed mission_won mission_failed unlock_applied fell stunned hazard_smashed jumped climbed dodged`), emitted by botplay and playtest runs.

How they enter the register: the analyst persona's `mechanics_report` task runs the coverage command and the telemetry roll-up and writes one `fm:Metric` per game per week, with `x_fm.metric = {name, value, unit}`:

| Metric name | Value | Unit |
|---|---|---|
| `mechanics.implemented_pct` | `totals.implementedPct` | percent |
| `mechanics.tested_pct` | `totals.testedPct` | percent |
| `mechanics.offense_no_counter` | count of `OFFENSE_NO_COUNTER` gaps | count |
| `balance.parry_rate` / `balance.hit_rate` | as M15 | ratio |

with `scope.repo` set, `factory` set to the game id and tags `fm:area.gameplay.balance` and the relevant `gm:` concept. The digest's gameplay section then plots these series and lists gaps that persisted for two weeks or more. M16 already ships in the CLI report; M13 to M15 are specified here and implemented in roadmap P3.

Interpretation rules for the analyst: a falling `hit_rate` with a rising `parry_rate` after a tuning change is a balance shift to be confirmed with a human playtest, not an automatic defect; an Offense ability without a counter and without a Decision is always a finding.

## Report templates

### Weekly digest (`foreman report --since 7d`, Markdown)

Sections, in order: title with the date range; one line of register size; **Data quality**; **KPIs** (table of K1 to K8 with n); **New this period** (counts by type and a table of up to 25 new records sorted by severity then id); **Incidents** (new, by severity, resolved, median time to resolve, cost, open ids); **Open items by severity** and unreviewed proposals; **Recurring pitfalls** (table of key, count, examples, and regressions); **Improvements** (accepted, applied, verified, median accept-to-apply, applied this period); **Learnings**; **Operations** (outcome counts and success rate); **Gameplay mechanics** (records by gameplay area, and the M16 table: Mechanic, Pitfalls, Learnings, Decisions, Improvements); **Oldest proposals awaiting review** (up to five); a footer with the generation time and a pointer to this document. `--format json` returns the same data as an `fm.report` document.

### Manager one-pager (analyst writes it as an `fm:Review`)

1. Headline: one sentence on the state of the factory.
2. Five numbers: K1, K2, K4, K5, K7, each with the previous week.
3. Decisions needed: proposals older than the stale threshold and proposed Decisions, with one line each.
4. Risks: open high or critical items and regressions.
5. Spend: K6 and cost by area.
6. Gameplay: M13 and M14 per active game, and any flagged M15 trend.

### Incident post-mortem (inspector writes it into the Incident body)

Impact (who, how long, cost); timeline (from the chain); detection (tag, and whether it was an escape); root cause (tag and prose); fix and verification (links, `fixes`); what would have caught it earlier; follow-up Improvements (linked with `causedBy`).

### Monthly analysis (analyst, `fm:Review` plus `fm:Improvement` proposals)

Top five recurring keys with their cost; improvements accepted but never applied for more than 30 days; areas with rising incident counts; machines with the most pitfalls; proposals for new gates or tools, each as a proposed Improvement linked to the evidence records.

## Reproducing a number

Every figure in a report can be recomputed from the files: `foreman list --json --all` gives the chains' records; `foreman show <id> --json` gives a chain timeline; the formulas above are the whole definition. Tests RPT-01 to RPT-13 pin each formula with a hand-computed fixture (10).
