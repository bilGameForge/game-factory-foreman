# Checkpoint

State: P0 complete. SPEC (README + 00..13), code, catalogs, vocab, schemas, scripts, tests (99, all green), seed example and top-level docs are written. `npm run verify` passes. Committed locally on `main`; nothing pushed.

Not done on purpose: swapping the vendored FLX validator in for the local shape check (roadmap P1; `vendor/flx` itself is synced to game-factory-lines `e43b4ee`); M13 to M15 (mechanic coverage and balance trends) are specified only; HTTP and MCP surfaces are specified only.

Next: roadmap P1. Exact next command: `node scripts/sync-flx.mjs && node scripts/sync-flx.mjs --check --strict`, then swap the local record-shape check for the vendored validator.
