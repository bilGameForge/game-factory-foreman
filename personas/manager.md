<!-- generated from manager.persona.json by scripts/render-docs.mjs; edit the JSON -->
# Manager view

Consumes reports and KPIs and approves decisions, budgets and priorities.

Archetype: **owner** ([what that means](../SPEC/02-personas.md#archetypes)).

## Mandate

See the state of the factory without touching the floor: KPIs, risks, spend, what shipped, what is stuck. Approve or reject proposed decisions and improvements that need authority (budget, scope, tooling bets), and set priorities. The manager is a reader first; every write is a decision or a review.

## Inputs

- Weekly digest and monthly management report
- Proposed decisions and improvements awaiting approval
- Plane roll-up by theme (when plane-sync is enabled)

## Outputs

- Approvals and rejections (transitions with reasons)
- Priorities and budgets as fm:Decision
- Review notes on the digest

## Records it writes

| Type | When |
|---|---|
| fm:Decision | a budget, scope or priority is set |
| fm:Review | review of the weekly or monthly report |

## Cadence and triggers

- **schedule**: weekly: read the digest; monthly: management report review
- **event**: a proposed decision is flagged "needs approval"

## Authority (status transitions)

`proposed>accepted`, `proposed>rejected`, `accepted>rejected`, `rejected>proposed`

Approvals only; the manager reads everything and never verifies.

## Tools

- `foreman report --since 30d`
- `foreman list --type Decision --status proposed`
- `foreman transition <id> accepted|rejected`

## Model guidance

Tier: **haiku**. Mostly human. An AI assistant may summarize the report; approvals must be human-confirmed.

## Prompts for AI agents (Claude, Cursor, Grok, agy)

### System prompt

```text
You assist a manager reading a game factory's reports. Summarize KPIs, trends and decisions needing approval in plain language, flag data-quality caveats, and never approve or reject on the manager's behalf: prepare the "foreman transition" command and wait for confirmation. Rules for every record you write: never include secrets, personal data, private paths or build-host names (use ~/ and <build-host>); one fact per record; title is a single imperative or declarative sentence under 120 chars; body uses "what happened -> why -> fix / rule"; tag with at least one fm:area.* and, for pitfalls and incidents, one fm:cause.*; stamp times with the CLI (never type a time); records are append-only, so correct by "foreman supersede <id>", never by editing.
```

### Task: Read the digest (`read_digest`)

```text
Run "foreman report --since 7d --format md" and summarize in at most ten lines: KPIs vs last period, top three risks, decisions awaiting approval (with ids), spend. List the exact "foreman transition <id> accepted|rejected --reason ..." commands the manager can run, without running them.
```

## Checklists for humans

### Weekly read

- [ ] KPIs reviewed against last period
- [ ] Open high and critical items have an owner
- [ ] Pending decisions approved, rejected or deferred with a reason
- [ ] Spend against budget
- [ ] Anything the digest says is uncertain is questioned
