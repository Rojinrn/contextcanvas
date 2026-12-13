// Unit tests for src/view.mjs: what the UI shows, derived from the analysis model.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyze, contextBudget, STATUSES, WARNING_CODES} from '../src/core.mjs';
import {DEMO} from '../src/demo.mjs';
import {
  STATUS_HELP, FINDING_TITLES, limitShare, formatBytes, displayOrder, flaggedPaths, visibleArtifacts, spectrumWindow,
  directoryRuns, codexChain, importTree, budgetRuler, attentionSummary, phoneGroups, glyph, middleEllipsis, projectOverview, artifactTitle, skillDescription
} from '../src/view.mjs';

const file = (path, text = 'guide') => ({path, text});
const sizesOf = (model, agent) => new Map(contextBudget(model, agent).ranked.map(r => [r.path, r.bytes]));

test('every status and finding code has display text', () => {
  assert.deepEqual(Object.keys(STATUS_HELP), STATUSES);
  assert.deepEqual(Object.keys(FINDING_TITLES).sort(), WARNING_CODES.slice().sort());
});

test('byte labels', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1023), '1,023 B');
  assert.equal(formatBytes(32768), '32 KiB');
  assert.equal(formatBytes(34155), '33.4 KiB');
});

test('display order puts the project root first and groups by directory', () => {
  const order = displayOrder(analyze(DEMO).artifacts).map(a => a.path);
  assert.deepEqual(order.slice(0, 3), ['AGENTS.md', 'CLAUDE.md', 'README.md']);
  assert.deepEqual(order.slice(-2), ['src/ui/AGENTS.md', 'src/ui/AGENTS.override.md']);
  assert.equal(order.length, DEMO.length);
});

test('filters: loaded, agents differ, findings, kind and path', () => {
  const model = analyze(DEMO, {cwd: 'src/ui'});
  const ordered = displayOrder(model.artifacts);
  const flagged = flaggedPaths(model);
  const paths = options => visibleArtifacts(ordered, {agent: 'Codex', flagged, ...options}).map(a => a.path);
  assert.deepEqual(paths({filter: 'loaded'}), ['AGENTS.md', 'src/ui/AGENTS.override.md']);
  assert.deepEqual(paths({filter: 'findings'}), ['CLAUDE.md']);
  assert.ok(!paths({filter: 'differ'}).includes('docs/product.md'));
  assert.deepEqual(paths({category: 'Skill'}), ['.agents/skills/release/SKILL.md', '.claude/skills/review/SKILL.md']);
  assert.deepEqual(paths({query: '  ARCHITECTURE '}), ['docs/architecture.md']);
  assert.equal(paths({}).length, DEMO.length);
});

test('duplicate findings flag every file of the group', () => {
  const model = analyze([file('AGENTS.md', 'same'), file('CLAUDE.md', 'same')]);
  assert.deepEqual([...flaggedPaths(model)].sort(), ['AGENTS.md', 'CLAUDE.md']);
});

test('spectrum window: all files fit, or a window that follows the probe', () => {
  assert.deepEqual(spectrumWindow({count: 11, width: 700}), {capacity: 11, pitch: 700 / 11, start: 0, windowed: false});
  assert.equal(spectrumWindow({count: 2, width: 700}).pitch, 64);
  const w = spectrumWindow({count: 500, width: 780, position: 499});
  assert.equal(w.capacity, 32);
  assert.equal(w.start, 468);
  assert.ok(w.windowed);
  assert.equal(spectrumWindow({count: 500, width: 780, position: 10, start: 400}).start, 10);
  assert.equal(spectrumWindow({count: 500, width: 780, start: 9999}).start, 468);
  // A jump out of the window centres the file; a jump inside it leaves the window alone.
  assert.equal(spectrumWindow({count: 500, width: 780, position: 424, start: 0, centre: true}).start, 424 - 16);
  assert.equal(spectrumWindow({count: 500, width: 780, position: 10, start: 0, centre: true}).start, 0);
  assert.equal(spectrumWindow({count: 500, width: 780, position: 499, start: 0, centre: true}).start, 468);
  assert.deepEqual(spectrumWindow({count: 0, width: 780}), {capacity: 0, pitch: 0, start: 0, windowed: false});
  assert.equal(spectrumWindow({count: 5, width: 0}).capacity, 0);
});

test('directory runs follow consecutive paths', () => {
  assert.deepEqual(directoryRuns(['AGENTS.md', 'CLAUDE.md', 'docs/a.md', 'docs/b.md', 'src/x.md']), [
    {dir: '', from: 0, to: 2}, {dir: 'docs', from: 2, to: 4}, {dir: 'src', from: 4, to: 5}
  ]);
});

test('Codex chain runs from the root to the working directory with skipped files beside their stage', () => {
  const model = analyze(DEMO, {cwd: 'src/ui'});
  const stages = codexChain(model, contextBudget(model, 'Codex').codex);
  assert.deepEqual(stages.map(s => s.dir), ['', 'src/ui']);
  assert.deepEqual(stages[1].files.map(f => f.path), ['src/ui/AGENTS.override.md']);
  assert.deepEqual(stages[1].skipped, ['src/ui/AGENTS.md']);
});

