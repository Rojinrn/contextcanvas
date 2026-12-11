# ContextCanvas creative directions (December 2026)

Three distinct visual directions for ContextCanvas. Each one is a working local prototype on the **same synthetic scenario**. Nothing here changes production code.

| Direction | Prototype | One-line idea |
|---|---|---|
| A. Context Atlas | [a-atlas.html](a-atlas.html) | The project is a surveyed sheet. The agent's predicted context is controlled territory, and the route is its walk from the project root. |
| B. Context Instrument | [b-instrument.html](b-instrument.html) | Context is measured: an instruction chain with bypassed stages, and a spectrum of every file for every agent read by a probe. |
| C. Overprint | [c-overprint.html](c-overprint.html) | Each agent prints its own plate (C, M, Y). Overprinting them shows agreement; the view is a proof, not the press run. |

Open the prototypes directly from disk; they need no server or network.
- **Hero frame:** add `?frame=hero`.
- **Dark appearance:** add `?theme=dark`.
- **Starting state:** `?agent=`, `?scope=` and `?file=` (and `?plates=cmy` in C) set it.
- **Launcher:** [index.html](index.html) shows every screenshot on one page.

## Shared ground rules

- **Same data in every direction:** [scenario.js](scenario.js) is generated from `src/demo.mjs` (synthetic) by the real `src/core.mjs`. All three directions show identical statuses, reasons, sources, findings, budget figures and Doctor advice. No data is invented.
- **Same first finding:** every direction opens on the scenario where the demo has something meaningful to say: Codex, working directory `src/ui`, with `src/ui/AGENTS.md` selected. That file is **Skipped**, because an `AGENTS.override.md` in the same directory takes precedence. The second finding is that `CLAUDE.md` imports `docs/missing.md`, which is not in the project.
- **Capabilities kept:**
  - agent selection and working-directory scope;
  - a context map, cross-agent comparison and file inspection with evidence (reason plus rule source);
  - relationships (imports), findings, Context Doctor, the budget, and an audit export that downloads schema 2;
  - import is shown as "Open folder", disabled in prototypes: demo only.
- **Kept as one controlled vocabulary:** the six statuses and their plain-language meanings from the product legend (`STATUS_HELP`). Each direction encodes them in its own visual language, never by colour alone.
- **Prediction, not observation, in each direction's own words:**
  - A: "Compiled from documented loading rules … a prediction, not a record of a session."
  - B: "Mode prediction."
  - C: "A proof from documented rules, not the press run."
- **Technical limits:** no dependencies, frameworks, web fonts or network requests. System font stacks are named for macOS, with Windows and Linux fallbacks.

## Domain exploration (shared, before any direction)

- **Domain:**
  - activation;
  - scope and working-directory ancestry;
  - precedence and shadowing (an override hides AGENTS.md);
  - imports and `@path` chains;
  - load order;
  - byte budget and truncation;
  - evidence and rule sources;
  - prediction versus observation;
  - skills that agents activate on demand;
  - rules scoped by globs.
- **Defaults this category falls into, and what replaces them:**
  - **Sidebar, header and cards dashboard:** a single working surface with one focal view.
  - **Node-link graph of files:** spatial or measured structures whose axes mean something.
  - **Near-black with a mint or acid accent:** the current app uses a dark ground with a pale mint accent. All three directions leave it.
  - **Big-number KPI cards:** the current app's "11 / 1 / 1" metric cards. Each direction puts counts inside the structure they describe instead.

---

## A. Context Atlas

**Manifesto.** A codebase already has geography: folders contain folders, an agent walks from the project root to where you work, and some places are inside its territory while others are not. Draw that honestly, label it like a careful map, and the invisible context becomes a place you can point at.

**Rationale (principles borrowed, not assets):**
- **Survey sheets:** nested administrative boundaries, drawn with dash-dot lines.
- **Aeronautical charts:** magenta marks controlled airspace and routes, so here magenta is the agent's route and its territory.
- **Cartographic lettering:** italic serif for regions, upright sans for places.
- **Hatching and stipple:** hatching marks partial or conditional areas, stipple marks unsurveyed ones.
- **Map scale bars:** the alternating segments become the files loaded in order.
- **Strip maps:** the linear road-trip map form becomes the mobile layout.

