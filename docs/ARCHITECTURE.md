# Architecture decisions

## ADR-001: Static analysis first

**Decision:** treat files and documented activation rules as evidence, not as instructions to execute. The pure resolver maps each artifact to a status/reason/source per agent. A separate observed-telemetry model may be added later. This avoids nondeterminism, API cost and misleading claims.

**Trade-off:** cannot answer whether a running model actually received or followed an instruction. External settings and version differences are not resolved.

## ADR-002: Local, read-only and dependency-free (build decision superseded by ADR-005)

**Decision:** no server, DB, account, model API or runtime dependency for v0.1. Browser folder import for convenience; Node scanner for explicit local snapshot. `build.mjs` creates one HTML file from the source modules. The simple bundler works only for this known source layout, not arbitrary modules.

**Trade-off:** plain JS instead of the earlier React/TypeScript proposal; no desktop integration, live file watching or drag-and-drop graph. This is intentionally a small foundation. Prefer a standard bundler and typed core when the complexity justifies them.

## ADR-003: Grouped map and matrix (superseded by ADR-004)

**Decision:** group artifacts by activation rather than draw a dense graph with many crossing edges. Use a comparison matrix for cross-agent questions and an inspector for evidence. Every user file preview is escaped. No generated HTML from input is inserted unescaped.

**Trade-off:** the map is not yet a dependency-edge visualization. Add directed import edges or React Flow when real projects show a need.

## ADR-004: Context spectrum and a pure view model (2026-12-11)

**Decision:** replace the grouped map with the B.2 "Context Instrument" design approved in PR #19: a spectrum with one column per file and one row per agent, a probe that selects a file, a readout with the evidence, and an instruction chain with a linear byte ruler. The matrix stays as the Table view. Display decisions that need no DOM (order, filters, the spectrum window, the Codex chain, the Claude import tree, the ruler, the findings summary, phone groups, glyphs) live in `src/view.mjs` and are unit-tested. `src/ui.mjs` only draws them and handles input. Neither module decides a status: every prediction, reason, source, finding and budget figure comes from `src/core.mjs`. The core gained one field, `importedFrom`, so the UI never parses reason text.

**Why:** the map grouped files by one agent's status, so comparing agents meant switching back and forth. The spectrum shows all three agents for every file at once, and the probe ties the spectrum, chain and readout to one selection. A pure view module keeps the rendering code small enough to read and lets the tricky parts be tested without a browser.

**Trade-off:**
- Above about 32 files the spectrum shows a window, with an overview strip and keyboard paging. The overview marks at 500 files are for navigation, not reading.
- Directory brackets lose their labels when narrow; the probed file's directory is always named.
- Vertical file labels are harder to read than horizontal ones.
- Load order is drawn only for Codex, where the pinned source supports it. Claude Code and Cursor show what is predicted to load, without an order.
- The page follows the system light or dark setting; there is no theme switch and no URL state, so nothing about a project is written to the address bar.
- At this stage the build concatenated modules into one script scope and rejected duplicate top-level names.

## ADR-005: Bundle the Markdown reader into the standalone HTML (2026-12-14)

**Decision.** Use markdown-it for Markdown and Highlight.js for labeled fences from its common language set. esbuild resolves the browser module graph into one inline script. The standalone file carries the third-party notices and needs no server to open. The Core Engine and audit continue to use their existing inputs and outputs.

**Why.** The line-based renderer could not handle nested blocks or tables reliably. A maintained parser supplies those features, and a standard bundler lets the source import pinned packages directly. The previous build stripped imports and could only handle the project's own modules. [Markdown-it safety guidance](https://github.com/markdown-it/markdown-it/blob/master/docs/safety.md) · [esbuild browser output](https://esbuild.github.io/api/#platform)

**Trade-offs.** The HTML grows and contributors install pinned packages before building. Raw source is inserted as text. Preview disables raw HTML, shows image descriptions as text, and allows explicit HTTP(S) links and links to scanned files. Unlabeled, unsupported and large fences remain readable as plain code.

## Boundaries

- `src/core.mjs`: classifier, simple metadata and import parsing, resolver, findings with stable codes, and the metadata-only audit ([AUDIT.md](AUDIT.md), schema 2). Pure functions; unit-tested.
- `src/view.mjs`: pure display decisions derived from the core's output (no DOM, no statuses decided). Unit-tested.
- `src/markdown.mjs`: safe Markdown preview for the browser readout. It does not interpret activation or import rules.
- `src/ui.mjs`: UI state, drawing, events, folder/snapshot selection and export. Records `cc:analyze`, `cc:render` and `cc:probe` User Timing measures for tests.
- `src/demo.mjs`: synthetic example.
- `scan.mjs`: Node file inventory with known-directory exclusions and basic bounds. Does not execute input.
- `build.mjs`: release HTML generation.

Data flow: raw local files → filtered artifacts → expected links and findings → view model → spectrum, table, instruction chain, readout. Static status must never be silently promoted to observed status.
