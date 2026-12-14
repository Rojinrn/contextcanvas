# ContextCanvas

**See how your AI coding agents are expected to discover project context.**

A local-first, read-only inspector for project instructions, agent skills, rules and documentation. Stop guessing which guidance is expected to load when switching between coding agents.

## Quick start

**Planned public npm release (not available yet):**

```sh
npx contextcanvas
```

Run it from your project directory. No configuration, account or running server is required by ContextCanvas itself. Node.js 22+ is required; npm may need network access to obtain the package. Scanning and the interactive report stay local.

Until the package name and first public release are confirmed, do **not** run the registry command above: use the [local installation](#run-it-locally) instead. The checkout can already install a `contextcanvas` command that works from any project directory.

![ContextCanvas Overview for the synthetic Signal Yard project](docs/assets/cli/overview.png)

The CLI opens the scanned project in Overview. See the [File Explorer](docs/assets/cli/file-explorer.png) and [Markdown Reader](docs/assets/cli/markdown-reader.png) from the same synthetic project.

## Context contracts: test your agent setup

Define the discovery behavior your project depends on, then verify it locally or in CI. Unlike a runtime context usage breakdown, a contract tests an explicit expectation against the project's static model before a session starts.

In File explorer, select a file, choose the expectation, and click **Add to tests**. Open **Context tests** to review the static results, import an existing contract, or download a new one. Save the downloaded file in your project. You can also write it by hand:

```json
{
  "schema": 1,
  "checks": [
    {"agent": "codex", "cwd": ".", "path": "AGENTS.md", "expect": "Fits"},
    {"agent": "codex", "cwd": ".", "path": ".agents/skills/review/SKILL.md", "expect": "On demand"},
    {"agent": "claude", "cwd": ".", "path": "CLAUDE.md", "expect": "Expected"}
  ]
}
```

```sh
contextcanvas --check contextcanvas.contracts.json
```

Use your actual paths. The command prints PASS/FAIL, the modeled result and the reason, without opening a browser, writing a report or printing file contents. Exit codes: `0` all assertions pass, `2` unmet assertions, `1` invalid input, scan failure or incomplete coverage. It can run as a CI step; the repository uses its own [contract](contextcanvas.contracts.json) in CI. See [contract format and limits](docs/CONTRACTS.md).

## Why this exists

Switching between coding agents turns a simple project into a collection of Markdown files, nested instructions, skills and tool-specific rules. A normal file tree shows where files live, but not how each agent is expected to discover them.

ContextCanvas makes that relationship inspectable, with evidence and explicit uncertainty. Created by [Rojin Nokar](https://github.com/Rojinrn), it is an independent portfolio prototype developed with AI assistance and is not affiliated with any agent vendor.

## Run it locally

ContextCanvas requires Node.js 22 or later. To install it from this checkout, build the local npm package and install the tarball. Replace the example paths with your own.

```sh
cd "/path/to/contextcanvas"
npm ci --ignore-scripts
npm pack --pack-destination /tmp
npm install --global /tmp/contextcanvas-0.1.0.tgz

cd "/path/to/your/project"
contextcanvas
```

On Windows, replace `/tmp` with an existing temporary directory such as PowerShell's `$env:TEMP`. A global install uses npm's configured global prefix. To try the checkout without a global install, run `npm run build` in the checkout, then run `node "/path/to/contextcanvas/cli.mjs"` from your project directory. The package is private while npm publication is pending. See the [release checklist](docs/RELEASING.md) for the remaining publication gates. Rebuild and reinstall the tarball after checkout updates.

| Command | Behavior |
| --- | --- |
| `contextcanvas` | Scan the current directory and open the report with the OS web or HTML-file handler. |
| `contextcanvas /path/to/project` | Scan a different directory. Quote paths that contain spaces. |
| `contextcanvas --agent claude` | Open with Claude Code selected. Available values are `codex` (default), `claude`, and `cursor`. |
| `contextcanvas --check contextcanvas.contracts.json` | Verify explicit static context assertions; no report or browser. |
| `contextcanvas --no-open` | Generate the report and print its path without launching a browser. |
| `contextcanvas --output report.html` | Save to a new `.html` or `.htm` file. Relative output paths start from your current directory. |
| `contextcanvas --help` or `contextcanvas --version` | Print usage or version. |

The report opens on **Overview** with the files your scan discovered and the selected agent's predicted behavior. **File Explorer** provides search, filters and the Markdown Reader. **Context tests** lets you define and export assertions. Optional diagnostics (under Context tests, or via Review findings on Overview) retains the cross-agent comparison, instruction chain, byte budget and findings. Open **Analysis settings** to change the working directory or Claude mode. Rerun ContextCanvas after editing files to generate an updated report.

### Privacy and retention

Scanning and report generation happen on your machine. The CLI reads supported text files and never executes them. Each generated report is a standalone HTML file with bundled scripts and styles. It runs offline over `file://`, makes no automatic network requests, and needs no running server. External Markdown and rule source links open only when clicked. Scanned HTML and image descriptions render as text.

Reports contain the scanned file contents. By default ContextCanvas writes to a new private `contextcanvas-*` directory in the OS temporary location, with directory and file permissions of `0700` and `0600` on POSIX. On Windows, access follows the temporary location's ACL. Reports remain on disk when the command exits so the browser can open them. Remove the printed report's temporary directory when you are finished, or let your OS clean it up. Custom output files remain until you remove them. Existing files are never overwritten. Keep reports out of version control and review them before sharing. **Export audit** creates a metadata-only file whose paths may still be sensitive. See the [audit format](docs/AUDIT.md).

### Scan coverage

The scanner recognizes `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `CLAUDE.local.md`, supported project skills and Claude/Cursor rules, `docs/**/*.md`, and recognized root documentation such as `README.md`. It includes hidden context directories and skips observed symbolic links and excluded names such as `.git`, `node_modules`, `dist`, `build`, `.venv`, and `vendor`. Ordinary source files are outside the inventory. Each scan is limited to 500 recognized files, 256 KiB per file, and 50,000 directory entries. **Scan details** reports entries skipped due to limits, permissions, and other read failures. An entry-limit warning means some directories were left unvisited.

The report captures one pass over the project. Use a stable directory tree and avoid concurrent edits during scanning. It does not inspect global agent settings, observe agent sessions, or guarantee that the scanned inventory represents everything an agent may read. Automatic opening depends on a desktop handler. Linux typically needs `xdg-open`. If opening fails, use the printed report path.

### Browser demo and JSON snapshots

Open the checkout's `index.html` to try the synthetic demo or to use **Open folder** or **Import snapshot**. To create a compatible local JSON snapshot, run `node scan.mjs /path/to/project /path/to/new-snapshot.json`. The snapshot includes file contents. Browser folder discovery depends on the browser and platform.

## What it can tell you

- **Expected:** a documented static rule suggests inclusion for the selected scenario.
- **Conditional:** inclusion depends on a working directory, file pattern, agent settings or other circumstances.
- **On demand:** a skill the selected agent supports; it can be activated when relevant. Discovery and activation are not observed.
- **Not auto-loaded:** no automatic loading relationship is modeled for this agent. The agent can still read the file when asked or when a tool opens it.
- **Skipped:** an empty or shadowed Codex instruction is not selected by the modeled rule.
- **Unknown:** not enough supported metadata to classify the activation.

These are *predictions*, not runtime telemetry, permission guarantees or evidence that a model obeyed an instruction. In particular, Claude's newer AGENTS.md fallback is configurable and version-dependent. Cursor-style rules are modeled for the editor rules surface, not every current product or CLI that can read them.

### Follow file relationships

The readout shows incoming and outgoing supported standalone `@path` references with source line numbers. Select a found target to navigate between files. For Claude Code, the instruction chain nests each import under the file that imports it and shows missing targets beside it. Load order is only claimed for Codex, where the pinned source joins files from the project root to the working directory. “Found” means a target exists in the scanned inventory, not that any agent loaded it. Missing or outside-scope references remain explicitly uncertain. No references or raw target text are added to audit exports.

### Context Health: identical instruction copies

Review findings group nonempty instruction files with the same complete text (ignoring a leading BOM and CRLF line endings). Each group links to its files. Identical copies can be intentional: this is a maintenance review, not a conflict detector or a claim that the agent loads both copies. No token estimate, automatic rewrite, or sync engine is provided. See [research issue #8](https://github.com/Rojinrn/contextcanvas/issues/8).

### Context Doctor: minimal setup guidance

A local advisory panel explains whether the selected static agent model has recognized root guidance, needs review, or could benefit from an optional starter. It explains the purpose of instructions, docs and skills without treating any as a mandatory checklist. When no relevant root or scoped instruction is recognized, preview and download a placeholder draft with a distinct `contextcanvas-*.starter.md` filename. Verify actual commands and check existing files before renaming. No project files are written; absence from the inventory does not prove absence from disk. See [research issue #10](https://github.com/Rojinrn/contextcanvas/issues/10).

### Context Budget Explorer: inspect size before a session

Review recognized file sizes by predicted activation status and the largest files. Folder imports measure raw file bytes; current CLI snapshots carry their recorded raw sizes in an optional `bytes` field. Older schema 1 snapshots and the demo use re-encoded UTF-8 text sizes instead. Imported size metadata is checked for plausibility, not authenticated against disk. For Codex, simulate a configurable project-doc byte limit (default 32 KiB) against expected root-to-selected-directory instruction files. A linear ruler shows the chain against the assumed limit; when the chain is under a quarter of the limit, a second, separately labelled bar magnifies the chain alone. Chain chips show bytes that fit, are partly read or fall beyond the limit; search filters do not change totals. For Claude Code and Cursor rules, only size breakdown is shown. No claim of actual loading, token counts, prompt size, billing or savings. Both import paths keep a leading BOM and replace invalid UTF-8 with U+FFFD. The readout distinguishes recorded raw size from decoded-text size. Partial fits can flag a split UTF-8 character when the original byte layout can be inferred. A zero-byte limit permits no project-instruction bytes. The simulation does not model all post-truncation whitespace handling or multi-environment budgets. Global settings, trust, discovery and incomplete inventories are not modeled. See [research issue #12](https://github.com/Rojinrn/contextcanvas/issues/12).

## Architecture

```mermaid
flowchart LR
  A[CLI] --> B[Node filesystem scanner]
  B --> C[Standalone HTML with project data]
  C --> D[Pure static resolver]
  D --> E[Interactive Overview, Explorer and analysis]
  D --> F[Metadata audit]
  B --> G[Optional JSON snapshot]
```

The CLI and legacy snapshot command share one Node scanner. The scanner, browser import and resolver share the artifact classifier. The resolver is pure JavaScript. The browser builds the Overview, Explorer and advanced analysis from its output using the display functions in `src/view.mjs`.

The File Explorer shows each file’s expected use and the reason for the selected agent. Use search and filters to narrow the list, or use the arrow keys to move through it and Enter to open a file. On smaller screens, the **Files** button returns from the document to the list.

The reader opens Markdown in Preview and offers a Raw tab for the original source. Preview includes tables, read-only task lists and highlighting for common fenced-code languages. Raw HTML and image alt text display as text. Project links open recognized files in the explorer and explicit HTTP(S) links open in a separate tab. The generated `index.html` includes the parser, highlighter, styles and license notices and runs offline.

```sh
npm ci --ignore-scripts
npm test       # Node's built-in test runner
npm run build  # regenerate index.html
```

See [architecture and decisions](docs/ARCHITECTURE.md), [rule sources and limits](docs/RULES.md), [verification](docs/VALIDATION.md) and [learning guide](docs/LEARNING.md).

For the product direction and first-user validation, see [product goals](docs/PRODUCT.md) and [dogfooding guide](docs/DOGFOODING.md).

## Scope and next steps

ContextCanvas models documented agent rules for a selected project and working directory. Agent versions, global settings, trust decisions, plugins and runtime behavior can affect what reaches a session. The current model handles a bounded set of Markdown imports and simple front matter. It does not evaluate arbitrary YAML, semantic conflicts or effective permissions in an agent session.

## License

ContextCanvas is licensed under the [MIT License](LICENSE). Bundled third-party components retain their own license notices.

## Inspiration and dependencies

[Archify](https://github.com/tt-a1i/archify) inspired the emphasis on source-backed visualization. No Archify code, assets or runtime are included. Project name is provisional; trademark and package-name availability have not been checked.

The build bundles [markdown-it](https://github.com/markdown-it/markdown-it) and [Highlight.js](https://highlightjs.org/) with [esbuild](https://esbuild.github.io/). See [third-party license notices](THIRD_PARTY_NOTICES.txt).

## Browser validation

Browser tests are development-only. With Python 3.12 and Node 22:

```sh
python -m pip install -r test/requirements.txt
python -m playwright install chromium
npm ci --ignore-scripts
npm run build
python test/browser-smoke.py
python test/browser-production.py
python test/browser-cli.py
```

The smoke test walks through the demo and small fixtures. The CLI browser suite generates reports from synthetic projects, verifies them offline over `file://`, and checks Markdown safety and zero automatic network requests. Set `CONTEXTCANVAS_CLI_SCREENSHOTS` to a directory to capture the Overview, File Explorer and Markdown Reader. The production test imports synthetic 100- and 500-file monorepos (`test/synthetic_inventory.py`) by snapshot and by folder, and checks readability, phones, empty states, downloads, hostile names, fallback fonts, dark mode, reduced motion and contrast. It prints analysis, render and probe timings; set `CONTEXTCANVAS_PERF_OUT=file.json` to keep them.

On Linux CI install system dependencies with `python -m playwright install --with-deps chromium`. If a controlled browser environment blocks `file://`, set `CONTEXTCANVAS_TEST_SET_CONTENT=1` to exercise the generated HTML via Playwright instead; that fallback does not verify local navigation. Optional `CHROMIUM_PATH` overrides the executable. The app itself does not require Python or Playwright.
