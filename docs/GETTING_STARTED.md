# Getting started

[Back to the project README](../README.md) | [Docs index](README.md)

## Prerequisites

| Need | Check | Expected |
|---|---|---|
| Node.js 20 or newer | `node --version` | `v20.x` or later (this guide was run on `v26.8.1`) |
| npm (only to run the scripts) | `npm --version` | any recent version |
| git | `git --version` | any recent version |

There are no runtime dependencies and nothing to `npm install`.

Optional, only for the docs tooling: `uv` and a checkout of [diagrams-as-code](https://github.com/bsommers/diagrams-as-code) to re-render figures, and `inkscape` to re-render the brand kit. See [../AGENTS.md](../AGENTS.md).

## Install

```bash
git clone https://github.com/bilGameForge/game-factory-foreman.git
cd game-factory-foreman
alias foreman='node bin/foreman'     # or call: node bin/foreman <command>
```

To keep the clone next to its siblings (the ingester and the sync script look for `../game-factory-lines` and `../game-factory`), clone them into the same parent directory.

## Verify

```bash
npm run verify
```

Expected: a first line `verify: ok (... files, 15 spec docs)` followed by the node test runner, ending with every test passing:

```text
verify: ok (172 files, 15 spec docs)
✔ CAT-01 personas and machinery validate against their schemas with no problems (6.559273ms)
...
ℹ tests 99
ℹ pass 99
ℹ fail 0
```

The file count changes as the repository grows; what matters is `verify: ok` and `fail 0`.

If the sibling `game-factory-lines` checkout is present you can also check the vendored FLX copy:

```bash
node scripts/sync-flx.mjs --check
```

```text
sync-flx: ok {"synced":true,"sourceChecked":true,"files":14}
```

## First run

Look around, then write and read one record in a scratch register (so nothing lands in the repository's own `register/`):

```bash
foreman personas
```

```text
analyst    Mines the register for trends and proposes improvements; produces the reports.
designer   Owns game, level and art direction; makes design decisions and gives acceptance.
foreman    Runs the floor: dispatches work, watches the lines, enforces gates and logs operations and incidents.
inspector  Checks the work, hunts regressions, records pitfalls and independently verifies fixes.
machinist  Maintains the machinery (repos and tools) and turns repeated pain into tools.
manager    Consumes reports and KPIs and approves decisions, budgets and priorities.
```

```bash
foreman record pitfall --title "Bundler cannot follow dynamic import" \
  --body "The shipped bundle booted with missing modules." \
  --tags area:build,cause:tooling_defect --scope machine=game-factory \
  --author agent:demo:inspector --redact --register scratch-register
foreman list --register scratch-register
```

```text
wrote 01MA9N5CG00GXRHD2MR08MC6NY (fm:Pitfall, proposed) to scratch-register/records/demo-inspector.jsonl
01MA9N5CG0  Pitfall     proposed    -        Bundler cannot follow dynamic import
1/1 record(s)
```

(The ids and the printed path differ on your machine; the id is a ULID built from the clock.) Every command also accepts `--json` and then prints the [envelope](running.md#json-envelope).

## Next steps

- Move the record along its life: [user manual, chapter 3](usermanual/03-recording-and-the-lifecycle.md).
- Import existing LEARNINGS files: [chapter 4](usermanual/04-ingesting-learnings.md).
- Produce the weekly digest: [chapter 5](usermanual/05-reports-and-kpis.md).
- Understand the pieces: [architecture](architecture.md) and [purpose](purpose.md).
