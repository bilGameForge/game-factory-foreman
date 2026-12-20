"""Vendoring and sync with game-factory-lines."""
from __future__ import annotations

from diagrams_as_code import Diagram


def diagram() -> Diagram:
    with Diagram("Vendoring FLX from game-factory-lines", theme="cyber_slate", layout="manual", direction="LR") as d:
        with d.group("game-factory-lines (owner of FLX)"):
            sch = d.shape("schemas/*.json\nflx.record.v1 ...", icon="document", id="sch", width=170).at(40, 100)
            vcb = d.shape("vocab/flx, gm\nsrc/schema, ulid,\nsemver, vocab", icon="document", id="vcb", width=170, height=76).at(40, 260)
        sync = d.shape("scripts/sync-flx.mjs\ncopy + sha256", icon="workflow", id="sync", width=180).at(360, 190)
        with d.group("game-factory-foreman"):
            vend = d.shape("vendor/flx/\nread-only copy", icon="lock", id="vend", width=170).at(700, 200)
            man = d.shape("MANIFEST.json\ncommit + hashes", icon="document", id="man", width=170).at(700, 70)
            chk = d.shape("sync-flx --check\nverify gate", icon="gate", id="chk", width=170).at(1000, 135)
            fm = d.shape("vocab/fm.vocab.json\nfm pack owned here", icon="policy", id="fm", width=180).at(700, 340)
        sch >> d.edge("copy") >> sync
        vcb >> d.edge("copy") >> sync
        sync >> d.edge("write") >> vend
        sync >> d.edge("write") >> man
        man >> d.edge("hashes") >> chk
        vend >> d.edge("compare") >> chk
        fm >> d.edge("extends") >> vend
        d.caption("**Figure 7:** edit in lines, then sync; --check fails on local edits and on unpulled upstream changes")
    return d
