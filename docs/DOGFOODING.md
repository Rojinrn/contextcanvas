# Use ContextCanvas on ContextCanvas

This repository is also a small, deliberately readable multi-agent project.

## Try it locally

1. From the ContextCanvas checkout, use Node 22+ and run `npm ci --ignore-scripts` followed by `npm run build`.
2. Run the CLI from the repository root:

   ```sh
   node cli.mjs
   ```

   The report opens directly in Overview. No JSON import is needed.
3. Switch between Codex, Claude Code and Cursor. Compare the predicted states in File Explorer.
4. Inspect AGENTS.md, CLAUDE.md, the review skill, this document and PRODUCT.md. Ask why their predicted states differ.
5. Compare the root scope with src. Inspect the CLAUDE.md import.
6. Repeat on a trusted personal project: use the [local installation](../README.md#run-it-locally) and run `contextcanvas` from that project's directory. Rerun after changing files.

Generated HTML reports and optional JSON snapshots include document contents. Keep it private; do not attach it to issues or commit it. An audit removes document bodies but paths can still disclose information.

## Feedback template

- Agent / version / relevant settings:
- Question I was trying to answer:
- What ContextCanvas displayed:
- What I expected, and why:
- Evidence or observation (redacted):
- Small synthetic reproduction:
- Severity / suggested improvement:

A real session observation must be distinguished from an inference based on documentation. Missing evidence is not evidence that a file was never read.

## Learning exercise

Before changing a rule, predict its result for a synthetic fixture. Read src/core.mjs, write one failing test in test/core.test.mjs, implement the smallest correction, run npm test and npm run build, then explain the trade-off in a PR. This is the first owner-led contribution exercise.
