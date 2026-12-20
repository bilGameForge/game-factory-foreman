"""Container and component view of the foreman."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Architecture: layers and modules", theme="cyber_slate", layout="manual", direction="LR") as d:
        cli = d.shape("bin/foreman\nsrc/cli.mjs", icon="terminal", id="cli", width=170, height=70).at(40, 250)
        life = d.shape("lifecycle.mjs\nstatuses, authority", icon="policy", id="life", width=190, height=70).at(330, 40)
        ing = d.shape("ingest/learnings.mjs\nparser", icon="workflow", id="ing", width=190, height=70).at(330, 170)
        regm = d.shape("register.mjs\nrecords, index", icon="database", id="regm", width=190, height=70).at(330, 300)
        rep = d.shape("report.mjs\nKPIs K1-K8", icon="dashboard", id="rep", width=190, height=70).at(330, 430)
        tax = d.shape("taxonomy.mjs\nschema.mjs", icon="document", id="tax", width=190, height=70).at(640, 300)
        files = d.shape("register/records\nJSONL per writer", kind="database", id="files", width=190, height=90).at(950, 40)
        catalog = d.shape("machinery/ personas/\nJSON + generated md", icon="org_chart", id="catalog", width=190, height=70).at(950, 170)
        vocab = d.shape("vocab/fm.vocab.json\nschemas/", icon="document", id="vocab", width=190, height=70).at(950, 300)
        vend = d.shape("vendor/flx\nlines schemas", icon="lock", id="vend", width=190, height=70).at(950, 430)
        cli >> d.edge() >> life
        cli >> d.edge() >> ing
        cli >> d.edge() >> regm
        cli >> d.edge() >> rep
        ing >> d.edge("drafts") >> regm
        rep >> d.edge("index") >> regm
        regm >> d.edge("validate") >> tax
        regm >> d.edge("append, read") >> files
        life >> d.edge("authority") >> catalog
        tax >> d.edge("tags") >> vocab
        tax >> d.edge("record shape") >> vend
        d.caption("**Figure 2:** zero runtime dependencies; every command is a thin function over the same core")
    return d
