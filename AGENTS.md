# Contributor instructions

- Keep static predictions separate from runtime observations.
- Keep the core deterministic and free of filesystem, browser and network APIs.
- Cite the official source for changes to agent activation rules. Add a fixture and test for each new rule.
- Never execute scanned files. Render file content as text and do not send it to external services.
- Run `npm test` and `npm run build` before submitting changes. Do not commit project snapshots or private data.
