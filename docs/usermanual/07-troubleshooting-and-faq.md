# 7. Troubleshooting and FAQ

[Back to the project README](../../README.md) | [Manual index](README.md)

## Errors you will meet

| Message | Exit | Cause and fix |
|---|---|---|
| `BAD_INPUT: unknown command "bogus"` | 2 | run `foreman help` |
| `BAD_INPUT: $.tags: fm:Pitfall needs at least one fm:area.* tag` | 2 | add `--tags area:<name>` |
| `BAD_INPUT: ... contains private material (secret); redact it (foreman --redact)` | 2 | remove the secret or pass `--redact` |
| `BAD_INPUT: $.links[0].ref: record: refs must carry a ULID` | 2 | `--link` needs the full 26-character id, not a prefix |
| `BAD_INPUT: "x" is not a record id or id prefix (>= 6 chars)` | 2 | give at least 6 characters of an id |
| `NOT_FOUND: no persona "nosuch"` | 3 | check `foreman personas` |
| `NOT_AUTHORIZED: persona machinist may not move applied -> verified` | 4 | the right persona must make that move |
| `BAD_TRANSITION` | 4 | the move is not in the status graph for that type |
| `NOT_HEAD` | 4 | the record has been superseded; use the newest id |
| `VALIDATION_FAILED: 1 invalid record line(s)` | 1 | `foreman validate` names the line; fix by appending a correction, not editing |

## FAQ

**Why is my record missing from `list`?** It was superseded. `foreman list --all` shows the whole history, and `foreman show <id>` shows the chain.

**An id prefix is ambiguous.** Ids created in the same millisecond share a prefix; use more characters. The error lists the candidates.

**Two prefixes look identical in `list`.** `list` shows 10 characters; use `foreman list --json` for full ids.

**K8 is n/a.** No operations in the window carry an `outcome:` tag, or the records are written at exactly `until`.

**A report differs between runs.** Reports use the clock; pass the same `--now` to compare.

**Can I edit a record?** No. Supersede it. If the whole file must change (a leaked secret), a human rewrites history and records an incident.

**Does the foreman call other repositories or the network?** No. It reads only the files you point it at.

**`vendor/flx` is reported as modified.** Someone edited it by hand. Restore it with `git checkout vendor/flx` or run `node scripts/sync-flx.mjs`.

**`verify` fails on a leak.** A tracked file contains a home path, host name, address or secret. Replace it with a placeholder or a relative path.

**Where is the specification?** [SPEC/](../../SPEC/README.md). Test ids and what they cover: [SPEC/10](../../SPEC/10-test-plan.md).