test('empty override: the stage shows both skipped files and nothing loaded', () => {
  const model = analyze([file('AGENTS.md', 'root'), file('pkg/AGENTS.override.md', ''), file('pkg/AGENTS.md', 'pkg')], {cwd: 'pkg'});
  const stages = codexChain(model, contextBudget(model, 'Codex').codex);
  assert.deepEqual(stages.map(s => [s.dir, s.files.length, s.skipped]), [['', 1, []], ['pkg', 0, ['pkg/AGENTS.md', 'pkg/AGENTS.override.md']]]);
});

test('Claude import tree nests imports under the importing file and keeps missing ones there', () => {
  const model = analyze(DEMO);
  const tree = importTree(model, 'Claude Code', sizesOf(model, 'Claude Code'));
  assert.deepEqual(tree.map(n => n.path), ['CLAUDE.md']);
  assert.deepEqual(tree[0].imports.map(i => [i.line, i.kind, i.path]), [
    [2, 'loaded', 'AGENTS.md'], [3, 'loaded', 'docs/architecture.md'], [4, 'missing', 'docs/missing.md']
  ]);
  assert.equal(tree[0].imports[2].status, 'Not in inventory');
  assert.equal(tree[0].bytes, new TextEncoder().encode(DEMO[1].text).length);
});

test('import tree handles cycles, native roots and the depth limit without repeating a file', () => {
  const cycle = analyze([file('pkg/CLAUDE.md', '@AGENTS.md'), file('pkg/AGENTS.md', '@CLAUDE.md')], {cwd: 'pkg'});
  const tree = importTree(cycle, 'Claude Code', sizesOf(cycle, 'Claude Code'));
  assert.deepEqual(tree.map(n => n.path), ['pkg/CLAUDE.md']);
  assert.equal(tree[0].imports[0].node.imports[0].kind, 'elsewhere');
  const chain = analyze([file('CLAUDE.md', '@docs/a.md'), file('docs/a.md', '@b.md'), file('docs/b.md', '@c.md'), file('docs/c.md', '@d.md'), file('docs/d.md', '@e.md'), file('docs/e.md')]);
  let n = importTree(chain, 'Claude Code', sizesOf(chain, 'Claude Code'))[0];
  while (n.imports[0]?.node) n = n.imports[0].node;
  assert.equal(n.path, 'docs/d.md');
  assert.equal(n.imports[0].kind, 'not-loaded');
});

test('Cursor tree lists loaded files without import nesting', () => {
  const model = analyze(DEMO);
  const tree = importTree(model, 'Cursor rules', sizesOf(model, 'Cursor rules'));
  assert.deepEqual(tree.map(n => n.path), ['AGENTS.md', '.cursor/rules/quality.mdc']);
  assert.ok(tree.every(n => !n.imports.length));
});

test('budget ruler is linear and magnifies a small chain separately', () => {
  const model = analyze(DEMO, {cwd: 'src/ui'});
  const r = budgetRuler(contextBudget(model, 'Codex').codex);
  assert.equal(r.scale, 32768);
  assert.equal(r.limitAt, 100);
  const used = r.segments.reduce((sum, s) => sum + s.width, 0);
  assert.ok(Math.abs(used - 190 / 32768 * 100) < 1e-9, String(used));
  assert.ok(r.detail);
  assert.ok(Math.abs(r.detail.reduce((sum, s) => sum + s.width, 0) - 100) < 1e-9);
});

test('budget ruler over the limit: the scale is the chain and the cut sits at the limit', () => {
  const model = analyze([file('AGENTS.md', 'x'.repeat(900)), file('src/AGENTS.md', 'y'.repeat(500))], {cwd: 'src'});
  const r = budgetRuler(contextBudget(model, 'Codex', 1024).codex);
  assert.equal(r.scale, 1400);
  assert.ok(Math.abs(r.limitAt - 1024 / 1400 * 100) < 1e-9);
  assert.deepEqual(r.segments.map(s => [s.path, s.part]), [['AGENTS.md', 'within'], ['src/AGENTS.md', 'within'], ['src/AGENTS.md', 'beyond']]);
  assert.equal(r.detail, null);
});

test('budget ruler with zero bytes or a zero limit never divides by zero', () => {
  const empty = budgetRuler(contextBudget(analyze([]), 'Codex').codex);
  assert.deepEqual(empty, {scale: 32768, limitAt: 100, segments: [], detail: null, share: 0});
  const zeroBoth = budgetRuler(contextBudget(analyze([]), 'Codex', 0).codex);
  assert.deepEqual(zeroBoth, {scale: 0, limitAt: 0, segments: [], detail: null, share: null});
  const zeroLimit = budgetRuler(contextBudget(analyze([file('AGENTS.md', 'abc')]), 'Codex', 0).codex);
  assert.deepEqual(zeroLimit.segments.map(s => [s.part, s.width]), [['beyond', 100]]);
  for (const r of [empty, zeroBoth, zeroLimit]) assert.ok(JSON.stringify(r).match(/NaN|Infinity/) === null);
});