| Token | Value | Job |
|---|---|---|
| `--paper` | `#f6f7f4` | Sheet (cool white, not cream) |
| `--ink` | `#1c2630` | Names and boundaries of loaded parcels |
| `--boundary` | `#97a3ab` | District boundaries, quiet structure |
| `--route` | `#a3205f` | The agent's walk and imports; findings keys |
| `--territory` | `#f1d7e4` | Expected (predicted to load) |

- **Type:**
  - Iowan Old Style or Palatino italic for regions and section titles;
  - Avenir Next for places and UI;
  - SF Mono or Menlo only for literal paths and file text.
- **Status encoding:**
  - Expected: tinted territory with a bold outline;
  - Conditional: magenta hatching;
  - On demand: a dotted magenta outline;
  - Not auto-loaded: bare paper;
  - Skipped: a cross-hatched area with a dashed outline and the label *skipped*;
  - Unknown: stipple, as in *unsurveyed*;
  - Each status also carries a word in italic, as cartographers label sites.
- **Signature visual:** the magenta route from the project root to the working-directory crosshair. It shows the ancestry Codex actually walks.
- **Signature interaction, switching the agent:** the sheet keeps its geography, but the territory changes. Parcels that join get a `+` and parcels that leave get a `−`. A sentence states the difference, for example "Compared with Codex: + CLAUDE.md, docs/architecture.md joins; − src/ui/AGENTS.override.md leaves". The route animates (280 ms) only when the scope changes, because only then does it change.
- **Mobile:** the sheet becomes a strip map, a vertical route from the root to the working directory. Districts off the route hang beside it. Tapping a file opens its entry directly under the row and moves focus there, which fixes the earlier "inspector 3,000 px below" defect.
- **Dark appearance:** a night chart with navy paper and the same semantics.

| | |
|---|---|
| ![Atlas desktop, first frame](shots/a-desktop.png) | ![Atlas after switching to Claude Code](shots/a-switch-claude.png) |
| First frame: the skipped file is already explained | Signature: switching the agent shows what joins and what leaves |

| Mobile, first screen | Mobile, tapped file | Dark | README hero |
|---|---|---|---|
| ![](shots/a-mobile-first.png) | ![](shots/a-mobile-open.png) | ![](shots/a-dark.png) | ![](shots/a-hero.png) |

- **First use:**
  1. Open the app. The sheet shows Codex in `src/ui`, with two tinted parcels and note ② on `src/ui/AGENTS.md`.
  2. The gazetteer already says "Skipped for Codex: AGENTS.override.md exists here and takes precedence." This is the first meaningful finding, with no clicks.
  3. Switch to Claude Code. `CLAUDE.md` and `docs/architecture.md` join; the import routes and the broken route to `missing.md` appear.
- **README hero:** headline left, the sheet right, with Claude Code selected so the routes and the broken import are visible.
- **Implementation complexity: high.**
  - The prototype hand-places districts for 11 files. A real version needs a deterministic nested layout, such as a squarified treemap of directories with label collision handling. That layout is most of the work and most of the risk.
  - For a project of 500 files it would need zoom or folding, which a static SVG does not give for free.
- **Honest weaknesses:**
  - Maps of codebases are a known idea.
  - Beyond about 60 files the sheet becomes a dense treemap, and readability falls fast.
  - Hand-tuned beauty will not survive automatic layout without real design work.
  - The serif italic and magenta tint risk reading as "editorial".

## B. Context Instrument

**Manifesto.** Context is a quantity with a structure. An instrument does not decorate a phenomenon. It isolates it, scales it, and tells you when the reading is invalid.

**Rationale (principles borrowed, not assets):**
- **Spectrometers:** many samples compared line by line on a shared axis.
- **Signal chains with bypassed stages:** a skipped file is literally bypassed.
- **Aircraft-instrument failure flags:** red and white stripes mean "do not trust this reading", used here for Unknown status and findings.
- **Engineering panel lettering:** DIN Alternate, with Bahnschrift on Windows, the DIN-based face that ships with Windows.
- **Dark windows only where measurements live:** the faceplate stays light.

