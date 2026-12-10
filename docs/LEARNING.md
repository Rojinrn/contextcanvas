# Mentoring guide

Do not memorize the README. Use the tool on a trusted real project and explain the mismatches you find.

## 1. Understand the problem

Pick two agents you actually use. Explain why a file existing is different from automatic loading, discovery, explicit reading and actual model obedience. Open the sample and compare AGENTS.md with docs/product.md. Change the Claude instruction mode and working directory. Predict results before clicking.

## 2. Read and modify the core

Trace `kind → analyze → native → links → audit`. Add a new synthetic test for an empty nested override. Explain why pure functions are easy to test. Change a rule only after reading official documentation. Run `npm test` and rebuild.

## 3. Understand trust boundaries

Create a disposable fixture with a Markdown file containing `<script>alert(1)</script>`. Verify it displays as text. Explain why an audit omits document bodies, why path names may still be sensitive, and why static predictions cannot prove runtime access. Do not use proprietary company source for public demos.

## 4. Real contribution before interviews

Use the scanner on Füx or another project you own. Record one real issue (e.g. duplicated instructions or an unresolved reference) without disclosing private content. Fix one limitation in this repository yourself; write a test and an honest ADR. Do not claim production adoption, ownership of AI-generated work without qualification, or live-agent verification that did not happen.

## Interview prompts

- Why no LLM, database, or graph dependency in v0.1?
- What is the data model and what makes it deterministic?
- What does Expected actually mean? How would you gather observed evidence?
- How do you support new agent versions without breaking existing fixtures?
- How would you safely introduce editing and preview a Git diff?
- What does the browser folder picker hide compared to the CLI?

A credible interview answer should connect your personal pain, the trade-off you chose, the code you can explain, and an actual result from your own use.
