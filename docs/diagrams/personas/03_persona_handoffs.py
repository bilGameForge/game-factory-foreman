"""Persona responsibilities and handoffs (org-style)."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Personas: responsibilities and handoffs", theme="cyber_slate", layout="manual", direction="TB") as d:
        mgr = d.shape("Manager\napproves decisions,\nbudgets, priorities", icon="manager", id="mgr", width=210, height=84).at(430, 40)
        fm = d.shape("Foreman\ndispatch, gates,\noperations, incidents", icon="role", id="fm", width=210, height=84).at(430, 220)
        ds = d.shape("Designer\ngame model,\nacceptance", icon="role", id="ds", width=210, height=84).at(40, 420)
        mc = d.shape("Machinist\nmachinery,\nimprovements", icon="role", id="mc", width=210, height=84).at(300, 420)
        ins = d.shape("Inspector\nchecks, pitfalls,\nverifies fixes", icon="inspection", id="ins", width=210, height=84).at(560, 420)
        an = d.shape("Analyst\nmines register,\nproposes, reports", icon="analytics", id="an", width=210, height=84).at(820, 420)
        mgr >> d.edge("priorities, budgets") >> fm
        fm >> d.edge("dispatch") >> ds
        fm >> d.edge("dispatch") >> mc
        fm >> d.edge("dispatch") >> ins
        ins >> d.edge("pitfalls, verdicts") >> fm
        mc >> d.edge("applied fix") >> ins
        an >> d.edge("weekly digest") >> mgr
        an >> d.edge("improvement proposals") >> fm
        ds >> d.edge("decisions, acceptance") >> fm
        d.caption("**Figure 3:** only the Inspector verifies; the Analyst proposes but never moves status")
    return d
