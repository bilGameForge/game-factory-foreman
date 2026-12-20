"""System context: the foreman among its sibling repositories."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("System context: foreman and its siblings", theme="cyber_slate", layout="manual", direction="LR") as d:
        people = d.shape("Humans\nmanagers, designers", icon="user", id="people", width=180, height=70).at(40, 60)
        agents = d.shape("Agent swarm\npersona prompts", icon="agent", id="agents", width=180, height=70).at(40, 220)
        learn = d.shape("LEARNINGS*.md\nper-game prose", icon="document", id="learn", width=180, height=70).at(40, 380)
        factory = d.shape("game-factory\norchestrator skills", icon="gateway", id="factory", width=190, height=70).at(380, 20)
        foreman = d.shape("foreman CLI\nbin/foreman", icon="terminal", id="cli", width=190, height=80).at(380, 215)
        lines = d.shape("game-factory-lines\nowns FLX flx/1", icon="workflow", id="lines", width=190, height=70).at(380, 420)
        reg = d.shape("Central register\nrecords/*.jsonl", kind="database", id="reg", width=190, height=90).at(740, 60)
        cat = d.shape("Machinery catalog\n21 machines", icon="document", id="cat", width=190, height=70).at(740, 380)
        games = d.shape("Games and tools\nlisted in the catalog", icon="robot", id="games", width=190, height=70).at(1070, 380)
        people >> d.edge("record, transition, report") >> foreman
        agents >> d.edge("persona prompts") >> foreman
        learn >> d.edge("ingest") >> foreman
        factory >> d.edge("calls (proposed)") >> foreman
        lines >> d.edge("vendored FLX") >> foreman
        foreman >> d.edge("append") >> reg
        foreman >> d.edge("lookup") >> cat
        cat >> d.edge("describes") >> games
        d.caption("**Figure 1:** the foreman records and analyses; it never edits a sibling repository")
    return d
