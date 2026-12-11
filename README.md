# ContextCanvas

**See how your coding agents get project context.**

A local-first, read-only inspector for project instructions, agent skills, rules and documentation. Stop guessing which guidance is expected to load when switching between coding agents.

![Initial ContextCanvas prototype with the synthetic workspace](docs/assets/preview.png)

*Screenshot from v0.1; the current release candidate adds relationships, health, doctor and budget panels.*

## Why this exists

Switching between coding agents turns a simple project into a collection of Markdown files, nested instructions, skills and tool-specific rules. A normal file tree shows where files live, but not how each agent is expected to discover them.

ContextCanvas makes that relationship inspectable, with evidence and explicit uncertainty. It is an independent portfolio prototype, developed with AI assistance; it is not affiliated with any agent vendor.

## Try it

1. Open `index.html` in a recent Chromium-based browser. The synthetic sample is already loaded. No install or API key needed.
2. Select Codex, Claude Code or the Cursor-style rules lens. Click a file to see its predicted activation and supporting rule reference.
3. Switch to Matrix to compare all three. Enter `src/ui` as the working directory to see Codex's nested override behavior.
4. Open a trusted project folder, or import a CLI snapshot (recommended for dot-directories and symlink exclusion).

For the CLI, Node.js 22+ is required. No package install is needed:

```sh
node scan.mjs /path/to/your/project /tmp/contextcanvas-snapshot.json
```

Import that JSON via **Import snapshot**. The output must be a new file; the scanner refuses to overwrite an existing one. The snapshot contains document text. Keep it private and do not commit it. The **Export audit** button instead produces a smaller metadata-only report (format: [docs/AUDIT.md](docs/AUDIT.md)); review paths before sharing it.

## What it can tell you

- **Expected:** a documented static rule suggests inclusion for the selected scenario.
- **Conditional:** inclusion depends on a working directory, file pattern, agent settings or other circumstances.
- **On demand:** a skill the selected agent supports; it can be activated when relevant. Discovery and activation are not observed.
- **Not auto-loaded:** no automatic loading relationship is modeled for this agent. The agent can still read the file when asked or when a tool opens it.
- **Skipped:** an empty or shadowed Codex instruction is not selected by the modeled rule.
- **Unknown:** not enough supported metadata to classify the activation.

These are *predictions*, not runtime telemetry, permission guarantees or evidence that a model obeyed an instruction. In particular, Claude's newer AGENTS.md fallback is configurable and version-dependent. Cursor-style rules are modeled for the editor rules surface, not every current product or CLI that can read them.

### Follow file relationships

The artifact inspector shows incoming and outgoing supported standalone `@path` references with source line numbers. Select a found target to navigate between files. “Found” means a target exists in the scanned inventory, not that any agent loaded it. Missing or outside-scope references remain explicitly uncertain. No references or raw target text are added to audit exports.

### Context Health: identical instruction copies

Review findings group nonempty instruction files with the same complete text (ignoring a leading BOM and CRLF line endings). Each group links to its files. Identical copies can be intentional: this is a maintenance review, not a conflict detector or a claim that the agent loads both copies. No token estimate, automatic rewrite, or sync engine is provided. See [research issue #8](https://github.com/Rojinrn/contextcanvas/issues/8).

### Context Doctor: minimal setup guidance

A local advisory panel explains whether the selected static agent model has recognized root guidance, needs review, or could benefit from an optional starter. It explains the purpose of instructions, docs and skills without treating any as a mandatory checklist. When no relevant root or scoped instruction is recognized, preview and download a placeholder draft with a distinct `contextcanvas-*.starter.md` filename. Verify actual commands and check existing files before renaming. No project files are written; absence from the inventory does not prove absence from disk. See [research issue #10](https://github.com/Rojinrn/contextcanvas/issues/10).

### Context Budget Explorer: inspect size before a session

Review UTF-8 byte totals of decoded recognized text by predicted activation status and the largest files. For Codex, simulate a configurable project-doc byte limit (default 32 KiB) against expected root-to-selected-directory instruction files. The chain identifies bytes that fit, partially fit or fall beyond the assumed limit; search filters do not change totals. For Claude Code and Cursor rules, only size breakdown is shown. No claim of actual loading, token counts, prompt size, billing or savings. Re-encoding text can differ from raw disk bytes. Global settings, trust, discovery and incomplete inventories are not modeled. See [research issue #12](https://github.com/Rojinrn/contextcanvas/issues/12).

## Architecture

```mermaid
flowchart LR
  A[Folder picker or CLI snapshot] --> B[Recognized artifact inventory]
  B --> C[Pure static resolver]
  C --> D[Unified context model]
  D --> E[Map and matrix]
  D --> F[Evidence inspector]
  D --> G[Metadata audit]
```

A browser UI and a Node CLI share the same artifact classifier. The resolver is a pure JavaScript function; it needs neither file system access nor a model API. The release HTML is generated from readable source files and runs without runtime dependencies. File previews are escaped text, not executable Markdown/HTML.

```sh
npm test       # Node's built-in test runner
npm run build  # regenerate index.html
```

See [architecture and decisions](docs/ARCHITECTURE.md), [rule sources and limits](docs/RULES.md), [verification](docs/VALIDATION.md) and [learning guide](docs/LEARNING.md).

For the product direction and first-user validation, see [product goals](docs/PRODUCT.md) and [dogfooding guide](docs/DOGFOODING.md).

## Scope and next steps

This is a v0.2 release candidate, a useful read-only prototype, not a fully compatible agent runtime. It does not evaluate global settings, project-specific plugin overrides, exact context byte limits, arbitrary YAML, all Markdown imports, permissions, semantic conflicts or actual session reads. Browser folder selection depends on browser/platform behavior, including hidden files and symlinks. Use the CLI for a trusted, stable project tree if that matters. The CLI skips observed symlinks but is not a hardened scanner for concurrently modified hostile trees. No file content is sent to a service; clicking an official source link opens its external website. No persistent storage or automatic edits.

Next: test against real project fixtures, improve structured import parsing, add a reviewed edit diff, then evaluate runtime evidence from agent hooks. Avoid adding graph libraries, models or databases until there is a specific need.

## Inspiration and dependencies

[Archify](https://github.com/tt-a1i/archify) inspired the emphasis on source-backed visualization. No Archify code, assets or runtime are included. No third-party runtime dependencies. Project name is provisional; trademark and package-name availability have not been checked.

## Browser validation

Browser tests are development-only. With Python 3.12 and Node 22:

```sh
python -m pip install -r test/requirements.txt
python -m playwright install chromium
npm run build
python test/browser-smoke.py
```

On Linux CI install system dependencies with `python -m playwright install --with-deps chromium`. If a controlled browser environment blocks `file://`, set `CONTEXTCANVAS_TEST_SET_CONTENT=1` to exercise the generated HTML via Playwright instead; that fallback does not verify local navigation. Optional `CHROMIUM_PATH` overrides the executable. The app itself does not require Python or Playwright.
