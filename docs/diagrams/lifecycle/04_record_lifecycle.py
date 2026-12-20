"""Register record lifecycle: observe -> pitfall/learning -> improvement -> verified."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Record lifecycle", theme="cyber_slate", layout="auto", direction="TB") as d:
        obs = d.shape("Observe\nOperation or Incident", icon="sensor", id="obs", width=160)
        pit = d.shape("Pitfall / Learning\nproposed", icon="document", id="pit", width=160)
        acc = d.shape("accepted\nby Foreman, Designer,\nInspector or Manager", icon="approval", id="acc", width=190, height=76)
        imp = d.shape("Improvement\nproposed, accepted", icon="task", id="imp", width=170)
        app = d.shape("applied\nby Machinist", icon="workflow", id="app", width=160)
        ver = d.shape("verified\nInspector only", icon="shield_check", id="ver", width=160)
        rej = d.shape("rejected\ncan be reopened", icon="lock", id="rej", width=160)
        obs >> d.edge("record") >> pit
        pit >> d.edge("triage") >> acc
        pit >> d.edge("decline") >> rej
        acc >> d.edge("fixes link") >> imp
        imp >> d.edge("build") >> app
        app >> d.edge("smoke, evidence") >> ver
        ver >> d.edge("regression") >> imp
        rej >> d.edge("reopen") >> pit
        d.caption("**Figure 4:** each step is a new record that supersedes the last; nothing is edited in place")
    return d
