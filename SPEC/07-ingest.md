# 07. Ingest (LEARNINGS markdown to draft records)

`foreman ingest learnings <file.md...>` reads the per-game and factory-level `docs/LEARNINGS*.md` files and turns their sections and bullets into draft `fm:Pitfall` and `fm:Learning` records. The parser is deterministic, dependency-free and conservative: it prefers to skip or to under-classify over inventing structure. Every draft is `proposed`, authored by `service:foreman-ingest` as persona `analyst`, and flagged `x_fm.needsReview`. A human or an authorized persona decides what each draft is worth.

Parser id: `learnings/1` (recorded in `x_fm.provenance.parser`; a parser change bumps it so old and new drafts can be told apart).

## Input handling

1. Strip a UTF-8 BOM; normalize CRLF and CR to LF. Tabs become four spaces.
2. Blank out HTML comments (`<!-- ... -->`, multi-line too) but keep their newlines, so line numbers stay true.
3. Drop YAML front matter when the first line is `---` and a closing `---` exists.
4. Track fenced code blocks (three or more backticks or tildes; the closing fence must use the same character and at least the same length). Inside a fence nothing is a heading or bullet; the text is kept as part of the enclosing bullet or paragraph. An unclosed fence is warned (`UNCLOSED_FENCE`) and swallows the rest of the file.

## Structure

- Headings: ATX (`#` to `######`) and setext (a text line followed by `===` or `---`, only when the line is unindented, is not a list item, and either follows a blank line or no bullet is open). A level-1 heading gives the document title. Levels 2 and 3 open sections; the path is `[H2]` or `[H2, H3]`, with leading numbering such as `1.` or `2)` removed. Level 4 and deeper become bold text inside the current bullet or paragraph.
- Bullets: `-`, `*`, `+` and numbered lists `1.` or `1)` at indent 0 or 1. Continuation lines (indented two or more spaces, or lazy lines with no blank line before) and nested bullets stay in the parent bullet; blank lines inside do not end it.
- Bullets that appear before any heading belong to the document title section; bullets directly under H1 are kept.
- Section anchors are slugs of the heading path (`lowercase`, non-alphanumerics to `-`, up to 80 characters); a duplicate gets `-2`, `-3`. The anchor goes into the evidence link.

## Which sections produce entries

1. Headings named see also, sources, contents, table of contents, references, format, changelog, license or index are skipped.
2. **Form A** (a heading is one entry): the section has two or more bullets that start with a bold label such as What happened, Why, Fix / rule, Rule, Symptom, Cause or Resolution. One entry; title is the heading text; body is all bullets.
3. **Form B** (each bullet is an entry): otherwise each bullet is an entry. Bullets with fewer than 20 visible characters, or that are only a URL, are skipped. Title is the bold lead if it is 8 to 160 characters, otherwise the first sentence (up to 100 characters, cut at a word).
4. **Form P** (paragraph): a section at level 2 or deeper with no bullets and a paragraph of at least 60 characters is one entry titled by the heading.

## Classification

Score the entry text and its heading path:

| Signal | Score |
|---|---|
| Form A with a "What happened" label | +3 |
| the words symptom or what happened | +2 |
| distinct failure words (failed, broke, crash, wrong, bug, error, trap, regression, 403, stall, race, flaky, drift, leak, blank, stale, lost, drain, filled, froze, invisible, missed and similar), at most | +2 |
| a prohibition (never, do not, must not, cannot, not found) | +1 |
| a positive word (worked, works well, beats, paid off, reusable, cheap, keeps) | -1 |
| heading path mentions traps, pitfalls, mistakes, gotchas, bugs, breaks, failures | +2 |
| heading path mentions what worked, conventions, workflow, rules, best practices, contract, process, swarm | -2 |

Score of 2 or more is `fm:Pitfall`; otherwise `fm:Learning`. The score is stored in `x_fm.provenance.classifierScore` so reviewers can see how close a call was.

## Tagging

