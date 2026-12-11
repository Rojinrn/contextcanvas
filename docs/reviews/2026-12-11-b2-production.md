# B.2 in production: plan, feature parity and results (T7 + T8)

Branch `integration/v0.2-review` (PR #18). Design reference: PR #19, `docs/design/2026-12-instrument-b2/` on `design/v0.2-exploration`. That design branch is not merged here: no prototype data, scripts or inventories are copied into the app.

## Plan

The analysis core stays the only source of predictions. The new UI reads `analyze()`, `contextBudget()`, `setupAdvice()` and `audit()` and never re-derives an activation rule.

| Step | Commit | What changes | How it is checked |
|---|---|---|---|
| 1 | Plan | This document | Review |
| 2 | Core | Record which file an import-derived Claude prediction comes from (`importedFrom`), so the UI does not parse reason text | Golden diff, unit test |
| 3 | View model | `src/view.mjs`: pure, DOM-free helpers for display order, filters, spectrum window, instruction chain, linear budget ruler and the findings summary. The build bundles it and refuses duplicate top-level names | New unit tests |
| 4 | Shell and spectrum | B.2 tokens, light and dark, header, spectrum and probe, readout, table view, instruction chain with the ruler, findings, Context Doctor, imports and export, all on live analysis | Browser smoke test rewritten for the new markup, with every earlier check kept |
| 5 | Phone and first use | Phone list with the readout under the tapped row, sticky agent switch, 44 px targets, findings summary near the top, demo opening on a real finding | Browser tests at 320–1440 px |
| 6 | Tests | Synthetic 11/100/500-file inventories through real folder and snapshot import; timings for analysis, render and probe measured separately; fallback fonts; hostile names; downloads; no network; no project data in the URL | New browser test in CI |
| 7 | Evidence | Production screenshots, README, architecture decision, validation results | Review |

T9 (raw byte counts) is not part of this work. The budget keeps measuring UTF-8 bytes of decoded text, and the UI says so.

## Feature parity checklist

Each row is checked by a browser test unless noted. "Kept" means the same behaviour as before, in the new layout.

| Capability before B.2 | Where it lives now | Status |
|---|---|---|
| Open a local folder (caps, data-source note) | Header, Open folder | Kept |
| Import a schema 1 snapshot; reject invalid files and audit exports | Header, Import snapshot | Kept |
| Synthetic demo | Header, Demo; empty-state button | Kept; now opens in `src/ui` on the override finding |
| Agent selection | Spectrum rows (radios); phone switch; Up and Down keys | Kept |
| Any working directory, validated by the core | Header field with directory suggestions | Kept |
| Claude instruction mode | Header select | Kept |
| Map grouped by status | Replaced by the spectrum and probe, plus the status filters | Replaced |
| Matrix (cross-agent table) | Spectrum; Table view of the same filtered files | Kept as Table |
| Path search and kind filter | Spectrum filters | Kept |
| Inspector: status, meaning, reason, rule source, other agents | Readout | Kept |
| Incoming and outgoing references with line and status; following one shows the target | Readout, Connections | Kept |
| Findings with related paths | Findings summary at the top; Findings section | Kept |
| Context Doctor, official guidance link, starter draft preview and download | Context Doctor section | Kept |
| Budget: size by status, Codex limit scenario, largest files | Instruction chain ruler; "Size by status and largest files" | Kept; ruler is now linear |
| Audit export, schema 2 | Header, Export audit | Kept (core unchanged) |
| Status legend with one meaning per status | Key under the spectrum | Kept |
| Errors announced (`role=alert`) | Under the header | Kept |
| Keyboard focus kept after re-render | Every re-rendered region | Kept |
| CSP, escaping, no network requests | Page shell | Kept |
| No project paths or names in the URL | No URL state at all | New check |

Not in scope: T9, T11–T13, Skill Overlap, Flight Recorder, a theme switch (the page follows the system setting), URL state.