test('attention summary separates analyzer findings from status notes', () => {
  const model = analyze(DEMO, {cwd: 'src/ui'});
  const s = attentionSummary(model, 'Codex');
  assert.deepEqual(s.findings.map(f => [f.code, f.items.map(w => w.path)]), [['import-target-missing', ['CLAUDE.md']]]);
  assert.deepEqual(s.notes, [{status: 'Skipped', paths: ['src/ui/AGENTS.md']}]);
  assert.deepEqual(attentionSummary(model, 'Cursor rules').notes, []);
});

test('phone groups: top-level folders, collapsed when long, sliced around the selection', () => {
  const files = Array.from({length: 90}, (_, i) => ({path: 'pkg/' + String(i).padStart(2, '0') + '/AGENTS.md'}));
  const list = [{path: 'AGENTS.md'}, ...files];
  const groups = phoneGroups(list, {selected: 'pkg/70/AGENTS.md'});
  assert.deepEqual(groups.map(g => [g.key, g.items.length, g.open]), [['', 1, false], ['pkg', 90, true]]);
  const pkg = groups[1];
  assert.equal(pkg.rows.length, 40);
  assert.ok(pkg.rows.some(a => a.path === 'pkg/70/AGENTS.md'));
  assert.ok(pkg.sliced);
  assert.equal(phoneGroups(list, {selected: 'pkg/70/AGENTS.md', full: new Set(['pkg'])})[1].rows.length, 90);
  assert.ok(phoneGroups(list.slice(0, 10)).every(g => g.open));
});

test('glyphs have a distinct shape per status and long names keep both ends', () => {
  const shapes = STATUSES.map(s => glyph(s, 10, 0, 20, 6).replace(/[\d.-]+/g, '#'));
  assert.equal(new Set(shapes).size, STATUSES.length);
  assert.equal(middleEllipsis('tokens-and-theming-for-every-component.mdc', 24), 'tokens-and-t…mponent.mdc');
});

test('limitShare: a zero limit means nothing fits, never "no limit"', () => {
  assert.deepEqual(limitShare({limit: 0, requested: 0}), {label: 'Limit 0 B:', value: 'nothing would fit'});
  assert.deepEqual(limitShare({limit: 0, requested: 1400}), {label: 'Limit 0 B:', value: 'no instruction bytes fit'});
  assert.deepEqual(limitShare({limit: 32768, requested: 0}), {label: 'Share of the limit', value: '0%'});
  assert.deepEqual(limitShare({limit: 32768, requested: 20}), {label: 'Share of the limit', value: 'under 0.1%'});
  assert.deepEqual(limitShare({limit: 1024, requested: 1400}), {label: 'Share of the limit', value: '136.7%'});
  for (const v of [limitShare({limit: 0, requested: 0}), limitShare({limit: 0, requested: 5})]) assert.doesNotMatch(v.label + v.value, /no limit|NaN|Infinity/);
});


test('overview distinguishes automatic files from on-demand skills in a skill-heavy project', () => {
  const files = Array.from({length: 40}, (_, i) => file('.agents/skills/skill-' + i + '/SKILL.md', '---\nname: skill-' + i + '\ndescription: Synthetic procedure\n---\nGuide'));
  files.push(...Array.from({length: 61}, (_, i) => file('docs/reference-' + i + '.md')));
  const m = analyze(files);
  const o = projectOverview(m, 'Codex');
  assert.equal(o.total, 101);
  assert.equal(o.statuses.Expected, 0);
  assert.equal(o.statuses['On demand'], 40);
  assert.equal(o.statuses['Not auto-loaded'], 61);
  assert.equal(o.different, 40);
  assert.deepEqual(o.categories, {Instructions: 0, Skill: 40, Knowledge: 61});
  assert.equal(Object.values(o.statuses).reduce((a,b) => a+b, 0), o.total);
  assert.equal(o.warnings, m.warnings.length);
  assert.equal(projectOverview(m, 'Claude Code').statuses['On demand'], 0);
  const skill = m.artifacts.find(a => a.path === '.agents/skills/skill-0/SKILL.md');
  assert.equal(artifactTitle(skill), 'skill-0');
  assert.equal(skillDescription(skill), 'Synthetic procedure');
  assert.equal(visibleArtifacts(m.artifacts, {agent: 'Codex', filter: 'on-demand', flagged: flaggedPaths(m)}).length, 40);
});


test('project instructions combine instruction and rule files without changing their kinds', () => {
  const model = analyze([file('AGENTS.md'), file('CLAUDE.md'), file('.cursor/rules/swift.mdc'), file('docs/reference.md')]);
  const overview = projectOverview(model, 'Codex');
  assert.deepEqual(overview.categories, {Instructions: 3, Skill: 0, Knowledge: 1});
  const selected = visibleArtifacts(model.artifacts, {agent: 'Codex', category: 'Instructions', flagged: flaggedPaths(model)});
  assert.deepEqual(selected.map(a => a.kind).sort(), ['Instructions', 'Instructions', 'Rule']);
});
