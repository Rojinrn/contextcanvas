# B.2 Context Instrument, refined (December 2026)

This refines Direction B from [the three creative directions](../2026-12-directions/README.md). It is still a design prototype: production code in `src/` is unchanged.

- **Prototype:** open [index.html](index.html) directly from disk. It needs no server or network.
- **Test inventory:** the selector in the top bar switches between the 11-file demo, a 100-file and a 500-file synthetic monorepo, and an empty folder.
- **URL parameters:**
  - `?theme=light|dark` sets the appearance;
  - `?frame=hero` shows the README image;
  - `inv`, `agent`, `scope`, `file`, `filter`, `q` and `limit` set the state, and the URL is updated as you work.

![B.2 desktop, light](shots/b2-desktop-light.png)

## What B.2 is

**Idea.** A spectrometer for context. Each file is a spectral line and each agent has its own spectrum. A probe reads one line across all agents at once and reports what each agent is predicted to do with that file, and why.

- **Light appearance:** looks like an absorption spectrum, with dark lines on a pale measurement sheet.
- **Dark appearance:** looks like an emission spectrum, with bright lines on a dark sheet.

The same glyphs and the same meaning carry across both.

**Signature: the context spectrum and its probe.**
- **Agents:** the three rows are the agents, and you select an agent by choosing its row.
- **Files:** the columns are files, grouped under directory brackets.
- **Probe:** a sodium-coloured line through one column. It moves with a click or with the arrow keys, and the readout beside it gives every agent's verdict, reason and rule source.
- **Large inventories:** above about 32 files, the spectrum adds an overview strip of the whole inventory and shows a window of files around the probe.

Above all, people should come away able to say why a file loads or doesn't, for each agent, at any size.

## Before and after

| | B (December directions) | B.2 |
|---|---|---|
| Desktop | ![](../2026-12-directions/shots/b-desktop.png) | ![](shots/b2-desktop-light.png) |
| Phone | ![](../2026-12-directions/shots/b-mobile-first.png) | ![](shots/b2-phone-first.png) |
| Dark | ![](../2026-12-directions/shots/b-dark.png) | ![](shots/b2-desktop-dark.png) |
| README hero | ![](../2026-12-directions/shots/b-hero.png) | ![](shots/b2-hero-light.png) |

**Changes from B:**

- **Surfaces.**
  - **B:** a grey enamel faceplate with black display windows, an amber accent, and DIN Bold for every label.
  - **B.2:** a tinted mineral body with pale measurement sheets in light mode and dark sheets in dark mode. Each colour has one job, listed below.
  - **Why:** B read as a dark tool with one accent, which Impeccable's Operate guidance calls the category default rather than restraint.
- **Type.** DIN is now used only for headings, numbers and agent names. Running text uses Avenir Next, and monospace is used only for paths, codes and file text, which are literal data. B's all-bold DIN made long reasons tiring to read.
- **Agent selection.** It moved from a separate list into the spectrum rows, so the chosen agent and its row are the same thing.
- **Scale.** B drew every file. It had rotated labels and no grouping, and it would not work past roughly 40 files. B.2 adds:
  - directory brackets;
  - a windowed detail view with an overview strip;
  - filters (All, Loaded by the selected agent, Agents differ, Findings) and a path filter;
  - an always-visible label for the probed file's directory.
- **Probe.** It is now drawn under the glyphs, so it never hides a reading. It glides for 140 ms on a click and does not animate on keys.
- **Budget.** The separate budget panel became a byte ruler under the instruction chain, plus an "Assumed limit" what-if. The partial-fit figures come from the real core (`contextBudget`), which follows the pinned Codex source, where Codex cuts project instructions at the limit.
- **Claude chains.** These now read in import order: each imported file follows the file that imports it. A missing import shows as a dashed red stage.
- **Phone.** B laid the spectrum out vertically, one row per file. B.2 adds:
  - an agent switch that stays visible while scrolling;
  - groups by top-level folder;
  - long groups showing 40 rows around the selected file, with "Show all";
  - the readout opening directly under the tapped row, with keyboard focus moved into it.
- **Empty folder.** It is now an invitation to act: explore the demo or open another folder.
- **Accessibility.**
  - The spectrum is one tab stop: a listbox using `aria-activedescendant`, with only the files in the window in the DOM.
  - The page has a skip link and a page heading.
  - The URL keeps the current state.
  - Changes of agent made from the keyboard are announced.
  - Every phone target is at least 44 px.
  - Control borders meet the 3:1 contrast needed for interface components.

## Design system

