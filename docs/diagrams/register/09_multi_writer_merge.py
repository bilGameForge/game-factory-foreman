"""Multi-writer register: many files merged into one deterministic index."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Multi-writer register and index", theme="cyber_slate", layout="auto", direction="LR") as d:
        with d.group("Writers (one file each)"):
            w1 = d.shape("agent-inspector.jsonl", icon="agent", id="w1", width=190)
            w2 = d.shape("human-foreman.jsonl", icon="user", id="w2", width=190)
            w3 = d.shape("ingest.jsonl", icon="workflow", id="w3", width=190)
            w4 = d.shape("source repos\n--source id=dir", icon="cluster", id="w4", width=190, height=70)
        merge = d.shape("Merge\nunion by id,\nsorted order-free", icon="database", id="merge", width=180, height=84)
        val = d.shape("Validate\nprivacy, taxonomy", icon="shield_check", id="val", width=170)
        chains = d.shape("Chains\nsupersedes links,\nforks, cycles", icon="dependency", id="chains", width=180, height=76)
        idx = d.shape("fm.index\nheads, counts,\ndiagnostics", icon="dashboard", id="idx", width=180, height=76)
        for w in (w1, w2, w3, w4):
            w >> d.edge() >> merge
        merge >> d.edge() >> val
        val >> d.edge("valid records") >> chains
        chains >> d.edge("winner = highest id") >> idx
        d.caption("**Figure 9:** forks and collisions are reported, never hidden; no writer coordination needed")
    return d
