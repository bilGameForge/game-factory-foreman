"""Management report flow."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Management report flow", theme="cyber_slate", layout="auto", direction="LR") as d:
        files = d.shape("register/records\nall writers + sources", kind="database", id="files", width=180, height=80)
        idx = d.shape("buildIndex\nmerge, heads, forks,\ndiagnostics", icon="database", id="idx", width=190, height=84)
        clock = d.shape("--now / --since\nexplicit clock", icon="timebox", id="clock", width=170)
        comp = d.shape("computeReport\npure function", icon="analytics", id="comp", width=180)
        with d.group("Outputs"):
            md = d.shape("Markdown digest\nK1-K8", icon="document", id="md", width=170)
            js = d.shape("JSON report\nfm.report", icon="dashboard", id="js", width=170)
        analyst = d.shape("Analyst\nreviews, adds context", icon="role", id="analyst", width=170)
        mgr = d.shape("Manager\ndecides", icon="manager", id="mgr", width=150)
        files >> d.edge("read") >> idx
        idx >> d.edge("index") >> comp
        clock >> d.edge("window") >> comp
        comp >> d.edge() >> md
        comp >> d.edge() >> js
        md >> d.edge("weekly digest") >> analyst
        analyst >> d.edge("approvals") >> mgr
        d.caption("**Figure 6:** same register and same clock always give the same report")
    return d
