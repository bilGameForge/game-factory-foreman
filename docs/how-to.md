# How-to recipes

[Back to the project README](../README.md) | [Docs index](README.md)

All recipes were run against a scratch register (`--register reg`) with `--now` set so the output is reproducible. Ids and paths differ on your machine. Set a shell helper so you do not repeat the register:

```bash
alias foreman='node bin/foreman'
```

## Record a pitfall

```bash
foreman record pitfall --title "Bundler cannot follow dynamic import" \
  --body "The shipped bundle booted with missing modules." \
  --tags area:build,cause:tooling_defect --scope machine=game-factory \
  --author agent:demo:inspector --redact --register reg
```

```text
wrote 01MA9N7730Q1NVF3G4RE37JCAV (fm:Pitfall, proposed) to reg/records/demo-inspector.jsonl
```

## Accept it, then fix and verify it

A Foreman accepts the pitfall; a Machinist records the improvement that fixes it and applies it; an Inspector verifies.

```bash
foreman transition 01MA9N7730Q1NVF3G4RE37JCAV accepted --author human:demo:foreman --persona foreman --reason "reproduced twice" --register reg
foreman record improvement --title "List dynamic imports in bundler config" --tags area:build \
  --scope machine=game-factory --author agent:demo:machinist \
  --link fixes:record:01MA9N7730FP5XANYQ6PPM7WBP --register reg
```

```text
wrote 01MA9N7730FP5XANYQ6PPM7WBP (fm:Pitfall, accepted) to reg/records/demo-foreman.jsonl
wrote 01MA9N77305H040A907PREBASZ (fm:Improvement, proposed) to reg/records/demo-machinist.jsonl
```

Note the link uses the id of the *head* (the accepted record). Continue the chain:

```bash
foreman transition 01MA9N77305H040A907PREBASZ accepted --author human:demo:foreman --persona foreman --register reg
foreman transition 01MA9N77305R7JJ92SEE2MVKYM applied --author agent:demo:machinist --persona machinist --evidence run:build-4182 --register reg
foreman transition 01MA9N7730HHVG6469HPNYEGMN verified --author agent:demo:machinist --persona machinist --register reg
```

```text
wrote 01MA9N77305R7JJ92SEE2MVKYM (fm:Improvement, accepted) to reg/records/demo-foreman.jsonl
wrote 01MA9N7730HHVG6469HPNYEGMN (fm:Improvement, applied) to reg/records/demo-machinist.jsonl
foreman: NOT_AUTHORIZED: persona machinist may not move applied -> verified
```

(The last command exits 4.) Each transition prints the id of the new head; use it for the next step. The Inspector does it:

```bash
foreman transition 01MA9N7730HHVG6469HPNYEGMN verified --author agent:demo:inspector --persona inspector --evidence run:smoke-4190 --register reg
foreman show 01MA9N7730PJTSH02BWY5DPA15 --register reg
```

```text
wrote 01MA9N7730PJTSH02BWY5DPA15 (fm:Improvement, verified) to reg/records/demo-inspector.jsonl
01MA9N7730PJTSH02BWY5DPA15  fm:Improvement  verified
List dynamic imports in bundler config

tags: fm:area.build
chain: 01MA9N77:proposed -> 01MA9N77:accepted -> 01MA9N77:applied -> 01MA9N77:verified
```

## List what is current, and what ever existed

```bash
foreman list --register reg
foreman list --all --register reg
```

```text
01MA9N7730  Improvement verified    -        List dynamic imports in bundler config
01MA9N7730  Pitfall     accepted    -        Bundler cannot follow dynamic import
2/2 record(s)
```

`--all` adds the superseded intermediate records (six lines in this example).

## Record an operation and an incident with cost