| Token (light / dark) | Job |
|---|---|
| `--body` `#e1e8e4` / `#12181a` | The instrument body, a committed tint rather than neutral grey |
| `--sheet` `#f8faf8` / `#0a0f11` | Measurement surfaces: the spectrum and the readout |
| `--ink` `#172024` / `#eef2ea` | Predicted to load (Expected) and primary text |
| `--potential` `#17706a` / `#5ccabb` | Could load (Conditional, On demand) |
| `--probe` `#a85400` (line `#cf6d00`) / `#ffb24d` | The probed file and the selected agent. The colour is that of sodium's spectral line, which spectrometers use for calibration. |
| `--alert` `#c42b1c` / `#ff7a66` | Needs a look: findings, Unknown, bytes beyond the limit |

- **Type:**
  - DIN Alternate (falling back to Bahnschrift) for headings, numbers and agent names;
  - Avenir Next (falling back to Segoe UI) for running text;
  - SF Mono (falling back to Cascadia Mono, then Menlo) for literal paths, codes and file text.
  - All are system fonts; no web fonts are loaded.
- **Spacing and borders:**
  - spacing on a 4 px base, tight inside instruments (4–12 px) and generous between them (24–48 px);
  - borders only, with 3–4 px radii and no shadows;
  - two sheets in total, the instrument and the readout, instead of a card per feature.
- **Status glyphs:** one shape per status, so colour is never the only signal.
  - Expected: a solid line;
  - Conditional: a half line in a dashed outline;
  - On demand: a hollow line;
  - Not auto-loaded: a baseline tick;
  - Skipped: a dashed outline marked ×;
  - Unknown: red and white stripes;
  - Findings add a red flag above the column.
- **Line width:** follows file size, between 3 and 9 px, using the square root of the size.
- **Motion:** only where it shows a change.
  - The probe glides for 140 ms on pointer clicks. Keyboard moves are instant.
  - After an agent switch, files whose status changed get one 400 ms ring.
  - Ruler segments move for 200 ms when the limit changes.
  - Reduced motion turns all of this off, and the measurement script checks it.
- **Icon:** equal-height spectral lines of different weights, one of them dashed (skipped), and the sodium probe. At 16 px it still reads as lines plus a probe. The first draft varied the line heights and read as a bar chart, so I changed it.

![Icon sizes](shots/b2-icon-sizes.png)

## First minute (designed, not tested with people)

1. **Open the app.** The demo is loaded with Codex in `src/ui`. The summary says Codex "is predicted to load 2 of 11 files".
2. **First finding, no clicks:** the probe already sits on `src/ui/AGENTS.md`. Its Codex reading is Skipped: "AGENTS.override.md exists here and takes precedence, even when it is empty". The instruction chain shows the same file hanging below `src/ui` as *skipped*.
3. **Second finding:** the red flag over `CLAUDE.md`. Choosing **Findings** shows `import-target-missing`.
4. **Compare agents:** press the down arrow or choose the Claude Code row. Columns whose status changed get a brief ring, the chain becomes `CLAUDE.md → AGENTS.md → architecture.md`, and the missing import appears as a dashed red stage.

## Scale tests (measured)

All numbers come from [tools/measure.py](tools/measure.py), which drives the prototype in headless Chromium on a MacBook (macOS, December 2026). The raw output is in [results/measure.json](results/measure.json). Timings are JavaScript render times on this machine. Use them to compare sizes with each other, not as absolute performance claims.

| | 11 files | 100 files | 500 files |
|---|---|---|---|
| Columns in the detail window at 1440 px | 11 (all) | 32 | 32 |
| File options in the DOM | 11 | 32 | 32 |
| Total DOM elements | 376 | 848 | 1,646 |
| Page load to first render, ms | 123.6¹ | 16.0 | 16.7 |
| Full render, ms | 27.9¹ | 5.4 | 5.4 |
| Probe move by keyboard, median / max ms (60 moves) | 1.0 / 1.5 | 2.2 / 4.4 | 3.5 / 4.8 |
| Agent switch, ms | 2.1 | 4.6 | 4.7 |
| Filter change, ms | 2.3 | 3.3 | 4.2 |
| Overlapping file labels | 0 | 0 | 0 |
| Directory labels overflowing their bracket | 0 | 0 | 0 |
| Longest path (characters) / readout overflow | 31 / none | 79 / none | 79 / none |
| Home, End, PageDown, Up/Down | all work | all work | all work |
| Tab stops on the page | 21 | 28 | 28 |
| Horizontal overflow at 320, 390, 768, 820, 1024, 1280 and 1440 px | none | none | none |
| Phone (390 px): tapped readout visible, below its row, focused | yes, top at 158 px | yes, 194 px | yes, 194 px |
| Phone targets under 44 px | 0 | 0 | 0 |
| Phone page height | 3,607 px | 5,816 px | 5,926 px |

