# Use ContextCanvas on ContextCanvas

This repository is also a small, deliberately readable multi-agent project.

## Try it locally

1. Open the built index.html in Chromium or run the CLI with Node 22+.
2. Use the repository root as the project folder. For reliable dot-directory discovery use the CLI:

   ```sh
   node scan.mjs . /tmp/contextcanvas-self-snapshot.json
   ```

   Choose a new output filename if it already exists.
3. Import the snapshot and compare Codex, Claude Code and Cursor rules.
4. Inspect AGENTS.md, CLAUDE.md, the review skill, this document and PRODUCT.md. Ask why their predicted states differ.
5. Compare the root scope with src. Inspect the CLAUDE.md import.
6. Repeat on a trusted personal project if useful.

A snapshot includes document contents. Keep it private; do not attach it to issues or commit it. An audit removes document bodies but paths can still disclose information.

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
