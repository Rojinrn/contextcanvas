// Builds the synthetic inventories used by the B.2 prototype.
//
// Every status, reason, finding, Doctor message and budget figure comes from the real analysis core
// (src/core.mjs). Only the input files are invented, and they are clearly synthetic. Output is
// deterministic: running this twice produces identical files.
//
// Usage, from the repository root:
//   node docs/design/2026-12-instrument-b2/tools/build-inventories.mjs

import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {analyze, setupAdvice, contextBudget, AGENTS, STATUSES} from '../../../../src/core.mjs';
import {DEMO} from '../../../../src/demo.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const encoder = new TextEncoder();
const byteLength = text => encoder.encode(text).length;

// Byte limits offered by the budget control. The first one is the documented Codex default.
const LIMITS = [32768, 16384, 8192, 4096, 1024, 256, 128, 64];
const EXCERPT_CHARS = 900;

// ---------------------------------------------------------------------------------------------
// Deterministic synthetic text

function random(seed) {
  // mulberry32: small, fast, deterministic.
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GUIDANCE = [
  'Run the package tests before you open a pull request.',
  'Keep public function names stable; add new names instead of renaming.',
  'Prefer small, reviewable commits with one purpose each.',
  'Do not log request bodies; they can contain personal data.',
  'Use the shared error type for anything that crosses a package boundary.',
  'Write the migration and its rollback in the same change.',
  'Treat generated files as read-only; change the generator instead.',
  'Ask before adding a runtime dependency.',
  'Document every new environment variable in the package README.',
  'Keep feature flags short-lived and remove them after rollout.',
  'Use the fixture builders in test/fixtures instead of hand-written objects.',
  'Prefer explicit return types on exported functions.',
  'Run the accessibility checks for every new interactive component.',
  'Never commit credentials, tokens or customer data.',
  'Keep user-facing strings in the message catalog, not inline.',
  'Measure before optimizing and record the numbers in the pull request.',
  'Update the changelog entry for user-visible changes.',
  'Prefer composition over configuration flags on shared components.'
];
const HEADINGS = ['Build and test', 'Conventions', 'Boundaries', 'Review checklist', 'Known pitfalls', 'Release notes', 'Data handling', 'Performance'];

function guide(title, targetBytes, seed) {
  const next = random(seed);
  let text = '# ' + title + '\n\nSynthetic example guidance for a fictional project.\n';
  let section = 0;
  while (byteLength(text) < targetBytes) {
    text += '\n## ' + HEADINGS[section % HEADINGS.length] + '\n\n';
    for (let i = 0; i < 6 && byteLength(text) < targetBytes; i++) {
      text += '- ' + GUIDANCE[Math.floor(next() * GUIDANCE.length)] + '\n';
    }
    section++;
  }
  return text;
}

const doc = (title, seed, bytes = 600) => guide(title, bytes, seed);
const cursorRule = (front, body) => '---\n' + front + '\n---\n' + body + '\n';
const skill = (name, description, body) => '---\nname: ' + name + (description ? '\ndescription: ' + description : '') + '\n---\n' + body + '\n';

// ---------------------------------------------------------------------------------------------
// Synthetic monorepo. The core tier always exists; package and docs tiers are added until the
// requested number of recognized files is reached.

const PACKAGE_NAMES = [
  'cli', 'auth', 'billing', 'search', 'analytics', 'notifications', 'gateway', 'scheduler', 'ingest', 'exporter',
  'ledger', 'catalog', 'checkout', 'profile', 'media', 'realtime', 'feature-flags', 'storage', 'queue', 'mailer',
  'pdf-render', 'geo', 'i18n', 'pricing', 'inventory', 'reporting', 'admin', 'onboarding', 'webhooks', 'rate-limit',
  'audit-log', 'sessions', 'permissions', 'imports', 'sync', 'offline', 'editor', 'preview', 'comments', 'assets',
  'theming', 'charts', 'forms', 'tables', 'router', 'cache', 'config', 'logging', 'metrics', 'tracing',
  'migrations', 'seed', 'e2e', 'load-test', 'benchmarks', 'playground', 'examples', 'templates', 'plugins', 'extensions',
  'marketplace', 'assistant', 'embeddings', 'vector-store', 'summarizer', 'classifier', 'translator', 'speech', 'vision', 'status-page'
];

const DOC_TOPICS = [
  'decisions', 'guides', 'runbooks', 'architecture', 'reference', 'onboarding', 'postmortems', 'rfcs'
];

function coreTier() {
  const files = [];
  const add = (path, text) => files.push({path, text});

  add('AGENTS.md', guide('Shared engineering guide', 12000, 1));
  add('CLAUDE.md', '# Claude workspace\n@AGENTS.md\n@docs/architecture/overview.md\n@docs/decisions/0007-context-budget.md\n@docs/runbooks/release-freeze.md\n\nUse plan mode for migrations.\n');
  add('README.md', doc('Synthetic monorepo', 2, 900));
  add('CONTRIBUTING.md', doc('Contributing', 3, 1400));
  add('docs/architecture/overview.md', doc('Architecture overview', 4, 2400));
  add('docs/decisions/0007-context-budget.md', doc('Decision 0007: context budget', 5, 1100));
  add('docs/decisions/0012-record-why-context-files-are-predicted-not-observed.md', doc('Decision 0012: predictions, not observations', 6, 900));

  // Claude project rules: unscoped (loads at launch), path-scoped, and one the limited parser cannot classify.
  add('.claude/rules/testing.md', '# Testing\n\nRun the affected package tests and the contract tests.\n');
  add('.claude/rules/security.md', '# Security\n\nNever print secrets. Redact tokens in logs and fixtures.\n');
  add('.claude/rules/api-contracts.md', '---\npaths: packages/api/**\n---\nUpdate the OpenAPI document with every endpoint change.\n');
  add('.claude/rules/frontend.md', '---\npaths: packages/web/**\n---\nUse the design-system components before writing new ones.\n');
  add('.claude/rules/migrations.md', '---\n"paths": services/**/migrations/**\n---\nEvery migration needs a rollback.\n');

  // Cursor rules: always, scoped by globs, by description, and with no activation metadata.
  add('.cursor/rules/quality.mdc', cursorRule('alwaysApply: true', 'Run the test suite before opening a PR.'));
  add('.cursor/rules/typescript.mdc', cursorRule('alwaysApply: false\nglobs: **/*.ts', 'Prefer explicit return types on exported functions.'));
  add('.cursor/rules/react.mdc', cursorRule('alwaysApply: false\nglobs: packages/web/**', 'Use function components and the shared hooks.'));
  add('.cursor/rules/sql.mdc', cursorRule('description: Writing SQL migrations', 'Every migration needs a rollback.'));
  add('.cursor/rules/legacy-notes.mdc', 'Old editor notes without front matter.\n');

  // Skills, including one with incomplete metadata.
  add('.agents/skills/release/SKILL.md', skill('release', 'Prepare a release checklist.', 'Review the diff, run tests, report risks.'));
  add('.agents/skills/triage/SKILL.md', skill('triage', 'Triage a failing CI run.', 'Read the log, find the first failure, propose a fix.'));
  add('.agents/skills/benchmark/SKILL.md', skill('benchmark', '', 'Run the benchmark suite and compare with main.'));
  add('.claude/skills/review/SKILL.md', skill('review', 'Review a pull request.', 'Prioritize correctness and security.'));
  add('.claude/skills/migrate/SKILL.md', skill('migrate', 'Plan a database migration.', 'Write the migration and its rollback together.'));

  // The web chain: long enough that the Codex chain for packages/web/src/app passes 32 KiB.
  add('packages/web/AGENTS.md', guide('Web application', 9000, 10));
  add('packages/web/src/AGENTS.md', guide('Web source (shadowed)', 3000, 11));
  add('packages/web/src/AGENTS.override.md', guide('Web source override', 6000, 12));
  add('packages/web/src/app/AGENTS.md', guide('App shell', 7000, 13));
  add('packages/web/.cursor/rules/components.mdc', cursorRule('alwaysApply: false\nglobs: packages/web/src/components/**', 'Co-locate stories with components.'));

  // An import cycle that only appears when working inside packages/api.
  add('packages/api/CLAUDE.md', '# API\n@AGENTS.md\n\nKeep handlers thin.\n');
  add('packages/api/AGENTS.md', '# API service\n@CLAUDE.md\n\nValidate every request at the boundary.\n');
  add('packages/api/.claude/rules/handlers.md', '# Handlers\n\nReturn typed errors.\n');

  // An empty override that still shadows AGENTS.md.
  add('packages/worker/AGENTS.override.md', '');
  add('packages/worker/AGENTS.md', guide('Worker', 1600, 14));

  // Identical guidance in two packages.
  const sdk = guide('SDK conventions', 1200, 15);
  add('packages/sdk-js/AGENTS.md', sdk);
  add('packages/sdk-python/AGENTS.md', sdk);

  // Long paths.
  add('packages/design-system/AGENTS.md', guide('Design system', 2600, 16));
  add('packages/design-system/src/components/data-display/table/virtualized/AGENTS.md', guide('Virtualized table', 1300, 17));
  add('packages/design-system/.cursor/rules/tokens-and-theming-for-every-component.mdc', cursorRule('alwaysApply: false\nglobs: packages/design-system/src/**', 'Use semantic tokens only.'));
  add('services/observability/collectors/opentelemetry/exporters/prometheus/AGENTS.md', guide('Prometheus exporter', 900, 18));
  return files;
}

function packageTier(index) {
  const name = PACKAGE_NAMES[index % PACKAGE_NAMES.length] + (index >= PACKAGE_NAMES.length ? '-' + Math.floor(index / PACKAGE_NAMES.length + 1) : '');
  const root = (index % 3 === 2 ? 'services/' : 'packages/') + name;
  const files = [{path: root + '/AGENTS.md', text: guide('Package ' + name, 500 + (index * 397) % 2600, 100 + index)}];
  if (index % 3 === 0) files.push({path: root + '/CLAUDE.md', text: '# ' + name + '\n@AGENTS.md\n\nRun the package tests.\n'});
  if (index % 2 === 0) files.push({path: root + '/.cursor/rules/' + name + '.mdc', text: cursorRule('alwaysApply: false\nglobs: ' + root + '/**', 'Follow the ' + name + ' conventions.')});
  if (index % 5 === 1) files.push({path: root + '/.claude/rules/' + name + '.md', text: '# ' + name + ' rules\n\nKeep the public API documented.\n'});
  if (index % 7 === 3) files.push({path: root + '/.agents/skills/' + name + '-release/SKILL.md', text: skill(name + '-release', 'Release the ' + name + ' package.', 'Bump the version and update the changelog.')});
  return files;
}

function docsTier(index) {
  const topic = DOC_TOPICS[index % DOC_TOPICS.length];
  const number = String(index + 20).padStart(4, '0');
  return [{path: 'docs/' + topic + '/' + number + '-' + topic.replace(/s$/, '') + '-note.md', text: doc('Synthetic ' + topic + ' note ' + number, 200 + index, 300 + (index * 211) % 2200)}];
}

function monorepo(target) {
  const files = coreTier();
  for (let i = 0; files.length < target; i++) {
    for (const f of packageTier(i)) if (files.length < target) files.push(f);
    for (const f of docsTier(i * 2)) if (files.length < target) files.push(f);
    for (const f of docsTier(i * 2 + 1)) if (files.length < target) files.push(f);
  }
  return files;
}

// ---------------------------------------------------------------------------------------------
// Run the real core for every working directory and byte limit.

function inventory({id, label, description, files, scopes, defaults}) {
  const reasons = [];
  const sources = [];
  const intern = (list, value) => {
    let i = list.indexOf(value);
    if (i < 0) i = list.push(value) - 1;
    return i;
  };

  const first = analyze(files, {cwd: ''});
  if (first.artifacts.length !== files.length) throw Error(id + ': ' + files.length + ' inputs but ' + first.artifacts.length + ' recognized files');
  const paths = first.artifacts.map(a => a.path);
  const out = {
    id,
    label,
    description,
    generatedFrom: 'Synthetic files analyzed by src/core.mjs (tools/build-inventories.mjs)',
    agents: AGENTS,
    statuses: STATUSES,
    limits: LIMITS,
    defaults,
    files: first.artifacts.map(a => ({
      path: a.path,
      kind: a.kind,
      bytes: byteLength(a.text),
      excerpt: a.text.slice(0, EXCERPT_CHARS),
      excerptCut: a.text.length > EXCERPT_CHARS
    })),
    reasons,
    sources,
    scopes: {}
  };

  for (const cwd of scopes) {
    const model = analyze(files, {cwd});
    const index = new Map(model.artifacts.map((a, i) => [a.path, i]));
    if (model.artifacts.some((a, i) => a.path !== paths[i])) throw Error('Inventory order changed with scope');
    out.scopes[cwd || '.'] = {
      // links[file] = [statusIndex, reasonIndex, sourceIndex] for each agent, in AGENTS order.
      links: model.artifacts.map(a => AGENTS.flatMap(g => [
        STATUSES.indexOf(a.links[g].status),
        intern(reasons, a.links[g].reason),
        intern(sources, a.links[g].source)
      ])),
      warnings: model.warnings.map(w => ({code: w.code, file: w.path === null ? -1 : index.get(w.path), related: (w.relatedPaths || []).map(p => index.get(p)), message: w.message})),
      references: model.references.map(r => ({from: index.get(r.from), to: r.to && index.has(r.to) ? index.get(r.to) : -1, raw: r.raw, line: r.line, status: r.status})),
      doctor: Object.fromEntries(AGENTS.map(g => {
        const d = setupAdvice(model, g);
        return [g, {status: d.status, message: d.message, files: d.paths.map(p => index.get(p))}];
      })),
      totals: Object.fromEntries(AGENTS.map(g => [g, contextBudget(model, g).totals])),
      codex: LIMITS.map(limit => {
        const b = contextBudget(model, 'Codex', limit).codex;
        return {limit, requested: b.requested, within: b.within, beyond: b.beyond, entries: b.entries.map(e => [index.get(e.path), e.bytes, e.within])};
      })
    };
  }
  return out;
}

function write(name, data) {
  const file = join(here, '..', 'data', 'inventory-' + name + '.js');
  const body = '// Synthetic inventory "' + data.label + '", generated by tools/build-inventories.mjs from the real analysis core.\n'
    + '// Do not edit by hand. All files are invented; all predictions come from src/core.mjs.\n'
    + 'window.CC_INVENTORIES = window.CC_INVENTORIES || {};\n'
    + 'window.CC_INVENTORIES[' + JSON.stringify(name) + '] = ' + JSON.stringify(data) + ';\n';
  writeFileSync(file, body);
  console.log(name.padEnd(6), String(data.files.length).padStart(3), 'files', (byteLength(body) / 1024).toFixed(0).padStart(5), 'KiB', file.split('/docs/')[1]);
}

const MONOREPO_SCOPES = ['', 'packages', 'packages/web', 'packages/web/src', 'packages/web/src/app', 'packages/api', 'packages/worker', 'packages/design-system/src/components/data-display/table/virtualized'];
const MONOREPO_DEFAULTS = {scope: 'packages/web/src/app', agent: 'Codex', file: 'packages/web/src/AGENTS.md'};

write('demo', inventory({
  id: 'demo',
  label: 'Synthetic demo',
  description: 'The 11-file demo that ships with ContextCanvas (src/demo.mjs).',
  files: DEMO,
  scopes: ['', 'src', 'src/ui'],
  defaults: {scope: 'src/ui', agent: 'Codex', file: 'src/ui/AGENTS.md'}
}));
write('100', inventory({id: '100', label: 'Synthetic monorepo, 100 files', description: 'An invented monorepo for scale testing.', files: monorepo(100), scopes: MONOREPO_SCOPES, defaults: MONOREPO_DEFAULTS}));
write('500', inventory({id: '500', label: 'Synthetic monorepo, 500 files', description: 'An invented monorepo at the 500-file limit.', files: monorepo(500), scopes: MONOREPO_SCOPES, defaults: MONOREPO_DEFAULTS}));
write('empty', inventory({id: 'empty', label: 'Empty folder', description: 'A folder with no recognized context files.', files: [], scopes: [''], defaults: {scope: '', agent: 'Codex', file: null}}));
