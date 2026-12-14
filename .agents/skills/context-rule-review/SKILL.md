---
name: context-rule-review
description: Review and update ContextCanvas static agent activation rules using official sources and regression fixtures.
---

# Review a context rule

Use this skill when changing artifact discovery, activation predictions, scope or import resolution.

1. Read AGENTS.md and docs/RULES.md.
2. Identify the agent surface, applicable version and configuration. Verify the rule against official documentation.
3. Write a synthetic fixture for the supported case and at least one boundary or ambiguous case.
4. Keep unsupported cases explicitly conditional or unknown. Never turn static predictions into claims of runtime observation.
5. Make the smallest deterministic change to src/core.mjs; update rule provenance in docs/RULES.md.
6. Run npm test and npm run build. Review the generated index.html diff.
7. In the PR explain the source, assumption, regression coverage and remaining limits.

Never publish real project snapshots, secrets, or proprietary context. Do not execute scanned documents.
