"""Ingest pipeline: LEARNINGS markdown to the register."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Ingest pipeline: LEARNINGS to register", theme="cyber_slate", layout="auto", direction="LR") as d:
        src = d.shape("LEARNINGS*.md\none or more files", icon="document", id="src", width=160)
        with d.group("Parse (learnings/1)"):
            norm = d.shape("Normalize\nBOM, CRLF, comments,\nfront matter, fences", icon="workflow", id="norm", width=190, height=76)
            struct = d.shape("Structure\nheadings, bullets,\nForm A / B / P", icon="org_chart", id="struct", width=190, height=76)
            cls = d.shape("Classify\nscore >= 2 is Pitfall", icon="decision", id="cls", width=190, height=76)
            tag = d.shape("Tag\narea, stack, severity", icon="analytics", id="tag", width=190, height=76)
        red = d.shape("Redact\nsecrets, paths, hosts", icon="shield", id="red", width=160)
        dedup = d.shape("Dedup\nprovenance key", icon="gate", id="dedup", width=150)
        out = d.shape("register/records/\ningest.jsonl", kind="database", id="out", width=170, height=80)
        src >> d.edge() >> norm
        norm >> d.edge() >> struct
        struct >> d.edge("entries") >> cls
        cls >> d.edge() >> tag
        tag >> d.edge("drafts") >> red
        red >> d.edge() >> dedup
        dedup >> d.edge("proposed, needsReview") >> out
        d.caption("**Figure 5:** drafts are proposed and flagged for human review; re-running adds nothing")
    return d
