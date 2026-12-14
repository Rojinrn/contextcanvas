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

## Results (2026-12-11)

### Commits

| Commit | What |
|---|---|
| `367765e` | This plan and the parity checklist |
| `85b7350` | Core: `importedFrom` on import-derived Claude predictions (golden diff: 14 lines, the field only) |
| `8c99c23` | `src/view.mjs`, 18 unit tests, duplicate-name guard in the build |
| `0bdaf73` | The B.2 UI on live analysis; smoke test rewritten with every earlier check kept |
| `0393112` | Fix: agents stay selectable when the spectrum rows are hidden (found by the production test) |
| `9ece833` | Production browser test, synthetic inventory helper, CI step |
| `aef9aec` | Following a link centres the file in the spectrum window |

### Tests run

All on macOS (Darwin 27.2, Apple M1 Pro), Node v22.23.1, Playwright 1.65.3 with Chromium 159, opening `index.html` directly from disk.

- `npm test`: 59/59 pass (41 core, golden and self-scan tests plus 18 view-model tests).
- `npm run build` twice: byte-identical `index.html`.
- `test/browser-smoke.py`: PASS. It fails as expected when the built page is changed to skip the phone readout move (assertion in `scenario_mobile`) or the focus restore (`AssertionError: BODY`).
- `test/browser-production.py`: PASS on three consecutive runs.
- Hosted CI on the pushed commits: see the PR checks; not counted here until they report.

### Measured timings

Medians in milliseconds over 9 scope changes, 9 agent switches and 18 probe moves, from the app's own `cc:*` User Timing measures. Ranges are the three runs. These are one machine's numbers, not a performance guarantee; CI asserts only loose limits (analysis under 1 s, render under 0.5 s, probe under 0.1 s).

| Inventory | Analysis | Render after analysis | Render on agent switch | Probe move | Scope change incl. layout | DOM elements |
|---|---|---|---|---|---|---|
| 11 files (demo) | 0.1 | 1.2–1.4 | 1.7–1.9 | 0.8–0.85 | 2.1–2.2 | 515 |
| 100 files | 1.1 | 3.9–4.1 | 4.4 | 1.85–2.0 | 6.5–6.6 | 909 |
| 500 files | 3.7–4.0 | 6.2–6.6 | 7.1–7.6 | 3.7–4.05 | 14.2–14.8 | 1,804 |

- The first render after page load on the demo took 30–65 ms (cold JIT); after a 500-file import, 7–8 ms.
- Only the visible window of the spectrum is in the DOM: 32 columns at 1440 px for 100 and 500 files.
- Wall time from choosing a 500-file folder to the updated page, measured from the test driver: 263–266 ms (100 files: 68–110 ms). This includes Playwright overhead and reading the files.
- Phone at 500 files: 139 rows in the DOM (folder groups collapsed, at most 40 rows per group until "Show all"), 2,016 elements.

### Checked in the browser

- **Spectrum at scale:** no column narrower than 24 px; no directory-bracket or file-label collisions at 11, 100 and 500 files; the overview range and keyboard paging (Home, PageDown, End) are correct; a followed file is centred in the window.
- **Long paths:** a 70-character working directory and its file stay inside the readout, chain and spectrum boxes.
- **Budget:** the 34,155 B web chain against 32 KiB shows 1,387 B cut off on a linear scale (104.2% of the limit). A zero limit and an empty inventory show "no limit" and no `NaN` or `Infinity`.
- **Imports:** snapshot at 11, 100 and 500 files; folder at 100 and 500 through the real folder input.
- **Claude modes:** a two-file fixture loads 1, 2 and 1 files in fallback, both and CLAUDE.md-only modes.
- **Empty project:** the agent switch is shown, and the Doctor offers a starter draft for each agent. The core proposes the same `AGENTS.md` starter for all three (pre-existing behaviour, unchanged).
- **Audit:** schema 2 at 500 files, 264,534 bytes. Each record has path, kind and per-agent status and source only; no guidance text and no import strings appear.
- **Hostile input:** names and content with `<script>`, `onerror`, `onload`, `javascript:` links and quotes, and a hostile project name. Only the app's own script is in the DOM; no element has an event-handler attribute; no image or `javascript:` link was created; the title is unchanged; no dialog opened.
- **Fallback fonts:** with every font variable set to plain `sans-serif` and `monospace`, nothing is clipped, nothing collides and nothing scrolls sideways. Hosted CI on Ubuntu has none of the first-choice fonts, so it exercises the real fallbacks.
- **Dark mode and reduced motion:** the dark theme applies; with reduced motion there is no status-change pulse and the probe does not glide.
- **Overflow:** none at 320, 390, 600, 719, 720, 820, 1024, 1099, 1100, 1280 and 1440 px for 100 files, 500 files, the empty state and fallback fonts in dark mode.
- **Contrast** of the colour pairs that occur (text 4.5:1, marks and borders 3:1), with translucent washes composited:

