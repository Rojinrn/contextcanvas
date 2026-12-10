export const DEMO=[
 {path:'AGENTS.md',text:'# Shared engineering guide\n\n- Run tests before committing.\n- Keep changes small.\n- Read docs/product.md for product decisions.'},
 {path:'CLAUDE.md',text:'# Claude workspace\n@AGENTS.md\n@docs/architecture.md\n@docs/missing.md\n\nUse plan mode for risky changes.'},
 {path:'.cursor/rules/quality.mdc',text:'---\nalwaysApply: true\n---\nRun the test suite before opening a PR.'},
 {path:'.cursor/rules/ui.mdc',text:'---\nalwaysApply: false\nglobs: src/ui/**\n---\nUse accessible labels.'},
 {path:'.agents/skills/release/SKILL.md',text:'---\nname: release\ndescription: Prepare a release checklist.\n---\nReview the diff, run tests, report risks.'},
 {path:'.claude/skills/review/SKILL.md',text:'---\nname: review\ndescription: Review a pull request.\n---\nPrioritize correctness and security.'},
 {path:'docs/architecture.md',text:'# Architecture\n\nA local-first application with a pure context model and a browser UI.'},
 {path:'docs/product.md',text:'# Product\n\nMake AI project setup understandable for humans.'},
 {path:'src/ui/AGENTS.md',text:'# UI scope\n\nUse keyboard-accessible controls and test focus behavior.'},
 {path:'src/ui/AGENTS.override.md',text:'# Temporary UI guidance\n\nPrefer semantic HTML for the prototype.'},
 {path:'README.md',text:'# Example workspace\n\nSynthetic demo, not a real RONO project.'}
];