¹ The 11-file demo was the first page the script loaded after starting the browser, so its numbers include a cold start. The 100- and 500-file runs came after a warm-up.

- **Data:** the 100- and 500-file inventories come from [tools/build-inventories.mjs](tools/build-inventories.mjs).
  - The input files are invented; every status, reason, finding, Doctor message and budget figure comes from `src/core.mjs`.
  - Running the generator twice produces byte-identical output.
  - They include a 32 KiB Codex overflow (34,155 B requested, 1,387 B cut in `packages/web/src/app`), an import cycle that appears only in `packages/api`, an empty override, duplicate instructions, incomplete skill metadata, a quoted `paths` key (Unknown), and paths up to 79 characters.
- **Not displaying everything at once:** at 500 files the detail view shows 32 columns. The overview strip shows every file at about 1.6 px each, for navigation only, and the filters reduce the set. For example, "Agents differ" leaves 156 files in `packages/api`.

![500 files, Agents differ filter](shots/b2-desktop-500-differ.png)

## Accessibility (measured)

- **Contrast:** every text token passes 4.5:1 and every non-text token passes 3:1, in both appearances.
  - Lowest text contrast: 4.92:1 for `ink-3` on the body in light mode.
  - Lowest non-text contrast: 3.42:1 for the control border on the body.
  - The probe line was 2.88:1 in a draft; I darkened it to `#cf6d00`, which gives 3.43:1.
- **Keyboard:**
  - Every focusable element has a name and a visible focus ring.
  - The spectrum is a single tab stop. Left and Right move the probe; Home, End, PageUp and PageDown jump; Up and Down change the agent and announce it.
  - Focus stays on the spectrum after these keys.
- **Reduced motion:** the agent-switch ring appears 13 times normally and 0 times with reduced motion.
- **Not tested:**
  - screen readers (VoiceOver, NVDA), even though the listbox follows the ARIA pattern;
  - browsers other than Chromium;
  - Windows and Linux fonts;
  - zoom past 100%;
  - forced-colors mode.

## Screenshots

| Desktop | | |
|---|---|---|
| ![](shots/b2-desktop-light.png) Light, demo | ![](shots/b2-desktop-dark.png) Dark, demo | ![](shots/b2-desktop-500-light.png) 500 files |
| ![](shots/b2-desktop-500-dark.png) 500 files, dark | ![](shots/b2-desktop-100-claude.png) Claude Code in `packages/api` (import cycle) | ![](shots/b2-empty.png) Empty folder |

| Tablet | | |
|---|---|---|
| ![](shots/b2-tablet-light.png) 820 × 1180 | ![](shots/b2-tablet-dark.png) Dark, 100 files | ![](shots/b2-tablet-landscape.png) 1180 × 820 |

| Phone | | | | |
|---|---|---|---|---|
| ![](shots/b2-phone-first.png) First screen | ![](shots/b2-phone-open.png) Tapped file | ![](shots/b2-phone-dark.png) Dark | ![](shots/b2-phone-500.png) 500 files | ![](shots/b2-phone-500-list.png) 500-file list |

| Instruction chain and budget | |
|---|---|
| ![](shots/b2-chain-partial-fit.png) 500 files: Codex cuts 1,387 B | ![](shots/b2-chain-demo-limit-128.png) Demo with a 128 B what-if limit |
| ![](shots/b2-chain-claude-imports.png) Claude Code import order and a missing import | ![](shots/b2-spectrum-500.png) Spectrum with overview at 500 files |