- Areas: keyword rules per area (gameplay.combat, gameplay.defense, gameplay.balance, gameplay.feel, build, assets, audio, art, design, testing, tooling, agents, cost, docs, release, infra, security). Count keyword hits in the heading path, title and text; take the top three by count, ties by rule order. No hit gives `fm:area.process`.
- Stacks: godot, bevy, threejs, blender, node, python, rust, web, meshy, ffmpeg, chrome, imagemagick, by name, at most three.
- Severity (Pitfalls only): `high` for crash, kill, drain, filled, whole swarm, unusable, could not load, blank canvas or data loss; `low` for cosmetic, minor, typo; else `medium`.
- No root cause is guessed. A reviewer adds the `fm:cause.*` tag when accepting.

## Output record

```json
{"flx":1,"kind":"flx.record","id":"<ULID>","t":"<now>","type":"fm:Pitfall","title":"...","body":"...","author":{"kind":"service","id":"foreman-ingest","persona":"analyst"},"factory":"catxzzon","scope":{"repo":"bilGameForge/game-factory","machine":"game-factory"},"tags":["fm:area.build","fm:stack.node"],"severity":"medium","status":"proposed","evidence":["https://github.com/bilGameForge/game-factory/blob/main/docs/LEARNINGS-CATXZZON.md#section-slug"],"x_fm":{"needsReview":true,"provenance":{"key":"...","file":"docs/LEARNINGS-CATXZZON.md","heading":"...","line":12,"sha256":"<file hash>","parser":"learnings/1","form":"A","classifierScore":5}}}
```

- `factory` comes from the file name `LEARNINGS-<GAME>.md` (lowercased, non-alphanumerics to `-`) or `--factory`.
- `scope.machine` defaults to the last path segment of `--repo`; `scope.repo` is `--repo`.
- Body is the entry text, with runs of blank lines collapsed, clipped at 4000 characters at a paragraph or sentence boundary with a `[truncated; see source]` marker (warning `ENTRY_TRUNCATED`).
- All strings are redacted; the count is in `stats.redactions`.

## Idempotency

`provenance.key` is the first 16 hex characters of SHA-256 over `file`, the heading path joined with ` > `, and the plain text of the entry, separated by NUL. Running the ingester twice on the same file produces no new records: keys already in the register (or already produced in this run) are skipped with reason `already-ingested`. Editing an entry changes its key, so an edited entry is ingested again; the old draft then shows up as a provenance duplicate (04, `DUPLICATE_CONTENT`) for a human to supersede.

## Options

`--dry-run` (print, write nothing), `--out <file>` (write only to that file, not the register), `--repo owner/name`, `--root DIR` (strip this prefix from file paths in provenance), `--factory`, `--machine`, `--per-file N` (sample at most N entries per file, round robin across sections, preferring entries of 80 to 900 characters), `--limit N` (overall cap; the rest are `skipped: limit`).

## Edge cases and their behaviour

| Case | Behaviour |
|---|---|
| empty or whitespace-only file | warning `INGEST_EMPTY`, no records |
| file with headings but no usable bullets | warning `NO_ENTRIES` |
| a bullet over 4000 characters | truncated with a marker, `ENTRY_TRUNCATED` |
| record fails validation after redaction | skipped with `ENTRY_INVALID` and the reasons |
| same heading twice | distinct anchors (`-2`) |
| front matter, BOM, CRLF, comments | handled as above |
| nested bullets, lazy continuation | stay in the parent entry |
| numbered, `+` and `*` lists | accepted |
| a code fence directly after a bullet | part of that bullet; `## ` inside it is not a heading |
| non-English or emoji text | passed through; classification may under-detect |
| a file with no `LEARNINGS-<GAME>` name | no `factory` unless `--factory` |

## Review workflow

`foreman list --status proposed --json` shows drafts. A reviewer accepts (`foreman transition <id> accepted`), rejects, or supersedes with a better title, a cause tag and a corrected type. The index counts drafts still waiting as `needsReview` in the data-quality section, and `K7` flags those older than the stale threshold.
