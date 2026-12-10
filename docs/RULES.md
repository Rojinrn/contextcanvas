# Rule provenance and scope

Reviewed 2026-12-10. This is a conservative subset of documentation, not a full implementation of any agent.

| Surface | Modeled behavior | Source |
| --- | --- | --- |
| Codex | Project root to selected working directory ancestry; nonempty override file wins within a directory; skill availability | https://developers.openai.com/codex/guides/agents-md and https://developers.openai.com/codex/skills |
| Claude Code | Project instructions and configurable AGENTS.md fallback; standalone relative @imports up to four edges; project skills/rules | https://code.claude.com/docs/en/memory and https://code.claude.com/docs/en/skills |
| Cursor-style editor rules | Root AGENTS.md and .cursor/rules/*.mdc with simple scalar alwaysApply/globs/description; conditional skills | https://cursor.com/docs/context/rules and https://cursor.com/docs/context/skills |

The Cursor links redirected to Grok Build documentation at review time; the rules lens is deliberately named Cursor rules rather than asserting compatibility with every Cursor/Grok product. Claude's AGENTS.md mode assumes the newer built-in plugin is available and the chosen mode applies. Actual agent settings, versions, user-level files, managed policy, trust dialogs, byte budgets and runtime reads can change results.

The parser only recognizes simple standalone @path lines (outside basic fenced blocks), not full Markdown semantics or escaped spaces. It does not inspect arbitrary imported code or external files. Missing/out-of-scope targets are review findings, not proof of broken configuration. Skill metadata uses a limited scalar parser, not full YAML. The project root and working directory are supplied by the user; no git-root detection. File limits: 500 recognized files, 256 KiB each. This is not a security or compliance scanner.
