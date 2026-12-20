# 5. Reports and KPIs

[Back to the project README](../../README.md) | [Manual index](README.md)

![Report flow](../diagrams/reports/06_report_flow.svg)

```bash
foreman report --since 7d
foreman report --since 14d --format json --out out/report.json
```

The report is a pure function of the register and the clock. Pass `--now ISO` to reproduce an old digest exactly. The window is `[since, until)`: a record written exactly at `until` is not in it.

## Reading the digest

1. **Data quality first**: index diagnostics, invalid lines, forks, drafts awaiting review, stale proposals, and the share of pitfalls with a root cause. If these are bad, distrust what follows.
2. **KPIs**:

| ID | KPI | Meaning |
|---|---|---|
| K1 | Open high/critical items | accepted or in-progress pitfalls, incidents, improvements at high or critical severity |
| K2 | Incident MTTR | median hours from first record to resolved |
| K3 | Time to fix | same for pitfalls and incidents |
| K4 | Recurrence rate | share of keyed pitfalls and incidents that repeat within the recurrence window |
| K5 | Improvement adoption | accepted improvements that reached applied or verified |
| K6 | Incident cost | USD from `x_fm.cost` plus lost minutes at `--rate-per-hour` |
| K7 | Stale proposals | proposals older than `--stale-days` |
| K8 | Operation success rate | succeeded over succeeded, failed and partial |

3. Sections for new records, incidents, open items by severity, recurring pitfalls, improvements, learnings and operations.

`n/a` means "no data", never zero. Formulas: [SPEC/06](../../SPEC/06-analyses-and-reports.md). Further metrics M9 to M16 are specified there.

## Getting numbers that mean something

- Tag operations with `outcome:succeeded|failed|partial|aborted|skipped`; without it K8 stays n/a.
- Put `--data '{"cost":{"usd":N,"minutes_lost":M}}'` on incidents for K6.
- Add `cause:` tags to pitfalls and incidents; recurrence (K4) needs a cause or an explicit `x_fm.key`.

The Analyst reviews the digest and hands it to the Manager, who decides priorities. Next: [chapter 6](06-working-with-the-register.md).
