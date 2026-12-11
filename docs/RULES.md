# Rule provenance and scope

Reviewed 2026-12-10. This is a conservative subset of documentation, not a full implementation of any agent.

| Surface | Modeled behavior | Source |
| --- | --- | --- |
| Codex | Project root to selected working directory ancestry; nonempty override file wins within a directory; skill availability | https://developers.openai.com/codex/guides/agents-md and https://developers.openai.com/codex/skills |
| Claude Code | Project instructions and configurable AGENTS.md fallback; standalone relative @imports up to four edges; project skills; root `.claude/rules/*.md` without `paths` frontmatter expected at launch, path-scoped or nested rules conditional | https://code.claude.com/docs/en/memory and https://code.claude.com/docs/en/skills |
| Cursor-style editor rules | Root AGENTS.md and .cursor/rules/*.mdc with simple scalar alwaysApply/globs/description; conditional skills | https://cursor.com/docs/context/rules and https://cursor.com/docs/context/skills |

The Cursor links redirected to Grok Build documentation at review time; the rules lens is deliberately named Cursor rules rather than asserting compatibility with every Cursor/Grok product. Claude's AGENTS.md mode assumes the newer built-in plugin is available and the chosen mode applies. Actual agent settings, versions, user-level files, managed policy, trust dialogs, byte budgets and runtime reads can change results.

The parser only recognizes simple standalone @path lines (outside basic fenced blocks), not full Markdown semantics or escaped spaces. It does not inspect arbitrary imported code or external files. Missing/out-of-scope targets are review findings, not proof of broken configuration. Skill metadata uses a limited scalar parser, not full YAML. The project root and working directory are supplied by the user; no git-root detection. File limits: 500 recognized files, 256 KiB each. This is not a security or compliance scanner.

## Budget scenario (reviewed 2026-12-10)

The Codex budget visualization uses the documented default 32 KiB as a user-adjustable assumption, not detected configuration. See https://learn.chatgpt.com/docs/agent-configuration/agents-md and https://github.com/openai/codex/blob/main/codex-rs/core/src/agents_md.rs. It allocates re-encoded UTF-8 bytes in the existing static Expected instruction chain, root to selected directory. This is intentionally not an exact replica of runtime discovery, truncation, decoding or trust decisions. No vendor limit for other agents and no token or cost estimates. See #12 for user reports and alternatives.

## Review 2026-12-11 (integration branch)

Re-read https://code.claude.com/docs/en/memory and https://developers.openai.com/codex/guides/agents-md (308 redirect to https://learn.chatgpt.com/docs/agent-configuration/agents-md).

- Claude Code: four-hop import limit confirmed. Rules without `paths` load at launch, so root project rules without that key are now Expected; a `paths` key keeps a rule Conditional because globs are not evaluated. Claude recognizes `@path` anywhere in text (not only standalone lines) and skips code spans; our parser still only sees standalone lines, so inline imports are false negatives. The documented setting names are `claude-md-or-agents-md` (our "fallback"), `claude-md-and-agents-md` ("both"), `claude-md` ("CLAUDE only") and `managed-only` (not modeled).
- Codex: root-to-cwd, one file per directory, empty files skipped and 32 KiB default `project_doc_max_bytes` confirmed. The documentation says Codex "stops adding files" at the limit; it does not say whether a straddling file is cut. The budget explorer's partial-fit row is therefore a hypothesis based on the earlier source reading in #12. Global `~/.codex` guidance, fallback filenames and blank-line separators are not modeled.
