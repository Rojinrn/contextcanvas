# ContextCanvas v0.2 integration and quality review — 2026-12-11

Reviewer: Claude Code (AI-assisted independent review, requested by the project owner).
Branch: `integration/v0.2-review`, built from `main` (`d498009`) without modifying `main`.
Scope: PRs #6, #7, #9, #11, #13 and release candidate #17; issues #1–#5, #8, #10, #12, #14–#16 read for context. #15 and #16 were not implemented.

Labels used below:
- **Executed** means I ran it in this session and saw the output.
- **Read** means I inspected code or docs but did not execute them.
- **Assumption** is marked as such.

---

## 1. Executive summary

The integrated v0.2 candidate is **sound enough for owner review, not yet for a public release**.

- The core model is small and pure, and it is honest about the limits of static prediction. Escaping is consistent: none of the XSS probes I ran executed, and the page made no network requests in any tested scenario.
- The stacked PRs merge without conflicts. My independent merge of the stack produced a tree identical to #17's before its own release-check commit. That commit only adds CI, tests and docs, and I adopted it unchanged.
- I found and fixed three reproducible defects, each with a regression test:
  1. **Keyboard focus was lost** after activating any agent lens, map node or matrix row. Focus fell back to `<body>`, so keyboard and screen-reader users lost their place on every selection.
  2. **False "Identical instructions" finding** for directory wrappers such as `CLAUDE.md` and `src/CLAUDE.md` that each contain only `@AGENTS.md`. Issue #8's acceptance criteria say wrappers must not trigger.
  3. **Wrong Claude rule prediction.** Root `.claude/rules/*.md` files without `paths` frontmatter were predicted Conditional. Claude's official documentation says they load at launch.
- The biggest product risk is **first-use comprehension**, not code quality:
  - On a desktop, the one sample finding sits about 2,100 px down the page.
  - On a phone, the inspector sits about 3,000 px below the map. Tapping a file appears to do nothing.
  - "On demand" mixes skills, which an agent can activate, with plain docs that nothing loads automatically.
- The no-dependency architecture remains appropriate at about 600 lines of product code. A worst-case 500-file inventory analyzes in about 15 ms. Readability is the weaker point: many dense one-line functions will be hard for the owner to maintain.

## 2. Architecture assessment

**What works**
- There is a clear boundary: `core.mjs` holds pure functions, `ui.mjs` handles DOM rendering, `scan.mjs` handles Node I/O, and `build.mjs` concatenates them. That boundary makes the core easy to test.
- Predictions are never promoted to observations. No status `Observed` exists, and a test guards this.
- The audit export deliberately omits file contents and free-text reasons.
- `build.mjs` is deterministic. CI verifies that the generated `index.html` matches a fresh build.
- Contributor guidance (AGENTS.md, CLAUDE.md importing it, and a narrowly scoped review skill) dogfoods the product's own advice.

**Weaknesses and technical debt**
- **Readability.** `core.mjs` and `ui.mjs` use long single-line functions: the `analyze` loop, `visit`, `native`, the whole `render`, and `browser-smoke.py` (one statement chain longer than 2,000 characters). This conflicts with the goal of keeping the code understandable for the owner. Reformatting it is mechanical but deserves its own PR so behavior changes stay reviewable.
- **Rule knowledge is scattered.** Adding an agent means editing several places by hand:
  - `kind()` and the branches in `native()`;
  - the root path lists in `setupAdvice()`;
  - the Codex filename regex, repeated four times;
  - the `claudeDir` calculation, duplicated in `native()`;
  - the matrix headers, hardcoded in `src/index.html` while the cells come from `AGENTS`;
  - the excluded directory list, duplicated in `scan.mjs`;
  - the Codex documentation URL, hardcoded in `ui.mjs` instead of `SOURCES`.

  A small per-agent rule table would cut this down. That should be evidence-led, when a fourth agent is actually needed.
- **Status vocabulary.** `On demand` is the fallback for "no relationship modeled" (README, docs) and also the state for skills. Those mean different things to a user.
- **Import traversal** walks every path to depth 4 with no memoization. That is correct, but in theory exponential. I measured 1.5 s for a deliberately dense 150-file import graph. A realistic 500-file inventory takes 15 ms per render. This is low risk, and worth a "best depth seen" memo if real projects show large import graphs.
- **`render()` re-analyzes on every keystroke**, although search and category filters do not affect the model. That is fine at the measured 15 ms; memoize only if the caps grow.
- **The Doctor and Budget panels** are long, verbose blocks that dominate the page. Their value per pixel is lower than the map and the findings (see §6).

