# Verification — 2026-12-10

- 13/13 Node unit tests passed (Node v22.16.0).
- CLI fixture: four recognized artifacts including a dot-directory skill; one symbolic link skipped.
- Chromium smoke check executed with generated HTML injected via Playwright `set_content` because direct `file://` navigation was blocked by the test environment. Checked synthetic data, agent switching, evidence inspection, matrix, search, nested scope, snapshot import, hostile HTML as text, audit download without document contents, folder picker, sample reset, absence of HTTP requests during tested interactions and mobile viewport width. All passed.
- `docs/assets/preview.png` is a screenshot of the running prototype with synthetic data, not a mockup.
- Not tested: actual agent sessions; full browser/platform compatibility; local file navigation in this environment; hosted CI; user's private repositories; hostile filesystem races; all YAML and import cases. The folder picker can vary by platform. Use a stable trusted directory and the CLI if hidden files or symlinks matter.

## v0.2 candidate validation plan — 2026-12-11

This entry defines release checks, not results. The latest candidate combines the stacked features with the Research before implementation contributor instructions. Unit tests, deterministic HTML rebuild, self-scan and Chromium smoke tests must pass before review. Browser smoke now attempts direct file navigation by default and checks page errors and HTTP requests through the final scenario. Explicit set_content fallback remains available but does not establish file:// compatibility. The browser dependency is test-only. See the candidate PR and Actions logs for actual results; real agent behavior, other browsers/platforms and private-project feedback remain separate release gates.

Research: https://playwright.dev/python/docs/ci and https://playwright.dev/python/docs/browsers describe CI Chromium installation; https://pypi.org/project/playwright/1.65.3/ identifies the pinned test release. Reuse existing Playwright smoke tests rather than introducing a second framework. Test runtime and Actions minutes are not free in every account.

## Integration review results — 2026-12-11

Executed on `integration/v0.2-review` (macOS, Node v22.23.1, Playwright 1.65.3 Chromium via direct `file://`): 28/28 unit tests including self-scan, reproducible build, browser smoke PASS, no HTTP requests, no horizontal overflow at 320–1280 px. Details, probes, screenshots and what was not tested: [docs/reviews/2026-12-11-integration-review.md](reviews/2026-12-11-integration-review.md).

## B.2 production UI results — 2026-12-11

Executed on `integration/v0.2-review` (macOS on Apple M1 Pro, Node v22.23.1, Playwright 1.65.3 with Chromium 159, direct `file://`): 59/59 unit and golden tests, reproducible build, browser smoke test PASS, and the new production browser test PASS on three runs at 11, 100 and 500 files. At 500 files the median analysis took 3.7–4.0 ms, a full render 6.2–7.6 ms and a probe move 3.7–4.05 ms on that machine. No horizontal overflow from 320 to 1440 px. Details, contrast figures, screenshots and what was not tested: [docs/reviews/2026-12-11-b2-production.md](reviews/2026-12-11-b2-production.md).

## T9 verification (2026-12-12 review)

Verified hosted CI at code commit [`ea9706b`](https://github.com/Rojinrn/contextcanvas/commit/ea9706b59afbbd43fd92d071ccd783b4ed978fb0): [PR workflow](https://github.com/Rojinrn/contextcanvas/actions/runs/48872184700) and [push workflow](https://github.com/Rojinrn/contextcanvas/actions/runs/48872180054) both succeeded. Actual PR job logs report 67 tests, 67 passes, zero failures, reproducible HTML, passing browser smoke and production suites, and self-scan 13 recognized artifacts / 1 reference / 0 findings. Production browser checks include folder versus CLI byte consistency, untrusted snapshot sizes, zero-limit cases, and audit privacy. The previous performance numbers above belong to the B.2 implementation before T9 and are not a benchmark of the current commit. No independent Rust executable test, real agent session, non-Chromium browser test or user study was performed in this review.

## Next: issue #1 — real-session validation

Use a trusted, isolated synthetic Git repository first, with harmless, unique instruction markers, or a separately approved real project. Keep snapshots and private file contents local. Record exact agent versions, working directory, trust and relevant configuration (including assumed byte limit and Claude mode). Export a static audit before each fresh session. Compare predictions with supported, version-appropriate runtime evidence: Codex's actual document-budget warnings and available loading diagnostics; Claude Code's `/memory` or reviewed local instruction-loading events. An agent's verbal answer or compliance with a marker is supplemental evidence, not proof a file was loaded. Record direct evidence, inference and unknown separately. Never require secrets or upload session transcripts. Test empty overrides, BOM-only guidance, budget truncation, scoped rules and inline imports; turn reproducible mismatches into synthetic fixtures. Keep issue #1 open until the evidence is reviewed. Public release also requires owner approval and issue #5 release checks.
