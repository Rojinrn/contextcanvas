# Product direction

ContextCanvas is a local-first workspace for developers who use multiple coding agents and struggle to understand their project's instructions, skills, rules and documentation.

## The job to be done

When switching agents or onboarding into a repository, I want to see what context is available, how it is expected to be discovered, and where the gaps are, without learning every vendor's configuration conventions first.

## First user

A solo product engineer maintaining a real project with several coding agents. The first validation is Rojin's own workflow, not a fictional enterprise deployment.

## Core experience

1. Open a trusted project.
2. Select an agent and working directory.
3. Understand each artifact's purpose, predicted activation, scope and supporting evidence.
4. Compare agents and review findings.
5. Eventually propose edits with a clear diff and explicit human approval.

## Product principles

- Explain first, automate later.
- Static predictions are not observations of runtime behavior or model obedience.
- Unknown is better than a confident unsupported claim.
- Local project content stays local by default. Never execute scanned files.
- Keep the main use case understandable in 30 seconds; prefer a readable map or matrix to a visually impressive but confusing graph.
- Add dependencies and AI features only when a validated user need warrants them.

## v0.2 success criteria (proposed)

- A first-time user can find which project instructions are expected for two supported agent surfaces and explain why.
- Real dogfooding exposes at least one reproducible limitation that becomes a test fixture.
- Every new modeled rule has a source and regression coverage.
- Public demo contains only synthetic data and distinguishes predictions from observations.

These are proposed validation targets, not measured outcomes. See GitHub Issues for implementation and release gates.

## Non-goals for now

Autonomous orchestration, cloud sync, account management, full runtime tracing, broad compatibility guarantees, automatic modification of files and model-based semantic analysis. Keep the current deterministic core and dependency-free baseline until evidence supports a change.
