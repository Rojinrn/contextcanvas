# Architecture decisions

## ADR-001: Static analysis first

**Decision:** treat files and documented activation rules as evidence, not as instructions to execute. The pure resolver maps each artifact to a status/reason/source per agent. A separate observed-telemetry model may be added later. This avoids nondeterminism, API cost and misleading claims.

**Trade-off:** cannot answer whether a running model actually received or followed an instruction. External settings and version differences are not resolved.

## ADR-002: Local, read-only and dependency-free

**Decision:** no server, DB, account, model API or runtime dependency for v0.1. Browser folder import for convenience; Node scanner for explicit local snapshot. `build.mjs` creates one HTML file from the source modules. The simple bundler works only for this known source layout, not arbitrary modules.

**Trade-off:** plain JS instead of the earlier React/TypeScript proposal; no desktop integration, live file watching or drag-and-drop graph. This is intentionally a small foundation. Prefer a standard bundler and typed core when the complexity justifies them.

## ADR-003: Grouped map and matrix

**Decision:** group artifacts by activation rather than draw a dense graph with many crossing edges. Use a comparison matrix for cross-agent questions and an inspector for evidence. Every user file preview is escaped. No generated HTML from input is inserted unescaped.

**Trade-off:** the map is not yet a dependency-edge visualization. Add directed import edges or React Flow when real projects show a need.

## Boundaries

- `src/core.mjs`: classifier, simple metadata and import parsing, resolver, findings with stable codes, and the metadata-only audit ([AUDIT.md](AUDIT.md), schema 2). Pure functions; unit-tested.
- `src/ui.mjs`: UI state and rendering, folder/snapshot selection and export.
- `src/demo.mjs`: synthetic example.
- `scan.mjs`: Node file inventory with known-directory exclusions and basic bounds. Does not execute input.
- `build.mjs`: release HTML generation.

Data flow: raw local files → filtered artifacts → expected links and findings → map, matrix, inspector. Static status must never be silently promoted to observed status.
