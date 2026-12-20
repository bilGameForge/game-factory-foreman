# register/

The central register: append-only JSON Lines of FLX `flx.record` documents, one file per writer. The format and rules are in [`SPEC/04-register.md`](../SPEC/04-register.md).

```
register/
  records/<writer>.jsonl     committed; the shared register (empty until the first real run, P1)
  sources.json               optional; {"sources":[{"id","path","repo"}]}, paths relative to this directory
  sources.local.json         optional, untracked; machine-specific sources
  redact.local.json          optional, untracked; {"hosts":[...],"paths":[...]} extra names to redact
  index.json                 derived by `foreman index`, untracked
```

Write one record:

```bash
foreman record pitfall --title "Bundler cannot follow dynamic import" \
  --body "The shipped bundle booted with missing modules." \
  --tags area:build,cause:tooling_defect --scope machine=game-factory \
  --author agent:my-agent:inspector --redact
```

Rules in one paragraph: only append; one writer name per file (distinct per agent or host); never put secrets, personal data, host names or private paths in a record (validation refuses them; `--redact` rewrites them); change a record by superseding it (`foreman supersede`, `foreman transition`), never by editing a line.

Site-specific names to redact (build hosts, scratch mounts) go in the environment (`FOREMAN_REDACT_HOSTS`, `FOREMAN_REDACT_PATHS`) or in `redact.local.json`, never in a committed file.