| Token | Value | Job |
|---|---|---|
| `--faceplate` | `#d7d9d3` | Enamel body (light) |
| `--engrave` | `#25282b` | Labels |
| `--window` | `#1a1d20` | Measurement windows only |
| `--trace` | `#f1efe6` | A lit reading |
| `--probe` | `#f0a43a` | Selection and probe; bypass |
| `--flag-red` | `#c4321d` | Failure flag: findings and Unknown |

- **Type:**
  - DIN Alternate (or Bahnschrift) for everything human-facing, with tabular numerals;
  - SF Mono or Menlo for paths, codes and file text.
- **Status encoding, by trace shape:**
  - Expected: a full line;
  - Conditional: a half line with a dashed ghost;
  - On demand: a hollow line;
  - Not auto-loaded: a baseline tick;
  - Skipped: a dim line struck through with ×;
  - Unknown: a striped flag;
  - Line width follows file size.
- **Signature visual:** the instruction chain. Stages are directories in modeled order; a skipped file hangs below its stage as *bypassed*. For Codex, a scale break and the "32 KiB assumed limit" index follow.
- **Signature interaction, the probe:** select any file and a probe line crosses all three agent strips. The readout lists every agent's verdict with its reason and rule source, the selected agent first. The arrow keys move the probe. Findings carry their stable code (`import-target-missing`) from audit schema 2.
- **Mobile:** the selector becomes a segmented control and a horizontal directory ladder. The spectrum rotates into rows with three agent lanes, and a tapped row opens its readout inline.
- **Dark appearance:** a night panel. Only the faceplate darkens; the windows keep their contrast.

| | |
|---|---|
| ![Instrument desktop, first frame](shots/b-desktop.png) | ![Instrument with Claude Code selected](shots/b-claude.png) |
| First frame: the chain shows the bypass, the probe sits on it | Claude Code: the chain follows imports; the spectrum compares all agents |

| Mobile, first screen | Mobile, tapped file | Dark | README hero |
|---|---|---|---|
| ![](shots/b-mobile-first.png) | ![](shots/b-mobile-open.png) | ![](shots/b-dark.png) | ![](shots/b-hero.png) |

- **First use:**
  1. Open the app. The chain reads "root: AGENTS.md → src/ui: AGENTS.override.md", with `AGENTS.md bypassed` hanging under `src/ui`.
  2. The probe already sits on the bypassed file, and the readout explains why for all three agents.
  3. Findings below show a flagged `import-target-missing` on `CLAUDE.md`.
- **README hero:** headline left; the spectrum window right with the probe on `CLAUDE.md`. It is legible as a thumbnail because the lit and unlit lines read at any size.
- **Implementation complexity: moderate.**
  - Every layout is one-dimensional: chain stages along x, spectrum columns along x, and rows on mobile. It is deterministic and testable.
  - The spectrum needs grouping or folding past about 80 files; the vertical rows already scale like a table.
  - Roughly the size of today's `ui.mjs` once refactored.
- **Honest weaknesses:**
  - Dark windows with an amber accent edge toward the "near-black with one bright accent" default.
  - Instrument styling can become a costume: the first draft's rotary dial was removed for this reason.
  - The spectrum is abstract; a beginner must learn that a full line means "loads".
  - It is less surprising than C as a screenshot.

## C. Overprint

**Manifesto.** An agent does not read your repository; it prints a selection of it into its context. Give every agent its own plate, pull a proof before the press run, and let the inks show where agents agree, where only one reads, and what nobody loads.

**Rationale (principles borrowed, not assets):**
- **Four-colour separation:**
  - one plate per agent;
  - conventional screen angles (C 15°, M 75°, Y 0°), so each plate also differs by texture, not only by hue;
  - multiply overprint, so agreement darkens.
- **Printer's slug line:** the information line outside the trim.
- **Crop and registration marks.**
- **The print control strip:** becomes the status legend.
- **Proofreaders' marks:** a caret for "insert" (a missing import) and a delete loop for a skipped file.
- **Knockouts:** text sits on knocked-out paper, so ink never lowers its contrast.

