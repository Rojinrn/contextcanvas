// Golden-output test: records the complete analyzer output for fixed synthetic
// fixtures, so refactors (such as formatting-only changes) can prove they did not
// change behavior. An intentional rule change must update the golden file in the
// same commit, which makes every changed prediction visible in review.
//
// Update after an intentional behavior change:
//   UPDATE_GOLDEN=1 node --test test/golden.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {AGENTS, analyze, audit, setupAdvice, contextBudget} from '../src/core.mjs';
import {DEMO} from '../src/demo.mjs';

const GOLDEN = new URL('./golden/core-output.json', import.meta.url);
const file = (path, text = 'guide') => ({path, text});

// Synthetic fixtures only. Each one exercises a rule or edge case found in review.
const FIXTURES = {
  demo: DEMO,
  codexOverrides: [
    file('AGENTS.md', 'root'),
    file('AGENTS.override.md', '  \n'),
    file('src/AGENTS.md', 'src'),
    file('src/AGENTS.override.md', 'src override'),
    file('src/ui/AGENTS.md', ''),
    file('other/AGENTS.md', 'other'),
  ],
  claudeModes: [
    file('AGENTS.md', 'shared'),
    file('CLAUDE.md', '@AGENTS.md\nClaude extras'),
    file('.claude/CLAUDE.local.md', 'local'),
    file('pkg/AGENTS.md', 'pkg'),
    file('pkg/CLAUDE.md', 'pkg claude'),
  ],
  claudeRules: [
    file('CLAUDE.md', 'root'),
    file('.claude/rules/style.md', 'Use tabs.'),
    file('.claude/rules/api.md', '---\npaths:\n  - "src/api/**"\n---\nValidate input.'),
    file('.claude/rules/quoted.md', '---\n"paths": ["src/**"]\n---\nx'),
    file('pkg/.claude/rules/nested.md', 'Nested rule.'),
  ],
  imports: [
    file('CLAUDE.md', '@docs/a.md\n@docs/missing.md\n@../outside.md\nSee @docs/inline.md here\n```\n@docs/fenced.md\n```\n~~~\n```\n@docs/mixed-fence.md\n~~~'),
    file('docs/a.md', '@b.md'),
    file('docs/b.md', '@a.md\n@c.md'),
    file('docs/c.md', '@d.md'),
    file('docs/d.md', '@e.md'),
    file('docs/e.md', 'end'),
    file('docs/inline.md', 'inline target'),
    file('docs/unrelated.md', '@octocat'),
  ],
  duplicates: [
    file('AGENTS.md', '# Guide\nRun tests.'),
    file('CLAUDE.md', '\uFEFF# Guide\r\nRun tests.'),
    file('src/AGENTS.md', 'Src guide'),
    file('src/CLAUDE.md', '@AGENTS.md\n'),
    file('lib/CLAUDE.md', '@AGENTS.md\n'),
    file('a/AGENTS.md', ' '),
    file('b/AGENTS.md', ' '),
  ],
  cursorAndSkills: [
    file('AGENTS.md', 'root'),
    file('.cursor/rules/always.mdc', '---\nalwaysApply: true\n---\nx'),
    file('.cursor/rules/globs.mdc', '---\nglobs: src/**\n---\nx'),
    file('.cursor/rules/described.mdc', '---\ndescription: API work\n---\nx'),
    file('.cursor/rules/manual.mdc', '---\nalwaysApply: false\n---\nx'),
    file('.cursor/rules/plain.mdc', 'no front matter'),
    file('.cursor/skills/s/SKILL.md', '---\nname: s\ndescription: d\n---'),
    file('.agents/skills/ok/SKILL.md', '---\nname: ok\ndescription: d\n---'),
    file('.agents/skills/bad/SKILL.md', 'no metadata'),
    file('pkg/.agents/skills/nested/SKILL.md', '---\nname: n\ndescription: d\n---'),
    file('.claude/skills/review/SKILL.md', '---\nname: review\ndescription: d\n---'),
  ],
  budget: [
    file('AGENTS.md', 'é🙂'.repeat(100)),
    file('src/AGENTS.override.md', 'x'.repeat(300)),
    file('src/ui/AGENTS.md', 'y'.repeat(200)),
    file('docs/big.md', 'z'.repeat(1000)),
  ],
  noRoot: [file('docs/only.md', 'notes'), file('README.md', 'readme')],
  empty: [],
};

