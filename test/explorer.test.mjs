import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyze, STATUSES} from '../src/core.mjs';
import {EXPLORER_STATUS, explorerActivation, explorerDirectories} from '../src/explorer.mjs';

const file = (path, text = 'Instructions for this project.') => ({path, text});
const read = (model, path, agent = 'Codex') => {
  const artifact = model.artifacts.find(a => a.path === path);
  return [artifact.links[agent].status, explorerActivation(artifact, agent)];
};

const files = [
  file('AGENTS.md'), file('CLAUDE.md', '# Claude\n@docs/guide.md'),
  file('app/AGENTS.md'), file('app/AGENTS.override.md', ' \n'),
  file('service/AGENTS.md'),
  file('.agents/skills/release/SKILL.md'),
  file('.cursor/rules/quality.mdc', '---\nalwaysApply: true\n---'),
  file('.claude/rules/ambiguous.md', '---\n"paths": app/**\n---'),
  file('docs/guide.md'),
];

test('the explorer gives each internal status its specified label, icon and tone', () => {
  assert.deepEqual(Object.keys(EXPLORER_STATUS), STATUSES);
  assert.deepEqual(Object.values(EXPLORER_STATUS).map(({label, icon, tone}) => [label, icon, tone]), [
    ['Expected to load', 'circle-check', 'green'],
    ['Depends on conditions', 'git-branch', 'amber'],
    ['Available on demand', 'zap', 'violet'],
    ['Not automatically loaded', 'circle-minus', 'neutral'],
    ['Skipped', 'skip-forward', 'amber'],
    ['Uncertain', 'circle-question-mark', 'neutral']
  ]);
});

test('explanations describe the selected agent and the existing model evidence', () => {
  const model = analyze(files, {cwd: 'app'});
  const cases = [
    ['AGENTS.md', 'Codex', 'Expected', 'current directory chain'],
    ['service/AGENTS.md', 'Codex', 'Conditional', 'outside Codex’s current directory chain'],
    ['CLAUDE.md', 'Codex', 'Not auto-loaded', 'intended for Claude Code'],
    ['.cursor/rules/quality.mdc', 'Codex', 'Not auto-loaded', 'Cursor-specific rule'],
    ['.cursor/rules/quality.mdc', 'Cursor rules', 'Expected', 'set to apply automatically'],
    ['.agents/skills/release/SKILL.md', 'Codex', 'On demand', 'activated when relevant'],
    ['.claude/rules/ambiguous.md', 'Claude Code', 'Unknown', 'path scope unclear'],
    ['docs/guide.md', 'Claude Code', 'Expected', 'Imported by CLAUDE.md'],
  ];
  for (const [path, agent, expected, excerpt] of cases) {
    const [status, presentation] = read(model, path, agent);
    assert.equal(status, expected, path);
    assert.ok(presentation.reason.includes(excerpt), presentation.reason);
  }
  assert.equal(read(analyze(files, {cwd: 'service'}), 'service/AGENTS.md')[1].label, 'Expected to load');
});

test('more specific skipped labels depend on what the engine reports', () => {
  const model = analyze([...files, file('app/empty/AGENTS.md', '')], {cwd: 'app/empty'});
  const [status, overridden] = read(model, 'app/AGENTS.md');
  assert.equal(status, 'Skipped');
  assert.equal(overridden.label, 'Overridden');
  assert.match(overridden.reason, /AGENTS\.override\.md takes priority/);
  const [, emptyOverride] = read(model, 'app/AGENTS.override.md');
  assert.equal(emptyOverride.label, 'Empty file');
  assert.match(emptyOverride.reason, /still takes priority/);
  const [, empty] = read(model, 'app/empty/AGENTS.md');
  assert.equal(empty.reason, 'This file contains no instructions to load.');
  const unknownSkip = {path: 'app/AGENTS.md', kind: 'Instructions', links: {Codex: {status: 'Skipped', reason: 'Unsupported new evidence.'}}};
  assert.deepEqual(explorerActivation(unknownSkip, 'Codex'), {
    ...EXPLORER_STATUS.Skipped, reason: 'Unsupported new evidence.'
  });
});

test('only duplicate names need directory hints, including skills and the root copy', () => {
  const model = analyze([...files,
    file('service/.agents/skills/release/SKILL.md'), file('docs/other/guide.md'),
  ]);
  assert.deepEqual(explorerDirectories(model.artifacts), new Map([
    ['.agents/skills/release/SKILL.md', '.agents/skills'],
    ['AGENTS.md', 'Project root'],
    ['app/AGENTS.md', 'app'],
    ['docs/guide.md', 'docs'],
    ['docs/other/guide.md', 'docs/other'],
    ['service/.agents/skills/release/SKILL.md', 'service/.agents/skills'],
    ['service/AGENTS.md', 'service'],
  ]));
});