**README hero** (1280 × 640, light and dark for GitHub's `<picture>`):

![](shots/b2-hero-light.png)
![](shots/b2-hero-dark.png)

## Design references: used, rejected, conflicts

I used each reference only for its own phase. No generators, launchers, hooks or installs were run, and nothing was sent to an external service.

| Reference (pinned, as before) | Used for | Rejected, and why |
|---|---|---|
| Anthropic frontend-design `c82f95b` (primary) | A token plan reviewed against generated-design tells before building; one bold move (the spectrum) with everything else quiet; screenshot self-critique after each pass; sentence-case copy written from the user's side. | Nothing rejected. The dark appearance is near-black with a bright accent, which is a listed default, so it is kept honest by four colours that each carry data. See the weaknesses. |
| Interface Design `2f9be32` | Domain, signature and defaults before layout; density as a decision (46 px rows, 24 px minimum columns); one depth strategy (borders only); four text levels. | "Shadows over borders": it contradicts the borders-only choice that the same skill recommends for dense technical tools. |
| Impeccable `bc91dce` (Operate mode, layout and critique, local text only) | The world lends type, palette, density and one signature move, while controls stay native (selects, radios, a search field). This led to the committed palette and to two sheets instead of five. I also used its layout questions and the critique below. | The `detect` engine and the subagent critique, as you instructed, so the critique below is a degraded, single-context run. |
| Emil Kowalski design engineering `8191efe` | No animation on keyboard or other frequent actions; pointer-only probe glide under 300 ms; ease-out curves; reduced-motion support. | The 400 ms agent-switch ring is longer than its 300 ms guidance. I kept it because it is a one-off cue after a deliberate, infrequent action, it never blocks input, and it is off with reduced motion. |
| Vercel web-design-guidelines `18e8440` | The final checklist: skip link, page heading, focus-visible, live region, labelled inputs, URL state, `color-scheme`, tabular numbers, the `…` character, `touch-action`, reduced motion. | Font preloading and CDN advice: there are no web fonts or CDNs here. |

## Critique (degraded run)

> ⚠️ Degraded: single context. Impeccable expects its detector and isolated subagents, which I did not run, as you instructed. These are my scores against its heuristics, from the screenshots and the measurements.

| Heuristic (0–4) | B | B.2 |
|---|---|---|
| Visibility of system status | 3 | 4 (summary sentence, probe, window range, URL state) |
| Match with the real world | 3 | 3 (the spectrum must be learned; the key and summary help) |
| User control and freedom | 3 | 3 |
| Consistency and standards | 3 | 4 (native controls, one glyph set everywhere) |
| Recognition rather than recall | 2 | 3 (key next to the data; every reading also in words) |
| Flexibility and efficiency | 3 | 4 (filters, path search, keyboard map, deep links) |
| Aesthetic and minimalist design | 3 | 3 |
| Help and documentation | 2 | 2 |

**Remaining weaknesses, most important first:**

1. **No user testing.** The first-minute story is designed, not shown to work. Whether a newcomer reads a full line as "loads" without the key is unknown.
2. **The spectrum must be learned.** At 500 files the overview strip is a fingerprint for navigation, not something people can read. Most of its information is tiny teal marks.
3. **Vertical labels.** They pack well and look like a spectrum's line labels, but reading them takes a head tilt. The readout and the directory label for the probed file compensate; I have not measured whether that is enough.
4. **Dark mode sits near a default.** Near-black with an amber accent is a listed generated-design tell. It depends on teal, red and the glyph shapes to stay distinct.
5. **Red has two meanings.** Unknown stripes and findings share it on purpose ("needs a look"), but some people may read Unknown as an error.
6. **Working directory.** The prototype offers only directories it has precomputed. The real app needs a way to pick any directory, which is not designed yet.
7. **Long Claude chains wrap.** At 100 files the chain has 9 stages and wraps onto two lines. The missing import sits at the end of the chain rather than next to the file that imports it.
8. **Phone.** The phone keeps the glyphs but not the shape of the spectrum, so its signature is weaker than on desktop.
9. **Fonts are system-dependent.** DIN Alternate ships only in bold on macOS. The Windows fallbacks (Bahnschrift, Segoe UI) are untested.
10. **Prototype data size.** The 500-file inventory is 486 KiB of precomputed JavaScript. Production would analyze in the browser, as the app already does.

## Effort if approved

**Effort: moderate.**
- Every layout is one-dimensional and deterministic: columns along x, stages along x, and rows on phones.
- The prototype is about 900 readable lines of JavaScript plus 440 lines of CSS. A production version would split `ui.mjs` into spectrum, chain, readout and findings modules and keep `core.mjs` unchanged.
- The only new core-side need is a working-directory picker; the prototype's data (statuses, reasons, references, budget entries) already exists.

## Regenerate

```bash
node docs/design/2026-12-instrument-b2/tools/build-inventories.mjs
```

The measurement and capture scripts need Python Playwright with Chromium installed outside the repository (they are not part of `npm test`):

```bash
python docs/design/2026-12-instrument-b2/tools/measure.py > docs/design/2026-12-instrument-b2/results/measure.json
```

```bash
python docs/design/2026-12-instrument-b2/tools/capture.py
```
