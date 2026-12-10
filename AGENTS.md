# Contributor instructions

- Keep static predictions separate from runtime observations.
- Keep the core deterministic and free of filesystem, browser and network APIs.
- Cite the official source for changes to agent activation rules. Add a fixture and test for each new rule.
- Never execute scanned files. Render file content as text and do not send it to external services.
- Run `npm test` and `npm run build` before submitting changes. Do not commit project snapshots or private data.

## Research before implementation

For each substantive feature or architecture change, investigate existing work before writing code. Time-box research in proportion to the change; routine fixes do not need a research report.

- Start with the actual user problem and acceptance criteria. Search official documentation, maintained open-source repositories, GitHub issues/discussions, developer case studies and relevant postmortems or community experiences.
- Check publication dates, supported versions, maintenance activity, known failure modes and licensing. Treat popularity and anecdotes as signals, not proof; verify claims against primary sources and reproduce important behavior when practical.
- Compare reuse, adaptation, inspiration, building from scratch and doing nothing. Prefer the smallest reliable option that saves engineering time, operational cost and learning effort. Do not introduce a dependency merely because it is trending.
- Record a short research note in the relevant issue or PR before implementation: dated source links, lessons learned, alternatives, decision, trade-offs and what remains unverified. For significant architecture decisions, preserve the rationale in an ADR.
- Respect licenses and attribution; do not copy private code, upload sensitive project context to external services or run unreviewed third-party code. Keep the implementation understandable enough for the project owner to explain and modify independently.
