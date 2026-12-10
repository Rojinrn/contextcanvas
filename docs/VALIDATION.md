# Verification — 2026-12-10

- 13/13 Node unit tests passed (Node v22.16.0).
- CLI fixture: four recognized artifacts including a dot-directory skill; one symbolic link skipped.
- Chromium smoke check executed with generated HTML injected via Playwright `set_content` because direct `file://` navigation was blocked by the test environment. Checked synthetic data, agent switching, evidence inspection, matrix, search, nested scope, snapshot import, hostile HTML as text, audit download without document contents, folder picker, sample reset, absence of HTTP requests during tested interactions and mobile viewport width. All passed.
- `docs/assets/preview.png` is a screenshot of the running prototype with synthetic data, not a mockup.
- Not tested: actual agent sessions; full browser/platform compatibility; local file navigation in this environment; hosted CI; user's private repositories; hostile filesystem races; all YAML and import cases. The folder picker can vary by platform. Use a stable trusted directory and the CLI if hidden files or symlinks matter.
