"""Deterministic synthetic monorepo inventories for the production browser test.

A port of the B.2 prototype generator (docs/design/2026-12-instrument-b2/tools/build-inventories.mjs
on the design branch). Every file is invented; predictions are made by the app itself when the
inventory is imported. Running it twice gives identical output.
"""
import json
from pathlib import Path

GUIDANCE = [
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
    'Prefer composition over configuration flags on shared components.',
]
HEADINGS = ['Build and test', 'Conventions', 'Boundaries', 'Review checklist', 'Known pitfalls', 'Release notes', 'Data handling', 'Performance']
PACKAGE_NAMES = [
    'cli', 'auth', 'billing', 'search', 'analytics', 'notifications', 'gateway', 'scheduler', 'ingest', 'exporter',
    'ledger', 'catalog', 'checkout', 'profile', 'media', 'realtime', 'feature-flags', 'storage', 'queue', 'mailer',
    'pdf-render', 'geo', 'i18n', 'pricing', 'inventory', 'reporting', 'admin', 'onboarding', 'webhooks', 'rate-limit',
    'audit-log', 'sessions', 'permissions', 'imports', 'sync', 'offline', 'editor', 'preview', 'comments', 'assets',
    'theming', 'charts', 'forms', 'tables', 'router', 'cache', 'config', 'logging', 'metrics', 'tracing',
    'migrations', 'seed', 'e2e', 'load-test', 'benchmarks', 'playground', 'examples', 'templates', 'plugins', 'extensions',
    'marketplace', 'assistant', 'embeddings', 'vector-store', 'summarizer', 'classifier', 'translator', 'speech', 'vision', 'status-page',
]
DOC_TOPICS = ['decisions', 'guides', 'runbooks', 'architecture', 'reference', 'onboarding', 'postmortems', 'rfcs']

# Working directories worth testing in the monorepo.
DEEP_SCOPE = 'packages/design-system/src/components/data-display/table/virtualized'
WEB_SCOPE = 'packages/web/src/app'


def _random(seed):
    """mulberry32, as in the prototype, so both produce the same text."""
    a = seed & 0xFFFFFFFF

    def imul(x, y):
        return (x * y) & 0xFFFFFFFF

    def nxt():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return nxt


def _bytes(text):
    return len(text.encode('utf-8'))


def guide(title, target_bytes, seed):
    nxt = _random(seed)
    text = '# ' + title + '\n\nSynthetic example guidance for a fictional project.\n'
    section = 0
    while _bytes(text) < target_bytes:
        text += '\n## ' + HEADINGS[section % len(HEADINGS)] + '\n\n'
        i = 0
        while i < 6 and _bytes(text) < target_bytes:
            text += '- ' + GUIDANCE[int(nxt() * len(GUIDANCE))] + '\n'
            i += 1
        section += 1
    return text


def _doc(title, seed, size=600):
    return guide(title, size, seed)


def _cursor_rule(front, body):
    return '---\n' + front + '\n---\n' + body + '\n'


def _skill(name, description, body):
    return '---\nname: ' + name + ('\ndescription: ' + description if description else '') + '\n---\n' + body + '\n'