**Dependency-free?** Yes, keep it. A bundler, framework or graph library would add more maintenance than it saves at this size. The one test-only dependency (Playwright 1.65.3, pinned, Python) is justified, and it is already used in CI.

## 3. Findings

### Critical
None found. No data leaves the machine, no scanned content executes, and `main` is untouched.

### High
| # | Finding | Evidence | Status |
|---|---|---|---|
| H1 | Keyboard focus is lost on every agent, map or matrix selection: `render()` replaces the focused button. | Probe: `document.activeElement` was `BODY` after Enter on a node, an agent lens or a matrix row. | **Fixed.** Focus returns to the re-rendered control. Smoke test asserts it. |
| H2 | On narrow screens (≤550 px) the inspector renders after the map, budget, doctor and findings sections, about 3,000 px below the map at 390 px wide. Tapping a file gives no visible feedback. | Probe: inspector top at y=3369 for a 4,270 px page at 390×844; screenshot `assets/2026-12-11-mobile-390-full-page.png`. | Not fixed: this is a layout/UX decision for the owner (see R2). |

### Medium
| # | Finding | Evidence | Status |
|---|---|---|---|
| M1 | Identical import-only wrappers in different directories (`CLAUDE.md` and `src/CLAUDE.md`, each `@AGENTS.md`) were reported as identical instructions, contrary to #8's acceptance criteria. | Probe output: `[ 'CLAUDE.md', 'src/CLAUDE.md' ]`. | **Fixed.** Files whose non-blank lines are all standalone imports are skipped. Unit test added. |
| M2 | Root `.claude/rules/*.md` without `paths` was Conditional, but the official docs say such rules load at launch. | https://code.claude.com/docs/en/memory, re-read 2026-12-11. | **Fixed.** Now Expected; path-scoped and nested rules stay Conditional. Unit test added; `docs/RULES.md` updated with the source. |
| M3 | Claude recognizes `@path` imports anywhere in the text, but the parser only sees standalone lines. Inline imports are missed, so their targets show as "On demand". | Same documentation. | Documented in RULES.md; not changed (would be a parser change that needs fixtures; see R5). |
| M4 | Codex documentation says it "stops adding files" at the byte limit and does not say whether a straddling file is cut. The Budget Explorer shows a "Partially fits" truncation as if established. | https://learn.chatgpt.com/docs/agent-configuration/agents-md (redirect target of the developers.openai.com URL). | **Resolved by source evidence (follow-up).** Pinned Codex source calls `data.truncate(remaining)`, so the partial-fit visualization is kept. Evidence and limits are recorded in RULES.md. The installed Codex version and real sessions remain unverified (#1). |
| M5 | "On demand" conflates "agent can activate this skill" with "nothing loads this file automatically" (README, docs). First-time users will read it as "the agent loads it when needed". | Sample map: README.md and docs/product.md sit in the same "On demand" group as skills. | Recommendation R3. |

### Low / non-critical
- **L1.** The CLI decodes with `Buffer.toString`, which keeps a BOM. The browser uses `File.text()`, which strips it. Byte counts for a file with a BOM therefore differ by 3 bytes between the CLI and a folder import (executed: 4 vs 1 bytes for BOM+`A`).
- **L2.** Mobile tap targets are 15–21 px tall for file links and source links, below the WCAG 2.2 target-size minimum of 24 px (executed measurement at 390 px).
- **L3.** The audit export keeps only `warnings[].path`, with no category. That is safe, but nearly useless for CI or diffing. A fixed warning *code* (not free text) would keep the privacy guarantee.
- **L4.** A line containing only `@octocat` (a mention) is treated as an import and becomes an "Unresolved" finding.
- **L5.** Cursor rules with `globs` or `description` but no `alwaysApply` show as `Unknown`, while the reason text still describes the glob or description. The two look inconsistent.
- **L6.** Fence detection toggles on any ``` or ~~~ line and does not match the opening fence type.
- **L7.** The CSP needs `script-src 'unsafe-inline'`. A sha256 hash of the single inline script could be computed in `build.mjs`. That is defense-in-depth only, since no injection was found.
- **L8.** The PR descriptions for #9, #11 and #13 say the browser smoke test was "not executed". It has now been executed (CI on #17, and locally here) and passes; the PR text is stale.

## 4. Actual test results (executed 2026-12-11, macOS, Node v22.23.1)

| Check | Result |
|---|---|
| `npm test` on each PR head (#6, #7, #9, #11, #13, #17) | 13, 14, 17, 21, 25 and 26 tests respectively; all pass |
| `npm run build` + `git diff --exit-code index.html` on each head | Reproducible on every branch |
| Independent merge of stack vs #17 (before its release-check commit) | Identical trees; no conflicts |
| Hosted CI (`gh pr checks`) on #6–#17 | All reported `pass`; #17 includes the `browser` job |
| `npm test` on this branch (before fixes) | 26/26 pass |
| New regression tests before fixes | 2 unit failures, plus a smoke failure (`AssertionError: BODY`), as expected |
| `npm test` on this branch (after fixes) | **28/28 pass** |
| Build twice, sha256 compare | Identical hashes; reproducible |
| `python test/browser-smoke.py` (Playwright 1.65.3, Chromium headless shell 159, direct `file://` navigation, no `set_content` fallback) | **PASS** before and after fixes, about 4.6 s |
| Self-scan (`SELF_SCAN` line) | 10 artifacts, 1 reference, 0 findings; Codex expected 1,957 B; Claude expected 2,207 B |
| Extra Chromium probe: widths 320/390/768/1024/1280 | No horizontal overflow at any width |
| Extra probe: hostile snapshot (HTML in paths, project name, file text, front matter) | No script executed, no injected elements; zero HTTP requests |
| Analyzer timing, 500-file realistic inventory | About 15 ms per analyze + budget + doctor |

