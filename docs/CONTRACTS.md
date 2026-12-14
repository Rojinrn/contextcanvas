# Context contracts (experimental)

A contract is a version-controlled assertion about a project's **modeled** context discovery. It does not test model compliance, actual session contents, global settings, plugins, or tokens. It is not a general configuration linter or a security boundary.

## Workflow

1. Inspect the project with ContextCanvas and identify guidance or skills that should be discoverable.
2. In File explorer, choose an expectation and Add to tests. Open Context tests to preview, remove, import or download assertions. Alternatively write the intended relationships in JSON (see the repository's [example](../contextcanvas.contracts.json)). Review assertions as code, especially changes in the same PR as context changes.
3. Run `contextcanvas --check contextcanvas.contracts.json` before merging. For a checkout of ContextCanvas, `node cli.mjs --check contextcanvas.contracts.json` works without a browser or build. For another project, pass its directory as the optional positional argument; the contract path is relative to the invocation directory, not the scanned project.
4. Review failed assertions and restore the intended behavior or intentionally update the contract.

## Schema 1

Root fields: `schema: 1` and `checks` (1–100 objects). Each check requires:

- `agent`: `codex`, `claude`, or `cursor` (the modeled Cursor rules surface).
- `cwd`: `.` for project root, otherwise a slash-separated project-relative directory. This is a hypothetical analysis scenario, not a check that the directory exists.
- `path`: exact recognized project-relative context file, not a glob.
- `expect`: `Expected` (predicted automatic discovery, before budget), `On demand` (modeled skill availability, not invocation), or `Fits` (Codex AGENTS instruction file expected and fully within the modeled byte limit).
- Optional `claudeMode`: only for Claude, one of `fallback` (default), `both`, `claude`. See [rules](RULES.md).
- Optional `budgetBytes`: only for Fits, integer 0–1048576, default 32768. This is an assumed project-instruction byte budget, not the LLM context window.

Unknown fields are rejected. The manifest is limited to 64 KiB and 20 distinct cwd/mode scenarios. Paths are case-sensitive within the model. The same static resolver and scanner as the visual report are used. No new activation rules are introduced.

## Exit codes and coverage

- 0: all assertions pass in the supported model.
- 2: one or more assertions are unmet (including missing recognized paths).
- 1: invalid arguments/manifest, scan failure, or inconclusive coverage. Any scanner skip (including symlinks) or entry limit stops the check instead of giving false assurance. Excluded directories and unsupported file types remain outside the modeled inventory by design. A stable directory tree is required; scans are not atomic.

The command reads local files and prints paths, statuses and modeled reasons; paths may be sensitive. No report, network call, or project write. No automatic fixes. The browser draft is in memory only, resets on project import, and is not saved until explicitly downloaded. Import replaces the draft. Browser folder and snapshot previews do not establish scan completeness. The contract is explicitly selected, not auto-executed from the project. It is not bundled into the published package. For CI, pin a reviewed tool version and keep the contract under normal code review. No claim of actual runtime loading or obedience.