def _core_tier():
    files = []

    def add(path, text):
        files.append({'path': path, 'text': text})

    add('AGENTS.md', guide('Shared engineering guide', 12000, 1))
    add('CLAUDE.md', '# Claude workspace\n@AGENTS.md\n@docs/architecture/overview.md\n@docs/decisions/0007-context-budget.md\n@docs/runbooks/release-freeze.md\n\nUse plan mode for migrations.\n')
    add('README.md', _doc('Synthetic monorepo', 2, 900))
    add('CONTRIBUTING.md', _doc('Contributing', 3, 1400))
    add('docs/architecture/overview.md', _doc('Architecture overview', 4, 2400))
    add('docs/decisions/0007-context-budget.md', _doc('Decision 0007: context budget', 5, 1100))
    add('docs/decisions/0012-record-why-context-files-are-predicted-not-observed.md', _doc('Decision 0012: predictions, not observations', 6, 900))
    add('.claude/rules/testing.md', '# Testing\n\nRun the affected package tests and the contract tests.\n')
    add('.claude/rules/security.md', '# Security\n\nNever print secrets. Redact tokens in logs and fixtures.\n')
    add('.claude/rules/api-contracts.md', '---\npaths: packages/api/**\n---\nUpdate the OpenAPI document with every endpoint change.\n')
    add('.claude/rules/frontend.md', '---\npaths: packages/web/**\n---\nUse the design-system components before writing new ones.\n')
    add('.claude/rules/migrations.md', '---\n"paths": services/**/migrations/**\n---\nEvery migration needs a rollback.\n')
    add('.cursor/rules/quality.mdc', _cursor_rule('alwaysApply: true', 'Run the test suite before opening a PR.'))
    add('.cursor/rules/typescript.mdc', _cursor_rule('alwaysApply: false\nglobs: **/*.ts', 'Prefer explicit return types on exported functions.'))
    add('.cursor/rules/react.mdc', _cursor_rule('alwaysApply: false\nglobs: packages/web/**', 'Use function components and the shared hooks.'))
    add('.cursor/rules/sql.mdc', _cursor_rule('description: Writing SQL migrations', 'Every migration needs a rollback.'))
    add('.cursor/rules/legacy-notes.mdc', 'Old editor notes without front matter.\n')
    add('.agents/skills/release/SKILL.md', _skill('release', 'Prepare a release checklist.', 'Review the diff, run tests, report risks.'))
    add('.agents/skills/triage/SKILL.md', _skill('triage', 'Triage a failing CI run.', 'Read the log, find the first failure, propose a fix.'))
    add('.agents/skills/benchmark/SKILL.md', _skill('benchmark', '', 'Run the benchmark suite and compare with main.'))
    add('.claude/skills/review/SKILL.md', _skill('review', 'Review a pull request.', 'Prioritize correctness and security.'))
    add('.claude/skills/migrate/SKILL.md', _skill('migrate', 'Plan a database migration.', 'Write the migration and its rollback together.'))
    add('packages/web/AGENTS.md', guide('Web application', 9000, 10))
    add('packages/web/src/AGENTS.md', guide('Web source (shadowed)', 3000, 11))
    add('packages/web/src/AGENTS.override.md', guide('Web source override', 6000, 12))
    add('packages/web/src/app/AGENTS.md', guide('App shell', 7000, 13))
    add('packages/web/.cursor/rules/components.mdc', _cursor_rule('alwaysApply: false\nglobs: packages/web/src/components/**', 'Co-locate stories with components.'))
    add('packages/api/CLAUDE.md', '# API\n@AGENTS.md\n\nKeep handlers thin.\n')
    add('packages/api/AGENTS.md', '# API service\n@CLAUDE.md\n\nValidate every request at the boundary.\n')
    add('packages/api/.claude/rules/handlers.md', '# Handlers\n\nReturn typed errors.\n')
    add('packages/worker/AGENTS.override.md', '')
    add('packages/worker/AGENTS.md', guide('Worker', 1600, 14))
    sdk = guide('SDK conventions', 1200, 15)
    add('packages/sdk-js/AGENTS.md', sdk)
    add('packages/sdk-python/AGENTS.md', sdk)
    add('packages/design-system/AGENTS.md', guide('Design system', 2600, 16))
    add(DEEP_SCOPE + '/AGENTS.md', guide('Virtualized table', 1300, 17))
    add('packages/design-system/.cursor/rules/tokens-and-theming-for-every-component.mdc', _cursor_rule('alwaysApply: false\nglobs: packages/design-system/src/**', 'Use semantic tokens only.'))
    add('services/observability/collectors/opentelemetry/exporters/prometheus/AGENTS.md', guide('Prometheus exporter', 900, 18))
    return files


def _package_tier(index):
    name = PACKAGE_NAMES[index % len(PACKAGE_NAMES)] + ('-' + str(index // len(PACKAGE_NAMES) + 1) if index >= len(PACKAGE_NAMES) else '')
    root = ('services/' if index % 3 == 2 else 'packages/') + name
    files = [{'path': root + '/AGENTS.md', 'text': guide('Package ' + name, 500 + (index * 397) % 2600, 100 + index)}]
    if index % 3 == 0:
        files.append({'path': root + '/CLAUDE.md', 'text': '# ' + name + '\n@AGENTS.md\n\nRun the package tests.\n'})
    if index % 2 == 0:
        files.append({'path': root + '/.cursor/rules/' + name + '.mdc', 'text': _cursor_rule('alwaysApply: false\nglobs: ' + root + '/**', 'Follow the ' + name + ' conventions.')})
    if index % 5 == 1:
        files.append({'path': root + '/.claude/rules/' + name + '.md', 'text': '# ' + name + ' rules\n\nKeep the public API documented.\n'})
    if index % 7 == 3:
        files.append({'path': root + '/.agents/skills/' + name + '-release/SKILL.md', 'text': _skill(name + '-release', 'Release the ' + name + ' package.', 'Bump the version and update the changelog.')})
    return files


def _docs_tier(index):
    topic = DOC_TOPICS[index % len(DOC_TOPICS)]
    number = str(index + 20).zfill(4)
    singular = topic[:-1] if topic.endswith('s') else topic
    return [{'path': 'docs/' + topic + '/' + number + '-' + singular + '-note.md', 'text': _doc('Synthetic ' + topic + ' note ' + number, 200 + index, 300 + (index * 211) % 2200)}]


def monorepo(target):
    """A synthetic monorepo with exactly `target` recognized context files (at least the core tier)."""
    files = _core_tier()
    i = 0
    while len(files) < target:
        for f in _package_tier(i) + _docs_tier(i * 2) + _docs_tier(i * 2 + 1):
            if len(files) < target:
                files.append(f)
        i += 1
    return files


def write_snapshot(path, files, project):
    Path(path).write_text(json.dumps({'schema': 1, 'project': project, 'skipped': 0, 'files': files}))
    return Path(path)


def write_folder(root, files):
    root = Path(root)
    for f in files:
        target = root / f['path']
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(f['text'])
    return root
