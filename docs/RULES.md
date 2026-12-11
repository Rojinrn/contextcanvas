# Rule provenance and scope

Reviewed 2026-12-10. This is a conservative subset of documentation, not a full implementation of any agent.

| Surface | Modeled behavior | Source |
| --- | --- | --- |
| Codex | Project root to selected working directory ancestry; one file per directory chosen by existence (`AGENTS.override.md` before `AGENTS.md`), so an empty override still shadows `AGENTS.md` (pinned source, see below); empty files skipped; skill availability | https://developers.openai.com/codex/guides/agents-md and https://developers.openai.com/codex/skills |
| Claude Code | Project instructions and configurable AGENTS.md fallback; standalone relative @imports up to four edges; project skills; root `.claude/rules/*.md` without `paths` front matter expected at launch, a plain top-level `paths:` key conditional, front matter the limited parser cannot read reliably unknown, nested rules conditional | https://code.claude.com/docs/en/memory and https://code.claude.com/docs/en/skills |
| Cursor-style editor rules | Root AGENTS.md and .cursor/rules/*.mdc with simple scalar alwaysApply/globs/description; conditional skills | https://cursor.com/docs/context/rules and https://cursor.com/docs/context/skills |

The Cursor links redirected to Grok Build documentation at review time; the rules lens is deliberately named Cursor rules rather than asserting compatibility with every Cursor/Grok product. Claude's AGENTS.md mode assumes the newer built-in plugin is available and the chosen mode applies. Actual agent settings, versions, user-level files, managed policy, trust dialogs, byte budgets and runtime reads can change results.

The parser only recognizes simple standalone @path lines (outside basic fenced blocks), not full Markdown semantics or escaped spaces. It does not inspect arbitrary imported code or external files. Missing/out-of-scope targets are review findings, not proof of broken configuration. Skill metadata uses a limited scalar parser, not full YAML. The project root and working directory are supplied by the user; no git-root detection. File limits: 500 recognized files, 256 KiB each. This is not a security or compliance scanner.

## Budget scenario (reviewed 2026-12-10)

The Codex budget visualization uses the documented default 32 KiB as a user-adjustable assumption, not detected configuration. See https://learn.chatgpt.com/docs/agent-configuration/agents-md and https://github.com/openai/codex/blob/main/codex-rs/core/src/agents_md.rs. It allocates re-encoded UTF-8 bytes in the existing static Expected instruction chain, root to selected directory. This is intentionally not an exact replica of runtime discovery, truncation, decoding or trust decisions. No vendor limit for other agents and no token or cost estimates. See #12 for user reports and alternatives.

## Review 2026-12-11 (integration branch)

Re-read https://code.claude.com/docs/en/memory and https://developers.openai.com/codex/guides/agents-md (308 redirect to https://learn.chatgpt.com/docs/agent-configuration/agents-md).

- Claude Code: four-hop import limit confirmed. Rules without `paths` load at launch, so root project rules without that key are now Expected; a `paths` key keeps a rule Conditional because globs are not evaluated. Since task T5 the rule is Expected only when there is no front matter or the front matter is well delimited and has no possible `paths` key. Quoted, escaped, explicit (`? paths`), indented or flow-style `paths` keys, YAML merge keys (`<<:`), non-mapping front matter, any unindented line that is not a plain `key:` entry, and missing or malformed `---` delimiters are Unknown, because the scalar parser cannot tell whether the rule is scoped. Claude documents that a YAML parse error loads the rule as if it had no `paths`; we still prefer Unknown to a confident prediction we cannot verify. Claude recognizes `@path` anywhere in text (not only standalone lines) and skips code spans; our parser still only sees standalone lines, so inline imports are false negatives. The documented setting names are `claude-md-or-agents-md` (our "fallback"), `claude-md-and-agents-md` ("both"), `claude-md` ("CLAUDE only") and `managed-only` (not modeled).
- Codex documentation: root-to-cwd, one file per directory, empty files skipped and 32 KiB default `project_doc_max_bytes` confirmed. The documentation says Codex "stops adding files" at the limit and does not say whether a file that straddles the limit is cut.

### Codex source evidence (pinned)

Source: `codex-rs/core/src/agents_md.rs` at openai/codex commit `ec29bc224d01685e84c0886f2aa2b204bfa5db63` (committed 2026-12-09), read 2026-12-11. This is evidence about that source revision, not about the Codex version a user has installed or an actual session.

- **Truncation** ([L183–L200](https://github.com/openai/codex/blob/ec29bc224d01685e84c0886f2aa2b204bfa5db63/codex-rs/core/src/agents_md.rs#L183-L200)): when a file is larger than the remaining budget, Codex calls `data.truncate(remaining)` and warns "Loaded only N of M bytes". The Budget Explorer's "Partially fits" row matches this behavior; it remains a static simulation.
- **Raw bytes**: the budget is consumed by raw file bytes (`data.len()`) before UTF-8 decoding with `from_utf8_lossy`, so a cut can split a multi-byte character. ContextCanvas currently measures decoded text re-encoded as UTF-8; a BOM or invalid UTF-8 makes the two differ (planned T9).
- **Whitespace-only files** are read but not added and do not consume budget.
- **Selection by existence** ([L379–L394](https://github.com/openai/codex/blob/ec29bc224d01685e84c0886f2aa2b204bfa5db63/codex-rs/core/src/agents_md.rs#L379-L394)): in each directory Codex picks the first name that exists as a file, in the order `AGENTS.override.md`, `AGENTS.md`, configured fallback names. Content is read afterwards. An existing empty or whitespace-only override therefore shadows `AGENTS.md` in that directory. Modeled since task T4: `AGENTS.md` is Skipped whenever an override exists in the same directory, and the empty override is Skipped with that explanation. Edge case not modeled: Rust `trim()` does not treat U+FEFF as whitespace while JavaScript `trim()` does, so a file containing only a BOM is non-empty to Codex but Skipped here.
- **Not counted in the project budget**: global `~/.codex` guidance is loaded separately from this project budget. Untrusted projects, or `project_doc_max_bytes = 0`, load no project instructions. Multiple environments share one budget. Separators between files are not counted against the budget.
- **Symlinks** are followed by Codex discovery. The ContextCanvas CLI skips symlinks, so a symlinked instruction file is absent from a snapshot (deferred task T11).
- **Project root** is found with configurable root markers; without a marker only the working directory is checked. ContextCanvas assumes the selected folder is the project root.