// Scope and Claude mode only matter for some fixtures; the rest run at the root.
const ALL_SCENARIOS = [
  {cwd: '', claudeMode: 'fallback'},
  {cwd: 'src/ui', claudeMode: 'fallback'},
  {cwd: 'pkg', claudeMode: 'both'},
  {cwd: '', claudeMode: 'claude'},
];
const ROOT_ONLY = [ALL_SCENARIOS[0]];
const SCENARIOS_FOR = {demo: ALL_SCENARIOS, codexOverrides: ALL_SCENARIOS, claudeModes: ALL_SCENARIOS, claudeRules: ALL_SCENARIOS, budget: ALL_SCENARIOS};

// One line per fact keeps the golden file small and makes a changed prediction a one-line diff.
// The artifact text is input, not output, so it is left out.
function record(files, options) {
  const model = analyze(files, options);
  const lines = [];
  for (const a of model.artifacts) {
    for (const agent of AGENTS) {
      const link = a.links[agent];
      lines.push(`link ${a.path} [${a.kind}] ${agent}: ${link.status} | ${link.reason} | ${link.source}${link.importedFrom ? ' | importedFrom=' + link.importedFrom : ''}`);
    }
    for (const i of a.imports) lines.push(`import ${a.path}:${i.line} @${i.raw} -> ${i.target}`);
  }
  for (const r of model.references) lines.push(`reference ${r.from}:${r.line} -> ${r.to} (${r.status})`);
  for (const w of model.warnings) lines.push(`warning ${w.code} ${w.path} | ${w.message}${w.relatedPaths ? ' | ' + w.relatedPaths.join(', ') : ''}`);
  for (const agent of AGENTS) {
    const advice = setupAdvice(model, agent);
    lines.push(`doctor ${agent}: ${advice.status} | ${advice.paths.join(', ')} | draft=${advice.draft ? advice.draft.filename : 'none'} | ${advice.message}`);
    if (advice.draft) lines.push(`doctor-draft ${agent}: ${JSON.stringify(advice.draft)}`);
    const b = contextBudget(model, agent, 512);
    lines.push(`budget ${agent}: total=${b.total} ${JSON.stringify(b.totals)} ranked=${b.ranked.map(r => `${r.path}:${r.bytes}:${r.status}`).join(', ')}`);
    if (b.codex) {
      const {limit, requested, within, beyond, entries} = b.codex;
      lines.push(`budget-codex limit=${limit} requested=${requested} within=${within} beyond=${beyond} chain=${entries.map(e => `${e.path}:${e.within}/${e.bytes}:${e.fit}`).join(', ')}`);
    }
  }
  lines.push(`audit ${JSON.stringify(audit(model))}`);
  return lines;
}

function currentOutput() {
  const out = {};
  for (const [name, files] of Object.entries(FIXTURES)) {
    for (const options of SCENARIOS_FOR[name] || ROOT_ONLY) {
      out[`${name} | cwd=${options.cwd || '.'} | claude=${options.claudeMode}`] = record(files, options);
    }
  }
  return out;
}

test('core output matches the recorded golden file', () => {
  const actual = JSON.parse(JSON.stringify(currentOutput()));
  if (process.env.UPDATE_GOLDEN === '1') {
    writeFileSync(GOLDEN, JSON.stringify(actual, null, 1) + '\n');
  }
  const expected = JSON.parse(readFileSync(GOLDEN, 'utf8'));
  assert.deepEqual(actual, expected);
});

test('golden output is deterministic across input order', () => {
  for (const files of Object.values(FIXTURES)) {
    const forward = record(files, ALL_SCENARIOS[1]);
    const reversed = record(files.slice().reverse(), ALL_SCENARIOS[1]);
    assert.deepEqual(reversed, forward);
  }
});