| Token | Value | Job |
|---|---|---|
| `--stock` | `#fbfbf9` | Paper; the proof is always on white stock |
| `--key` | `#000` | K plate: text and marks |
| `--cyan` | `#009fe3` | Codex plate |
| `--magenta` | `#e4007c` | Claude Code plate |
| `--yellow` | `#ffe100` (edge `#8f7f00`) | Cursor rules plate |
| `--booth` | `#e4e5e2` / dark `#2a2b2d` | Viewing-booth surround |

- **Type:**
  - Futura (falling back to Century Gothic) for names and UI;
  - SF Mono or Menlo for the slug line, paths and file text.
- **Status encoding, by ink coverage on each plate:**
  - Expected: a dense halftone;
  - Conditional: a sparse halftone;
  - On demand: a keyline;
  - Skipped: stripes;
  - Unknown: a dashed keyline;
  - Not auto-loaded: bare paper.
- **Signature visual:** halftone rosettes where plates overprint. A file every agent loads prints as a rich, near-black frame.
- **Signature interaction, overprinting plates:**
  - Start with the Codex plate alone, which answers "what does Codex load?".
  - Add plates: mixed ink means agents agree, pure ink means only one agent loads the file, and bare paper means no agent loads it automatically.
  - Each plate button shows its coverage: predicted bytes out of all bytes in the inventory.
- **Mobile:** the sheet becomes one column. The plates become ink pans fixed at the bottom, within thumb reach, and a tapped block opens its proof slip inline.
- **Dark appearance:** a viewing booth. Only the surround darkens; the proof stays on white stock, because ink needs paper.

| | |
|---|---|
| ![Overprint desktop, Codex plate](shots/c-desktop.png) | ![Overprint, all plates](shots/c-composite.png) |
| First frame: only the Codex plate is printed | Signature: all three plates overprinted |

| Mobile, first screen | Mobile, tapped file | Dark (booth) | README hero |
|---|---|---|---|
| ![](shots/c-mobile-first.png) | ![](shots/c-mobile-open.png) | ![](shots/c-dark.png) | ![](shots/c-hero.png) |

- **First use:**
  1. Open the app. The sheet's "Synthetic demo, proofed" headline, with three blocks inked cyan, is visible without explanation.
  2. The struck-through `src/ui/AGENTS.md` carries a proof mark, and the slip on the right explains the skip.
  3. Press `M Claude Code`: `CLAUDE.md` and `architecture.md` print magenta, and `AGENTS.md` turns rich dark, so both agree.
- **README hero:** headline left, the full three-plate proof right. Of the three, it is the one most likely to stop someone scrolling GitHub.
- **Implementation complexity: moderate.**
  - The layout is HTML columns of directory sections, with SVG patterns and `mix-blend-mode: multiply`.
  - No layout algorithm is needed. It scales like a list, with columns by directory.
- **Honest weaknesses:**
  - **Accessibility is the main risk.** Yellow ink on white is 1.27:1 and cyan is 2.87:1 as non-text contrast. Meaning survives through texture, words, the slip and the table, but the signature itself relies on seeing colour mix.
  - Reading which plates make a mixed colour takes learning; the slip carries the exact answer.
  - The print vocabulary must stay out of the labels, which the critique pass enforced.
  - The sheet risks reading as a poster before a tool.
  - The CMY icon reads as a generic colour-model diagram.

---

## Comparison

These scores (1 = weak, 5 = strong) are my reviewer judgement after building and critiquing each prototype. They are not results from user tests.

| Criterion | A. Atlas | B. Instrument | C. Overprint |
|---|---|---|---|
| Originality | 3 | 3.5 | 5 |
| Recognizability without logo | 3.5 | 4 | 5 |
| Information clarity | 4 | 4.5 | 3.5 |
| Developer usability (daily work) | 3 | 4.5 | 3.5 |
| Accessibility | 4 | 4 | 2.5 |
| Open-source presentation | 4 | 4 | 5 |
| Implementation effort (5 = least effort) | 2 | 4 | 4 |
| Long-term maintainability | 2.5 | 4 | 4 |
| **Total (out of 40)** | **26** | **32.5** | **32.5** |

## Recommendation: B, Context Instrument, with one condition