Not executed: real Codex, Claude Code or Cursor sessions; Firefox, Safari and Windows; the real OS folder picker (Playwright sets files programmatically); hosted CI for this branch (it runs when the branch is pushed); private projects.

Playwright and Chromium were installed only into a temporary venv outside the repo, from the version pinned in `test/requirements.txt`.

## 5. Security and privacy

- **XSS** (executed): payloads in file paths, file text, front matter and the snapshot `project` field all rendered as text. `esc()` covers every interpolation of user data; the project name, scan note and errors use `textContent`. External links use `rel="noopener noreferrer"`.
- **Network** (executed): no HTTP(S) requests during the smoke test or the probes. The CSP sets `connect-src 'none'` and `form-action 'none'`.
- **Path traversal** (read and unit-tested): `safePath` rejects absolute paths, `..`, `.`, empty segments, backslashes and NUL. Import resolution refuses to climb above the root and refuses `~`, `:` and `\`.
- **Scanner** (read and smoke-tested):
  - It skips symlinks, caps entries, files and bytes, and never executes anything.
  - It writes the snapshot with `wx` and mode `0600`.
  - It is not hardened against a tree being modified during the scan (documented).
- **Privacy**:
  - Snapshots contain full file text and are git-ignored by name pattern.
  - Audits omit bodies, but paths can still be sensitive (documented in DOGFOODING.md).
  - The self-scan test prints counts only.
- **Unverified**: the browser folder picker's handling of hidden files and symlinks on each OS.

## 6. UX assessment (first-time developer perspective)

Screenshots (actual, Chromium):
- `assets/2026-12-11-desktop-first-view.png`
- `assets/2026-12-11-mobile-390-first-view.png`
- `assets/2026-12-11-mobile-390-full-page.png`
- `assets/2026-12-11-dogfood-self-scan-claude.png`

They were captured before the focus fix, which does not change the visuals.

- **Is it immediately understandable?** Partly. The headline, metric cards and agent lenses are clear, and the "Predicted, not observed" phrasing is excellent. A newcomer will not know what "Expected / Conditional / On demand / Skipped" mean until they click a file. Nothing on the page explains the statuses before that.
- **A meaningful finding within 60 seconds?** On desktop with the sample, only if you scroll. The single finding (`@docs/missing.md` unresolved) is at the bottom, below two large advisory panels. The most interesting sample insight is that each agent sees a different set of files. It is visible, but only by toggling lenses, and nothing prompts you to do so. On the project's own repository the tool correctly reports zero findings, which is honest but gives no "aha".
- **Confusing parts:**
  - the "On demand" bucket (see M5);
  - the "Claude instruction mode" labels, which do not match Claude's documented setting names;
  - the working-directory field, which only applies on blur or change;
  - the Budget Explorer, which shows five status bars before the single Codex scenario that matters;
  - the Doctor's three generic tips, which repeat on every project.
- **Genuine value:**
  - the agent-lens map plus the "Why <agent>?" inspector;
  - the cross-agent matrix;
  - unresolved import findings;
  - nested-scope simulation;
  - the Codex byte-budget scenario for large AGENTS.md chains.
- **What would stop me recommending it today:**
  1. The mobile and narrow-window inspector placement (H2).
  2. Statuses that need a glossary.
  3. Predictions are still unvalidated against a real agent session (#1). One confirmed mismatch-and-fix story would build more trust than more panels.

## 7. Prioritized recommendations

1. **R1. Consolidate.** Review and merge this branch (or #17 plus these fixes) as the single v0.2 candidate. Then close #7, #9, #11 and #13 as superseded instead of merging them individually; their generated `index.html` changes would conflict out of order.
2. **R2. Narrow layouts.** Show the inspector immediately after the selected node, or as a dismissible sheet, below 850 px. Alternatively, move focus to the inspector heading on narrow widths, as reference links already do. Add a smoke assertion.
3. **R3. Status vocabulary.** Split `On demand` into "Skill (agent may activate)" and "Not auto-loaded". Add a one-line legend above the map. This needs no rule changes.
4. **R4. Findings first.** Move Review findings directly under the map and collapse Budget and Doctor by default. This is the cheapest change toward #14's 60-second goal. Measure it with testers rather than assuming.
5. **R5. Fidelity.** Do these as rule changes with fixtures, per AGENTS.md:
   - inline `@imports` that skip code spans (M3);
   - Claude setting names (`claude-md-or-agents-md`, and so on) in the mode selector;
   - ~~one real Codex session to settle whether a straddling file is truncated (M4)~~ settled by pinned source evidence; a real session is still part of #1.
6. **R6. Readability.** Reformat `core.mjs`, `ui.mjs` and `browser-smoke.py` in a no-behavior-change PR. Extract a per-agent rule table only when a fourth agent is needed.
7. **R7. Validation gate (#1).** One real dogfooding session on a trusted project with two agents, recording only redacted observations. This matters more than any new feature, including #15 and #16.
8. **R8. Minor:**
   - stable warning codes in the audit export (L3);
   - normalize the BOM in the CLI (L1);
   - 24 px tap targets (L2);
   - a hash-based CSP (L7).

## 8. Remaining uncertainties

- Whether predictions match real sessions for any agent version. No live agent was run.
- Codex: the pinned source (commit `ec29bc2`, see RULES.md) settles truncation, separators and the global file for that revision. Still unverified: the Codex version a user actually runs, configured fallback filenames and root markers, and project trust.
- Claude: whether nested `pkg/.claude/rules/` directories are discovered, kept Conditional here. Also how the `managed-only` mode, user-level `~/.claude` files and plugin-version differences affect results.
- Cursor: the docs redirected to a different product at the time of the earlier review (RULES.md). The Cursor lens is the least verified.
- Several sources cited in issues #8–#16 (arXiv IDs, community issues, blog posts) were not independently verified in this review. Only the Claude memory and Codex AGENTS.md docs were re-read.
- Browser folder-picker behavior on Safari, Firefox and Windows.

## 9. Proposed integration and release plan

1. The owner reviews the draft PR for `integration/v0.2-review`: the diff on top of #17 is small (three fixes, tests, docs and this report). Confirm hosted CI (`test` + `browser`) is green on the pushed branch.
2. If accepted, merge this branch into `main` with a merge commit, preserving PR history. Close #17 and the stacked PRs (#7, #9, #11, #13) and #6 as included, linking this PR. Do not merge them separately.
3. Next PRs, in order: R2 + R3 + R4 (UX, with before/after screenshots), then R6 (format only), then R5 (rule fidelity with fixtures).
4. Run the #1 real-project validation, then the #5 release gate: license, name check and a history scan for private data. The repository stays private until the owner decides.
5. Revisit #15 and #16 only after #1 has produced evidence.

## Follow-up — 2026-12-11 (after architecture review)

The lead architect's review on PR #18 pointed to the Codex source. Reading `agents_md.rs` at commit `ec29bc2` confirmed truncation (M4 resolved). It also showed one thing the earlier review missed: Codex selects one file per directory **by existence**, so an existing empty `AGENTS.override.md` shadows `AGENTS.md`. The current rule and its test assume the opposite. The owner approved the correction as task T4. Approved follow-up order: T1–T3 (evidence, golden tests, formatting only), T4–T5 (rule correctness), T6+T10 (status vocabulary and audit schema 2), T7–T8 (narrow-screen inspector and first-use layout). The v0.2 integration candidate and the public release are separate milestones.

### T4–T5 results (executed 2026-12-11)

- **T4:** an existing empty or whitespace-only `AGENTS.override.md` now shadows `AGENTS.md` in its directory (Codex), matching the pinned source. The budget chain and Doctor follow from the corrected status (tested). The golden diff is limited to the override fixture, plus reworded reason text for nonempty overrides.
- **T5:** a root Claude rule is Expected only without front matter, or with well-delimited front matter that has no possible `paths` key. Quoted, indented or flow-style `paths` keys, merge keys and malformed delimiters are Unknown (8 forms tested). The Doctor now counts unscoped root rules as existing guidance for Claude Code.
- **Verification:** 35/35 unit and golden tests; each commit tested and rebuilt reproducibly on its own; browser smoke test PASS; the self-scan of this repository is unchanged (11 artifacts, 0 findings).
- **Still unverified:** real Codex and Claude Code sessions; Claude's exact YAML handling (its docs say a parse error loads the rule as unscoped; we report Unknown instead); and BOM-only files, which Rust `trim()` treats as nonempty.

### Explicit YAML keys, T6 and T10 results (executed 2026-12-11)

- **Explicit YAML keys (from architecture review):** reproduced. `? paths`, escaped double-quoted keys (`"pa\x74hs"`, `"paths"`) and a top-level sequence were Expected; they are now Unknown. Unindented front-matter lines must be blank, comments or plain `key:` entries; anything else is Unknown. It remains a small whitelist, not a YAML parser.
- **T6:** `Not auto-loaded` is a core status for files with no modeled automatic loading; `On demand` applies only to skills in the selected agent's own skill directory (tested). A status guide above the map gives one plain meaning per status. The same text is the tooltip of every badge (map, matrix, inspector, Budget Explorer) and is repeated in the inspector. Golden diff (330 lines) checked mechanically: only the rename and the matching byte totals.
- **T10:** findings carry stable codes set where they are generated (`WARNING_CODES`). The audit is now schema 2 with `{code, path}` warnings and nothing else new; see `docs/AUDIT.md`. The snapshot format is unchanged (schema 1); importing an audit file is refused. Golden diff checked mechanically: codes added and schema bumped only.
- **Verification:** 40/40 unit and golden tests; each of the five commits tested and rebuilt reproducibly on its own; browser smoke test PASS, including the new legend and audit checks; no horizontal overflow from 320 to 1440 px; the self-scan has 12 artifacts (new `docs/AUDIT.md`) and 0 findings.
- **Open questions:** duplicate-instruction findings export only the first path, since which files share identical text is derived from content. Consumers of schema 1 must map the non-skill `On demand` value to `Not auto-loaded`. No real agent sessions were run.

### T7 and T8: B.2 in production (executed 2026-12-11)

- **What changed:** the approved B.2 "Context Instrument" design (PR #19) replaces the grouped map and runs on live analysis. On phones, tapping a file opens its readout directly under the row and moves focus to it (T7, the original phone defect). Findings and status notes are summarized at the top, the demo opens on a real finding, and Budget and Doctor sit below the instrument instead of beside it (T8). The budget ruler is linear, with a separately labelled magnified bar for small chains. Plan, parity checklist, measured results and screenshots: [2026-12-11-b2-production.md](2026-12-11-b2-production.md); decision: ADR-004 in [ARCHITECTURE.md](../ARCHITECTURE.md).
- **Verification:** 59/59 unit and golden tests; reproducible build; browser smoke test PASS (every earlier check kept); new production browser test PASS on three runs (11, 100 and 500 files; timings, phones, empty states, downloads, hostile input, fallback fonts, dark mode, reduced motion, contrast; no network requests or URL changes).
- **Not verified:** user testing and the 60-second goal; screen readers; Firefox and Safari. T9 (raw byte counts) remains open.

## Follow-up — T9 and owner validation gate (2026-12-12)

T9 and the zero-budget correction are implemented at `ea9706b`. This supersedes the earlier open BOM/raw-size items, subject to the known limits in RULES.md. Folder and CLI imports share a BOM-preserving decoder. Raw sizes are recorded where available and snapshot size metadata is plausibility-checked; older snapshots retain decoded-text estimates. Audit schema 2 is unchanged. [Hosted CI](https://github.com/Rojinrn/contextcanvas/actions/runs/48872184700) was independently checked: 67/67 tests passed, both browser suites passed (including byte parity and malformed sizes), and the build is reproducible. No real-session validation or user study yet. T11–T13, #15 and #16 remain deferred. Proceed to owner dogfooding and issue #1; no main merge or public release is authorized by this report.