```bash
foreman record operation --title "Nightly build" --tags area:build,outcome:succeeded --author agent:demo:foreman --persona foreman --register reg
foreman record incident --title "Release bundle shipped blank" --severity high --tags area:release \
  --scope machine=catxzzon --data '{"cost":{"usd":12,"minutes_lost":90}}' \
  --author agent:demo:foreman --persona foreman --register reg
foreman list --type incident --register reg
```

```text
wrote 01MAEK3380Q524M0W8JXS9N1M8 (fm:Operation, applied) to reg/records/demo-foreman.jsonl
wrote 01MAEK4XV0E612E4M010404XDR (fm:Incident, in_progress) to reg/records/demo-foreman.jsonl
01MAEK4XV0  Incident    in_progress high     Release bundle shipped blank
1/1 record(s)
```

## Raise the severity of a record

```bash
foreman supersede 01MA9RK8401QM794ED8RYERWTP --severity high --reason "caused a blank canvas in release" --register reg
```

```text
wrote 01MABX8GM07S482M33A97FJ4G1 (fm:Pitfall, proposed) to reg/records/cli.jsonl
```

## Import LEARNINGS files

Given `docs/LEARNINGS-DEMO.md` with a "Traps" and a "What worked" section:

```bash
foreman ingest learnings docs/LEARNINGS-DEMO.md --dry-run --repo bsommers/demo --register reg
foreman ingest learnings docs/LEARNINGS-DEMO.md --repo bsommers/demo --register reg
foreman ingest learnings docs/LEARNINGS-DEMO.md --repo bsommers/demo --register reg
```

```text
dry run: 2 record(s) from 1 file(s) (1 pitfalls, 1 learnings, 0 skipped, 0 redactions)
2 record(s) from 1 file(s) (1 pitfalls, 1 learnings, 0 skipped, 0 redactions) -> reg/records/ingest.jsonl
0 record(s) from 1 file(s) (0 pitfalls, 0 learnings, 2 skipped, 0 redactions) -> reg/records/ingest.jsonl
```

The third run adds nothing: each entry's provenance key is already in the register. Review the drafts with `foreman list --status proposed`.

## Preview ingest of the real game-factory files

```bash
foreman ingest learnings ../game-factory/docs/LEARNINGS*.md --dry-run --repo bilGameForge/game-factory
```

```text
dry run: 226 record(s) from 8 file(s) (39 pitfalls, 187 learnings, 0 skipped, 2 redactions)
```

(The counts depend on the LEARNINGS content at the time.)

The committed result of such a run is in [`examples/seed-register/`](../examples/seed-register/README.md).

## Produce the weekly digest

```bash
foreman report --since 7d --register reg --now 2026-12-22T10:30:00Z --out out/digest.md
```

The digest begins with data quality and the KPI table (excerpt):

```text
| ID | KPI | Value | n |
|---|---|---|---|
| K1 | Open high/critical items | 1 |  |
| K5 | Improvement adoption | 100% | 1 |
| K6 | Incident cost in window | $12.00 | 1 |
| K8 | Operation success rate | 100% | 1 |
```

Use `--format json` for the full `fm.report` object.

## Check the index for forks and bad lines

```bash
foreman index --register reg
foreman validate --register reg
```

```text
index: 9 records, 5 current, 5 chains; 0 errors, 1 warnings -> reg/index.json
ok: 1 source(s), no invalid records
```

An unparseable line makes `validate` exit 1:

```text
foreman: VALIDATION_FAILED: 1 invalid record line(s)
```

## Keep a secret out of the register

A record whose body contains a token is refused unless you pass `--redact`, which rewrites it (and counts the substitutions). Site-specific host and path names are supplied through `FOREMAN_REDACT_HOSTS` and `FOREMAN_REDACT_PATHS`, never committed.

## Resync the vendored FLX

```bash
node scripts/sync-flx.mjs --from ../game-factory-lines
node scripts/sync-flx.mjs --check --strict
```

```text
sync-flx: ok {"synced":true,"sourceChecked":true,"files":14}
```