**Why B.**
- **It answers the five questions most directly:**
  - available context is the spectrum;
  - what the selected agent loads is the lit strip plus the chain;
  - why is the probe readout with its rule source;
  - what needs attention is the flags and coded findings;
  - what to improve is the Doctor plus the bypass.
- **Its layouts are one-dimensional and deterministic.** That fits the existing pure-core and dependency-free architecture and stays explainable to the project owner.
- **It scales to the 500-file limit:** the rows already behave like a table.
- **It meets accessibility without exceptions:** status is shape, not colour.

**Challenging my own recommendation.**
- **C ties B on points and beats it where an open-source project needs attention.** Its signature is the only one of the three that could not belong to any other product. It also expresses ContextCanvas's genuinely unique ability: comparing agents.
- **B's look sits closest to the "dark tool with one accent" default.** It is the safest of the three, and the brief warned against safe.
- **If growth matters more than daily efficiency right now, C is the better bet.** Its accessibility gap is a design problem: a high-contrast mode, or shapes per plate. It is not a dead end.

**The condition.** Before committing, run the same first-minute test with 5 developers on B and C (synthetic demo, no explanation) and record:
- the time to state why `src/ui/AGENTS.md` is not read by Codex;
- whether they can say which agents load `AGENTS.md`.

If C is as fast as B, choose C and budget for its accessibility work. Do not merge the two: overprint ink inside instrument windows would be two metaphors and no signature.

**Not recommended: A.** It is beautiful at 11 files, but its quality depends on a layout algorithm we have not designed. A map that degrades at 60 files fails the developers who need it most.

## Independent critique (degraded run)

> ⚠️ DEGRADED: single-context. Impeccable's critique expects its `detect` engine and two isolated subagents. Per your instructions I did not run its launcher or engine, and I did not start subagents. I applied Assessment A (design review, cognitive load, Nielsen heuristics, personas) myself against the screenshots.

| Heuristic (0–4) | A | B | C |
|---|---|---|---|
| Visibility of system status | 3 | 3 | 3 |
| Match with the real world | 3 | 3 | 2 |
| User control and freedom | 3 | 3 | 3 |
| Consistency and standards | 3 | 3 | 3 |
| Error prevention | n/a | n/a | n/a |
| Recognition rather than recall | 3 | 2 | 3 |
| Flexibility and efficiency | 2 | 3 | 2 |
| Aesthetic and minimalist design | 3 | 3 | 3 |
| Error recovery | n/a | n/a | n/a |
| Help and documentation | 2 | 2 | 2 |
| **Total** | **22/32** | **22/32** | **21/32** |

Error prevention and recovery are n/a: the prototypes have no destructive actions or input errors.

**Findings fixed during the critique:**
- **Metaphor labels were a second vocabulary (all directions).** "Edition", "Deviation log", "Calibration note", "Survey note", "Printer's note" and "Proof marks" made a beginner learn two languages. Labels now use the product's words (Agent, Findings, Context Doctor, Budget); the metaphor stays in the visuals.
- **The rotary dial in B was a costume.** It duplicated the radio list and was removed.
- **B's dim trace text was 2.82:1.** It was raised to 5.44:1.
- **Mobile entries in A and B overflowed sideways.** Long file text didn't wrap; fixed.
- **B's spectrum lines had no visible keyboard focus.** A focus ring was added.
- **A's route animated on every agent switch, although the route only changes with scope.** It now animates only on scope change, at 280 ms with ease-out.

**Open findings:**
- **Recall versus recognition (B, P2):** the spectrum's line shapes must be learned. The status key sits below the fold on desktop.
- **Help and documentation (all, P2):** none of the directions explains "context" itself to a first-timer.
- **Persona "Sam", accessibility (C, P1):** the overprint signature needs colour vision. Plates differ by halftone angle, but that difference is subtle.
- **Persona "Casey", mobile (all, P3):** the prototypes have no route back to the top after an inline entry opens.
- **Persona "Jordan", first-timer:** reaches the skipped-file explanation with zero clicks in all three. This is an assumption from the layout, not a tested result.

