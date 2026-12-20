# 2. Personas and the machinery

[Back to the project README](../../README.md) | [Manual index](README.md)

![Persona handoffs](../diagrams/personas/03_persona_handoffs.svg)

## The six personas

| Persona | Mandate in one line |
|---|---|
| Foreman | runs the floor: dispatches work, holds the gates, logs operations and incidents |
| Designer | owns game, level and art direction and the mechanics model; gives acceptance |
| Machinist | maintains the machinery and turns repeated pain into tools |
| Inspector | checks the work, records pitfalls and independently verifies fixes |
| Analyst | mines the register, proposes improvements, produces the reports |
| Manager | reads the digest and approves decisions, budgets and priorities |

List them, or print one with its prompts, checklists and authority:

```bash
foreman personas
foreman personas inspector --json
```

Each persona page (for example [personas/inspector.md](../../personas/inspector.md)) has a ready-to-paste prompt and named checklists. The pages are generated from `personas/*.persona.json`; edit the JSON and run `npm run render`.

## The machinery catalog

`foreman machinery` lists the 21 machines: repos, tools, services and games, each with a class, status and primary owner.

```bash
foreman machinery
foreman machinery catxzzon
```

```text
adventures-of-dumb-bunny     product  active     designer
ai-audio-pipeline            repo     active     machinist
arthurian                    product  active     designer
...
```

An entry carries repo URL, capabilities, `dependsOn`, owners, health checks and pointers to known pitfalls. Use a machine's id in `--scope machine=<id>` so records can be grouped by machine. The table is in [machinery/README.md](../../machinery/README.md). To add a machine, create `machinery/<id>.machine.json` and run `npm run render`.

Next: [chapter 3](03-recording-and-the-lifecycle.md).
