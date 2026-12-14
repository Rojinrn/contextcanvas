"""Exercise a real ContextCanvas CLI report over file:// with an offline browser."""

import json
import os
import re
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
GUIDE = """# Release checklist

Use this checklist before shipping a new version of Signal Yard.

## Verify the build

- [x] Run the unit suite.
- [ ] Review the final change log.

| Check | Command |
| --- | --- |
| Unit suite | `npm test` |
| Build | `npm run build` |

```js
const release = { verified: true };
```

See the [project instructions](../AGENTS.md#working-agreements) for review expectations.
"""


def write_project(project, files):
    project.mkdir()
    for path, text in files.items():
        target = project / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding='utf-8')


def generate(project, output, agent='codex'):
    result = subprocess.run(
        ['node', str(ROOT / 'cli.mjs'), '--agent', agent, '--output', str(output), '--no-open'],
        cwd=project, check=True, capture_output=True, encoding='utf-8',
    )
    assert str(output) in result.stdout, result.stdout
    return output.as_uri()


def open_offline(browser, url):
    context = browser.new_context(
        offline=True, color_scheme='light', reduced_motion='reduce',
        viewport={'width': 1440, 'height': 920}, locale='en-GB',
    )
    requests, errors = [], []
    context.on('request', lambda request: requests.append(request.url))
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    page.goto(url)
    expect(page.locator('#clarity')).to_be_visible()
    return page, requests, errors


def capture(page, name, screenshots):
    if screenshots:
        page.evaluate('scrollTo(0, 0)')
        page.screenshot(path=str(screenshots / f'{name}.png'), full_page=name != 'file-explorer', animations='disabled')