**Accessibility check (Vercel Web Interface Guidelines, final pass):**
- **Passed:**
  - every focusable element has a name;
  - visible focus everywhere (keyboard-tested by script);
  - `aria-live` on the inspector;
  - `prefers-reduced-motion` respected;
  - `touch-action: manipulation`;
  - tabular numbers in B;
  - no network requests;
  - no horizontal overflow at 390 and 1440 px.
- **Not done in the prototypes:**
  - a skip link;
  - writing state back to the URL (query parameters are read only);
  - HTML buttons instead of SVG `role="button"` in A's map and B's spectrum. Production should use real buttons or a roving `tabindex` inside one composite widget.

## Skill references: used, rejected, conflicts

| Reference (pinned) | Used for | Rejected, and why |
|---|---|---|
| `/design` (local skill) | Loaded at your request. Nothing from it was used beyond routing. | Its logo, icon, CIP and banner generators send prompts to Gemini, an external service, which you ruled out. Its shadcn/Tailwind routing conflicts with the dependency-free constraint and the anti-pattern brief. Icons were drawn by hand as SVG. |
| [Anthropic frontend-design `c82f95b`](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design/SKILL.md) (primary authority) | Grounding in the subject; the two-pass plan; the list of generated-design tells (cream with serif and terracotta; near-black with an acid accent; broadsheet hairlines; SaaS cards; all-caps eyebrows; middle-dot meta strings; mono for small labels; arrows); one bold move per direction; screenshot self-critique. | Deliberate exceptions: B and C use mono, but only for literal identifiers (paths, warning codes, file text) and C's slug line, which is machine text by origin. |
| [Interface Design `2f9be32`](https://github.com/Dammyjay93/interface-design/blob/2f9be3206855bcb2d1d0af262c8bae25cba6658d/.claude/skills/interface-design/SKILL.md) | Domain, colour world, signature and defaults before designing; the swap, squint, signature and token tests; token names from the product's world; 40–48 px hit areas; states. | Its Linear, Vercel and Apple calibration examples: the brief forbids reproducing them. "Shadows over borders": these directions use rules, textures and engraving, not elevation. "One accent": in C, the three process inks are data series, not accents. |
| [Impeccable `bc91dce`](https://github.com/pbakaus/impeccable/tree/bc91dceb9443dfa14e8c2f4b1e50cfeb30a8d382/skill/reference): critique, critique rubric, layout, typeset, Operate mode | Operate mode: the world lends only type, palette, density and one signature move, never a costume. This removed B's dial and the metaphor labels. Also the Nielsen scoring, cognitive-load checks and personas. | Its `detect` engine, launcher, hooks and subagent orchestration, per your instructions; the run is marked degraded. Conflict: Operate mode says a working screen must never read as a poster. C partly does, and I kept its sheet because the sheet is the data view. This is listed as C's risk. |
| [Emil Kowalski design engineering `8191efe`](https://github.com/emilkowalski/skills/tree/8191efe18fc813cc77854c0b7dc10960d18130fa/skills/emil-design-eng) | The animation decision framework: animate only to show a state change, under 300 ms, ease-out, never on frequent keyboard actions. Applied to A's route and B's removed dial. | Springs, gestures and drag: nothing here needs them. |
| [Vercel web-design-guidelines `18e8440`](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) | The final accessibility checklist, above. | Its font-preloading and CDN advice: these prototypes have no web fonts or CDNs. |

**Conflicts resolved explicitly:**
- **Brief versus Interface Design:** the brief says don't imitate Linear or Vercel; Interface Design uses them as calibration. The brief wins.
- **frontend-design versus Impeccable:** frontend-design invites aesthetic risk, while Impeccable's Operate mode limits the world on working screens. Resolution: risk lives in one signature move per direction; controls stay standard.
- **frontend-design ("no mono for small labels") versus the product:** paths and codes are literal data. Mono is allowed only for literals.

## Not verified

- **No user testing:** the 60-second first-minute target is not shown, only designed for.
- **Fonts:** only Chromium on macOS was tested. Fonts will differ on Windows and Linux, where the fallbacks have not been checked.
- **Scale:** each direction was rendered with the 11-file synthetic demo only. None was tested at 100–500 files.
- **Assistive technology:** only scripted keyboard checks. No screen-reader pass.
- **Colour blindness:** C's colour-blind behaviour is reasoned, not simulated.
