"""Sequence: a persona moves a record to a new status."""
from __future__ import annotations

from diagrams_as_code import Diagram
from diagrams_as_code.sequence import SequenceDiagram


def diagram() -> Diagram:
    seq = SequenceDiagram("foreman transition: verify a fix", theme="cyber_slate", autonumber=True)
    who = seq.actor("Inspector")
    cli = seq.participant("foreman CLI")
    life = seq.participant("lifecycle")
    reg = seq.participant("register")
    files = seq.participant("records/*.jsonl", kind="database")
    seq.message(who, cli, "transition <id> verified --persona inspector", activate=True)
    seq.message(cli, reg, "load index, find head", activate=True)
    seq.reply(reg, cli, "head: Improvement, applied")
    seq.message(cli, life, "checkTransition(applied > verified)", activate=True)
    with seq.alt("persona holds authority") as ok:
        seq.reply(life, cli, "ok")
        seq.message(cli, reg, "build snapshot, link supersedes", activate=True)
        seq.message(reg, files, "append one line")
        seq.reply(reg, cli, "new id")
        seq.reply(cli, who, "wrote id (verified), exit 0")
        ok.branch("not authorized or not the head")
        seq.reply(life, cli, "NOT_AUTHORIZED / NOT_HEAD", deactivate=False)
        seq.reply(cli, who, "exit 4, nothing written", deactivate=False)
    diag = seq.build()
    diag.caption("**Figure 8:** a status change is a validated append, never an edit", small_caps=True)
    return diag