| Pair | Light | Dark |
|---|---|---|
| Faintest text (`--ink-3`) on page / sheet | 4.92 / 5.84 | 6.77 / 7.28 |
| `--ink-3` on the selected verdict | 5.17 | 5.81 |
| Probe text on sheet | 5.09 | 10.77 |
| Alert text on sheet / on alert wash | 5.40 / 4.62 | 7.55 / 6.49 |
| Probe line, control border (non-text) | 3.43, 4.06 | 10.77, 5.48 |

- **Throughout:** no page errors, no dialogs, no requests other than the page itself and its own `data:` and `blob:` URLs, and the URL never changes.

### Defects found and fixed during this work

- At tablet and phone widths the grid kept named areas that no longer existed, which squeezed the spectrum into a narrow implicit column. Fixed before the first commit.
- In Table view, and with an empty inventory, the only desktop agent control was hidden with the spectrum rows. Fixed in `0393112`.
- Following a link to a file outside the window left it at the window edge. Fixed in `aef9aec`.
- Disclosure triangles disappeared on flex `summary` elements; the selected agent's status help repeated the reason for Not auto-loaded. Both fixed before the first commit.

### Screenshots

Actual production screenshots of `index.html` with synthetic data only, in [assets/b2-production](assets/b2-production): desktop light and dark, the full desktop page, 500 files (spectrum, chain and dark), Table view, the empty state, tablet light and dark, and phone light and dark with the readout open.

### Not done or not verified

- **T9 is still open.** The budget measures UTF-8 bytes of decoded text, not raw file bytes; a BOM-only file still counts as empty here while Codex counts it. The UI says which bytes it measures.
- **No user testing.** Whether a newcomer finds a meaningful finding within 60 seconds is unknown. The demo now opens on one, which is a design intent, not a result.
- **No accessibility audit or certification.** Checked: keyboard paths, focus restoration, `aria-activedescendant`, live announcements, colour-independent glyphs, 44 px phone targets and contrast. Not checked: screen readers (VoiceOver, NVDA), Windows High Contrast, zoom to 400%.
- **One browser engine.** Only Chromium was run; Firefox and Safari were not.
- **Design weaknesses that remain:** narrow directory brackets lose their labels at scale; the 500-file overview is for navigation, not reading; vertical labels are slower to read; red marks both Unknown and findings; on phones the tapped row scrolls under the sticky agent switch while its readout heading is shown.
- T11–T13 (symlink visibility, inline imports, Cursor status) remain deferred.

## Follow-up — T9 (completed after B.2)

The T9 limitation above describes the original B.2 commit, not the current implementation. Code head `ea9706b` implements a shared BOM-preserving lossy UTF-8 decoder, optional schema 1 raw-size metadata, plausibility checks for imported sizes, raw-byte-aware budgets with decoded-text fallback, Codex-specific Unicode whitespace handling, and corrected zero-budget wording. Audit schema 2 is unchanged. The review of 2026-12-12 confirmed [hosted CI](https://github.com/Rojinrn/contextcanvas/actions/runs/48872184700): 67/67 tests and both browser suites passed; build reproducibility passed. Snapshot metadata is not authenticated. Remaining edge cases include blank truncated prefixes, multi-environment budgeting, and decoded text exceeding the per-file cap. No live agent validation or new performance benchmark is claimed. See [VALIDATION.md](../VALIDATION.md) and [RULES.md](../RULES.md).