def exercise_project(browser, parent, screenshots):
    project = parent / 'Signal Yard'
    write_project(project, {
        'AGENTS.md': '# Signal Yard\n\n## Working agreements\n\nRun the test suite before opening a change. Keep route handlers small and document retry behavior.\n',
        'CLAUDE.md': '# Claude Code project guidance\n\n@AGENTS.md\n@docs/deploy.md\n',
        'packages/queue/AGENTS.md': '# Queue package\n\nUse the existing test clock for retry and scheduling tests.\n',
        '.agents/skills/release-check/SKILL.md': '---\nname: release-check\ndescription: Check release readiness and verify the build artifacts.\n---\n# Release check\n',
        '.claude/skills/review-change/SKILL.md': '---\nname: review-change\ndescription: Review a change against project guidance.\n---\n# Review change\n',
        '.claude/rules/queue.md': '---\npaths: "packages/queue/**"\n---\nRecord changes to retry behavior in the release notes.',
        '.cursor/rules/testing.mdc': '---\ndescription: Queue test conventions\nalwaysApply: true\n---\nUse a deterministic clock in tests.',
        'README.md': '# Signal Yard\n\nA synthetic event queue used in ContextCanvas browser tests.\n',
        'docs/releases.md': GUIDE,
        'docs/testing.md': '# Testing\n\nRun unit tests against the in-memory queue.',
        'node_modules/AGENTS.md': '# This dependency is excluded',
        'packages/queue/worker.js': 'ordinary source is out of scope',
    })
    url = generate(project, parent / 'Signal Yard ü.html')
    page, requests, errors = open_offline(browser, url)
    expect(page.locator('#project')).to_have_text('Signal Yard')
    expect(page.locator('#report-date')).to_contain_text('Point-in-time scan')
    expect(page.locator('#scan-time')).to_have_attribute('datetime', re.compile(r'^\d{4}-\d{2}-\d{2}T'))
    expect(page.locator('[data-view="overview"]')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#clarity')).to_contain_text('10 recognized files')
    expect(page.locator('#clarity [data-kind="Skill"] b')).to_have_text('2')
    expect(page.get_by_text('Rerun contextcanvas to update this report.')).to_be_visible()
    for selector in ('#folder', '#snapshot', '#demo', '.empty-actions'):
        expect(page.locator(selector)).to_be_hidden()
    page.locator('#scan-details-label').click()
    expect(page.locator('#scan-skips')).to_contain_text('1 excluded by name')
    expect(page.locator('#scan-skips')).to_contain_text('1 unsupported')
    page.locator('#scan-details-label').click()
    capture(page, 'overview', screenshots)

    page.locator('[data-view="explorer"]').click()
    expect(page.locator('#explorer-list [data-path=".agents/skills/release-check/SKILL.md"]')).to_be_visible()
    expect(page.locator('#explorer-count')).to_contain_text('10')
    capture(page, 'file-explorer', screenshots)
    page.locator('#explorer-list [data-path=".agents/skills/release-check/SKILL.md"]').click()
    expect(page.locator('#contract-expect')).to_have_value('On demand')
    page.locator('[data-action="add-contract"]').click()
    expect(page.locator('#contract-feedback')).to_contain_text('Added')
    page.locator('[data-action="add-contract"]').click()
    expect(page.locator('#contract-feedback')).to_contain_text('Already')
    page.locator('#workspace-nav [data-view="contracts"]').click()
    expect(page.locator('#contract-results')).to_contain_text('1 passed · 0 failed')
    with page.expect_download() as downloaded:
        page.locator('#contract-download').click()
    contract = json.loads(downloaded.value.path().read_text())
    assert contract == {'schema': 1, 'checks': [{'agent': 'codex', 'cwd': '.', 'path': '.agents/skills/release-check/SKILL.md', 'expect': 'On demand'}]}
    page.locator('[data-action="remove-contract"]').click()
    expect(page.locator('#contract-download')).to_be_disabled()
    page.locator('#contract-import').set_input_files({'name': 'contract.json', 'mimeType': 'application/json', 'buffer': json.dumps(contract).encode()})
    expect(page.locator('#contract-results')).to_contain_text('1 passed · 0 failed')
    page.locator('#contract-import').set_input_files({'name': 'invalid.json', 'mimeType': 'application/json', 'buffer': b'{}'})
    expect(page.locator('#contract-message')).to_contain_text('Could not import')
    expect(page.locator('#contract-results')).to_contain_text('1 passed · 0 failed')
    page.locator('#workspace-nav [data-view="explorer"]').click()
    page.locator('#search').fill('releases')
    expect(page.locator('#explorer-list [data-path]')).to_have_count(1)
    page.locator('#category').select_option('Skill')
    expect(page.locator('#explorer-list [data-path]')).to_have_count(0)
    page.locator('#category').select_option('Knowledge')
    page.locator('#explorer-list [data-path="docs/releases.md"]').click()

    panel = page.get_by_role('tabpanel', name='Preview')
    expect(panel.get_by_role('heading', name='Release checklist')).to_be_visible()
    expect(panel.get_by_role('columnheader', name='Command')).to_be_visible()
    expect(panel.locator('.hljs-keyword')).to_have_text('const')
    expect(panel.locator('.task-box').nth(0)).to_be_checked()
    capture(page, 'markdown-reader', screenshots)
    page.get_by_role('tab', name='Raw').click()
    assert page.locator('#reader-source').text_content() == GUIDE
    page.locator('#agent-switch input[value="Claude Code"]').check()
    expect(page.get_by_role('tab', name='Raw')).to_have_attribute('aria-selected', 'true')
    page.get_by_role('tab', name='Preview').click()
    panel.get_by_role('link', name='project instructions').click()
    expect(panel.get_by_role('heading', name='Working agreements')).to_be_focused()

    page.locator('#scenario > summary').click()
    page.locator('#scope').fill('packages/queue')
    page.locator('#scope').press('Tab')
    page.locator('[data-view="overview"]').click()
    expect(page.locator('#clarity')).to_contain_text('Claude Code · packages/queue')
    page.locator('#workspace-nav [data-view="contracts"]').click()
    page.locator('.contract-diagnostics summary').click()
    page.locator('#contracts [data-view="spectrum"]').click()
    expect(page.locator('#chain')).to_be_visible()
    expect(page.locator('#findings')).to_contain_text('Unresolved')
    assert page.url == url
    assert errors == [], errors
    assert requests == [url], requests
    page.context.close()


def exercise_untrusted_content(browser, parent):
    project = parent / 'Untrusted sample'
    filename = 'docs/<img id=filename-canary>.md' if os.name != 'nt' else 'docs/untrusted.md'
    source = """# Untrusted document

</ScRiPt><div id="markup-canary">inert</div><script type="text/plain">inert</script>
<img src="https://contextcanvas.invalid/raw.png">

![Diagram alternative](https://contextcanvas.invalid/image.png)

[Unsafe](javascript:void(0)) [Protocol relative](//contextcanvas.invalid/path)

[Safe external link](https://example.com/guide)
"""
    write_project(project, {filename: source})
    url = generate(project, parent / 'untrusted.html', 'cursor')
    page, requests, errors = open_offline(browser, url)
    expect(page.locator('#agent-switch input[value="Cursor rules"]')).to_be_checked()
    page.locator('[data-view="explorer"]').click()
    page.locator('#explorer-list [data-path]').click()
    panel = page.get_by_role('tabpanel', name='Preview')
    expect(panel).to_contain_text('Diagram alternative')
    expect(panel.locator('a[href]')).to_have_count(1)
    expect(panel.get_by_role('link', name='Safe external link')).to_have_attribute('rel', 'noopener noreferrer')
    expect(panel.locator('img, script')).to_have_count(0)
    expect(page.locator('#filename-canary, #markup-canary, script[type="text/plain"]')).to_have_count(0)
    page.get_by_role('tab', name='Raw').click()
    assert page.locator('#reader-source').text_content() == source
    assert page.url == url
    assert errors == [], errors
    assert requests == [url], requests
    page.context.close()


def exercise_empty_project(browser, parent):
    project = parent / 'Empty project'
    project.mkdir()
    url = generate(project, parent / 'empty.html')
    page, requests, errors = open_offline(browser, url)
    expect(page.locator('#clarity')).to_contain_text('0 recognized files')
    page.locator('[data-view="explorer"]').click()
    expect(page.locator('#empty-state')).to_be_visible()
    expect(page.get_by_role('button', name='Explore the synthetic demo')).to_have_count(0)
    expect(page.locator('#inspector')).to_contain_text('The scan found no supported context files to read.')
    assert errors == [], errors
    assert requests == [url], requests
    page.context.close()


def main():
    destination = os.environ.get('CONTEXTCANVAS_CLI_SCREENSHOTS')
    screenshots = Path(destination) if destination else None
    if screenshots:
        screenshots.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp_dir, sync_playwright() as playwright:
        parent = Path(temp_dir).resolve()
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        exercise_project(browser, parent, screenshots)
        exercise_untrusted_content(browser, parent)
        exercise_empty_project(browser, parent)
        browser.close()
    print('PASS: CLI-generated file:// reports, offline Overview, Explorer, agent and scope switching, Markdown preview and raw, hostile data, empty project, zero network requests')


if __name__ == '__main__':
    main()
