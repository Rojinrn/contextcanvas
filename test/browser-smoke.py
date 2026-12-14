"""Browser smoke test for the generated index.html (development only).

Scenarios run in order on one page, so the page-error and network-request
checks at the end cover every interaction. Each scenario ends by returning to
the synthetic sample so the next one starts from a known state.

Run: python test/browser-smoke.py   (see README "Browser validation")
"""
from playwright.sync_api import sync_playwright, expect
import json, tempfile, subprocess, os
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
tmp = tempfile.TemporaryDirectory()
tmp_dir = Path(tmp.name)


def write_snapshot(name, project, files):
    path = tmp_dir / name
    path.write_text(json.dumps({'schema': 1, 'project': project, 'files': files}))
    return path


def build_cli_fixture():
    """A small project with a dot-directory skill, hostile HTML and a symlink."""
    fixture = tmp_dir / 'fixture'
    (fixture / '.agents/skills/check').mkdir(parents=True)
    (fixture / 'docs').mkdir()
    (fixture / 'AGENTS.md').write_text('# Instructions')
    (fixture / 'CLAUDE.md').write_text('@AGENTS.md\n@docs/missing.md')
    (fixture / '.agents/skills/check/SKILL.md').write_text('---\nname: check\ndescription: Review changes\n---')
    (fixture / 'docs/notes.md').write_text('<script>throw Error("injected")</script>')
    (fixture / 'docs/external.md').symlink_to(fixture / 'AGENTS.md')
    return fixture


def scan_fixture(fixture):
    """CLI includes hidden files and skips the symlink."""
    snapshot = tmp_dir / 'snapshot.json'
    subprocess.run(['node', 'scan.mjs', str(fixture), str(snapshot)], check=True)
    snap = json.loads(snapshot.read_text())
    assert len(snap['files']) == 4 and snap['skipped'] == 1
    return snapshot


# Helpers for the B.2 markup.
def total(page):
    return page.locator('#filters label:has(input[value="all"]) .count')


def agent(page, name):
    """Agent rows beside the spectrum, or the compact switch when the rows are hidden (Table view, phones)."""
    target = page.locator(f'#agents input[value="{name}"]')
    if not target.is_visible():
        target = page.locator(f'#agent-switch input[value="{name}"]')
    target.check()


def probe(page, path):
    page.locator(f'#options [data-path="{path}"]').click()


def readout_name(page):
    return page.locator('#inspector-name')


def open_diagnostics(page):
    page.locator('#workspace-nav [data-view="contracts"]').click()
    if not page.locator('.contract-diagnostics').evaluate('(el) => el.open'):
        page.locator('.contract-diagnostics summary').click()
    page.locator('#contracts [data-view="spectrum"]').click()


def set_scope(page, value):
    if not page.locator('#scenario').evaluate('(el) => el.open'):
        page.locator('#scenario > summary').click()
    page.locator('#scope').fill(value)
    page.locator('#scope').press('Tab')


def open_app(page):
    if os.environ.get('CONTEXTCANVAS_TEST_SET_CONTENT') == '1':
        page.set_content(Path('index.html').read_text())  # Fallback; does not verify file:// navigation.
    else:
        page.goto((root / 'index.html').as_uri())
    expect(page.locator('#clarity')).to_be_visible()
    expect(page.locator('#bench')).to_be_hidden()
    open_diagnostics(page)
    page.wait_for_selector('#options .option')
    assert total(page).inner_text() == '11'
    # First use: the demo opens in src/ui on the file Codex skips, with the findings summary above the spectrum.
    assert page.locator('#scope').input_value() == 'src/ui'
    expect(readout_name(page)).to_have_text('AGENTS.md')
    expect(page.locator('#attention')).to_contain_text('Import points to a missing file')
    expect(page.locator('#attention')).to_contain_text('skipped')
    page.screenshot(path=str(tmp_dir / 'preview.png'), full_page=True)
    set_scope(page, '')


def scenario_agent_lens_and_relationships(page):
    agent(page, 'Claude Code')
    expect(page.locator('#summary')).to_contain_text('Claude Code')
    probe(page, 'docs/architecture.md')
    assert 'Imported from CLAUDE.md' in page.locator('#inspector').inner_text()
    assert 'Imported by' in page.locator('#inspector').inner_text()
    # Following a reference clears filters only when they hide the target, and shows missing targets as text.
    page.locator('#search').fill('architecture')
    page.locator('#inspector [data-context-path="CLAUDE.md"]').click()
    expect(readout_name(page)).to_have_text('CLAUDE.md')
    assert page.locator('#search').input_value() == ''
    assert 'Not in inventory' in page.locator('#inspector').inner_text()
    assert page.evaluate('document.activeElement.id') == 'inspector-name'
    page.locator('#inspector [data-context-path="docs/architecture.md"]').click()
    expect(readout_name(page)).to_have_text('architecture.md')
    # The Claude chain nests the import under the importing file, with the missing target beside it.
    tree = page.locator('#chain-track .tree')
    expect(tree.locator('li:has(> [data-context-path="CLAUDE.md"]) [data-context-path="docs/architecture.md"]')).to_have_count(1)
    expect(tree.locator('.chip.missing')).to_contain_text('docs/missing.md')


def scenario_explorer_search_and_scope(page):
    page.locator('[data-view="explorer"]').click()
    assert page.locator('#explorer-list .explorer-file').count() == 11
    expect(page.locator('#agent-switch')).to_be_visible()
    page.locator('#search').fill('architecture')
    assert page.locator('#explorer-list .explorer-file').count() == 1
    page.locator('#search').fill('')
    set_scope(page, 'src/ui')
    agent(page, 'Codex')
    expect(page.locator('#agents [data-agent="Codex"] .load')).to_have_text('2/11')
    # An invalid working directory is refused and the previous one is kept.
    set_scope(page, '../outside')
    expect(page.locator('#error')).to_have_text('Invalid working directory')
    assert page.locator('#scope').input_value() == 'src/ui'
    set_scope(page, 'src')
    expect(page.locator('#error')).to_have_text('')
    set_scope(page, 'src/ui')
    open_diagnostics(page)
    expect(page.locator('#agent-switch')).to_be_hidden()


def scenario_snapshot_escaping_and_audit(page, snapshot):
    page.locator('#snapshot').set_input_files(str(snapshot))
    expect(total(page)).to_have_text('4')
    probe(page, 'docs/notes.md')
    page.get_by_role('tab', name='Preview').click()
    expect(page.locator('#reader-preview')).to_have_text('<script>throw Error("injected")</script>')
    expect(page.locator('#reader-preview script')).to_have_count(0)
    page.get_by_role('tab', name='Raw').click()
    expect(page.locator('#reader-source')).to_be_visible()
    assert page.locator('#reader-source').text_content() == '<script>throw Error("injected")</script>'
    with page.expect_download() as dl:
        page.locator('#export').click()
    data = json.loads(Path(dl.value.path()).read_text())
    assert len(data['artifacts']) == 4 and 'injected' not in json.dumps(data)
    assert data['schema'] == 2 and all(list(w) == ['code', 'path'] for w in data['warnings'])
    # An audit export is not a snapshot; importing it is refused and the current inventory is kept.
    page.locator('#snapshot').set_input_files(dl.value.path())
    expect(page.locator('#error')).to_have_text('Invalid snapshot')
    expect(total(page)).to_have_text('4')


def scenario_folder_picker_and_reset(page, fixture):
    page.locator('#folder').set_input_files(str(fixture))
    expect(page.locator('#scan-note')).to_contain_text('Browser folder scan')
    assert int(total(page).inner_text()) >= 3
    page.locator('#demo').click()
    assert total(page).inner_text() == '11'


def scenario_duplicate_findings(page):
    duplicate = write_snapshot('duplicates.json', 'Duplicate fixture', [
        {'path': 'AGENTS.md', 'text': 'Shared guidance'},
        {'path': 'CLAUDE.md', 'text': 'Shared guidance'},
    ])
    page.locator('#snapshot').set_input_files(str(duplicate))
    expect(page.locator('#warnings')).to_contain_text('Identical instruction')
    expect(page.locator('#attention')).to_contain_text('Identical instruction files')
    page.locator('#search').fill('AGENTS')
    page.locator('#warnings [data-context-path="CLAUDE.md"]').click()
    expect(readout_name(page)).to_have_text('CLAUDE.md')
    assert page.locator('#search').input_value() == ''
    page.locator('#demo').click()


def scenario_doctor_starter_draft(page):
    empty = write_snapshot('empty.json', 'New workspace', [])
    page.locator('#snapshot').set_input_files(str(empty))
    expect(page.locator('#doctor')).to_contain_text('Optional starting point')
    expect(page.locator('#empty-state')).to_be_visible()
    expect(page.locator('#agent-switch')).to_be_visible()  # agents stay selectable without the spectrum rows
    expect(page.locator('#budget-content')).to_contain_text('In the chain 0 B')
    page.locator('#doctor .doctor-draft summary').click()
    with page.expect_download() as draft_dl:
        page.locator('#download-starter').click()
    assert draft_dl.value.suggested_filename == 'contextcanvas-AGENTS.starter.md'
    assert '[Add the actual build/test commands' in Path(draft_dl.value.path()).read_text()
    page.locator('#empty-state [data-action="demo"]').click()
    expect(page.locator('#doctor')).to_contain_text('Existing guidance')
    assert not page.locator('#download-starter').count()


def scenario_codex_budget(page):
    budget = write_snapshot('budget.json', 'Budget fixture', [
        {'path': 'AGENTS.md', 'text': 'x' * 900},
        {'path': 'src/AGENTS.md', 'text': 'y' * 500},
    ])
    page.locator('#snapshot').set_input_files(str(budget))
    expect(total(page)).to_have_text('2')
    agent(page, 'Codex')
    set_scope(page, 'src')
    page.locator('#budget-limit').fill('1')
    page.locator('#budget-limit').press('Tab')
    expect(page.locator('#budget-content')).to_contain_text('Cut off 376 B')
    expect(page.locator('#budget-content')).to_contain_text('linear scale')
    expect(page.locator('#chain-track .chip.partial')).to_contain_text('124 B of 500 B read')
    page.locator('#chain-track [data-context-path="src/AGENTS.md"]').click()
    expect(page.locator('#inspector .path')).to_have_text('src/')
    expect(readout_name(page)).to_have_text('AGENTS.md')
    expect(page.locator('#inspector')).to_contain_text('Partly within the assumed 1 KiB limit')
    # A zero limit is accepted: everything is cut off, nothing divides by zero.
    page.locator('#budget-limit').fill('0')
    page.locator('#budget-limit').press('Tab')
    expect(page.locator('#budget-content')).to_contain_text('Cut off 1,400 B')
    expect(page.locator('#budget-content')).to_contain_text('Limit 0 B: no instruction bytes fit')
    assert 'no limit' not in page.locator('#budget-content').inner_text()
    html = page.locator('#chain').inner_html()
    assert 'NaN' not in html and 'Infinity' not in html
    # Out-of-range limits are refused.
    page.locator('#budget-limit').fill('2000')
    page.locator('#budget-limit').press('Tab')
    expect(page.locator('#error')).to_contain_text('whole number between 0 and 1024')
    # The Codex limit control is hidden for agents without a modeled limit.
    agent(page, 'Claude Code')
    expect(page.locator('#budget-controls')).to_be_hidden()
    agent(page, 'Codex')
    page.locator('#budget-limit').fill('32')
    page.locator('#budget-limit').press('Tab')
    page.locator('#demo').click()


def scenario_status_legend(page):
    """Status meanings are shown once in a legend and stay consistent in the readout and explorer."""
    legend = page.locator('#legend dt')
    expect(legend).to_have_count(6)
    assert legend.all_inner_texts() == ['Expected', 'Conditional', 'On demand', 'Not auto-loaded', 'Skipped', 'Unknown']
    set_scope(page, '')
    agent(page, 'Codex')
    probe(page, 'docs/product.md')
    meaning = page.locator('#legend dt:has-text("Not auto-loaded") + dd').inner_text()
    now = page.locator('#inspector .verdict.now')
    expect(now.locator('.status')).to_have_text('Not auto-loaded')
    assert now.locator('.status').get_attribute('title') == meaning
    # Skills keep On demand.
    probe(page, '.agents/skills/release/SKILL.md')
    expect(page.locator('#inspector .status-help')).to_have_text(page.locator('#legend dt:has-text("On demand") + dd').inner_text())
    # The explorer presents the same modeled result in plain language.
    page.locator('[data-view="explorer"]').click()
    item = page.locator('#explorer-list [data-path="docs/product.md"]')
    expect(item.locator('.activation-status')).to_have_text('Not automatically loaded')
    expect(page.locator('#legend')).to_be_hidden()
    open_diagnostics(page)
    page.locator('#demo').click()


def scenario_keyboard_focus(page):
    """Keyboard use re-renders regions; focus must stay on the equivalent control, not fall back to <body>."""
    def focused():
        return page.evaluate('document.activeElement.id || document.activeElement.dataset.path || document.activeElement.value || document.activeElement.tagName')
    set_scope(page, '')
    page.locator('#agents input[value="Codex"]').focus()
    page.keyboard.press('ArrowDown')
    assert focused() == 'Claude Code', focused()
    expect(page.locator('#summary')).to_contain_text('Claude Code')
    # The spectrum is one listbox: arrows move the probe, up and down change the agent, Enter goes to the readout.
    page.locator('#options').focus()
    page.keyboard.press('Home')
    expect(readout_name(page)).to_have_text('AGENTS.md')
    page.keyboard.press('ArrowRight')
    expect(readout_name(page)).to_have_text('CLAUDE.md')
    assert focused() == 'options', focused()
    assert page.locator('#options').get_attribute('aria-activedescendant') == page.locator('#options [aria-selected="true"]').get_attribute('id')
    page.keyboard.press('ArrowDown')
    expect(page.locator('#summary')).to_contain_text('Cursor rules')
    expect(page.locator('#announce')).to_contain_text('Cursor rules selected')
    page.keyboard.press('End')
    page.keyboard.press('Enter')
    assert focused() == 'inspector-name', focused()
    page.locator('[data-view="explorer"]').click()
    items = page.locator('#explorer-list .explorer-file')
    current = page.locator('#explorer-list [aria-current="true"]')
    original = current.get_attribute('data-path')
    current.focus()
    page.keyboard.press('Home')
    expect(items.first).to_be_focused()
    expect(current).to_have_attribute('data-path', original)
    page.keyboard.press('ArrowDown')
    expect(items.nth(1)).to_be_focused()
    page.keyboard.press('ArrowDown')
    assert focused() == 'README.md', focused()
    page.keyboard.press('Enter')
    assert focused() == 'README.md', focused()
    expect(readout_name(page)).to_have_text('README.md')
    expect(current).to_have_attribute('data-path', 'README.md')
    expect(page.locator('#explorer-list [tabindex="0"]')).to_have_count(1)
    open_diagnostics(page)
    page.locator('#demo').click()


def scenario_mobile(page):
    page.set_viewport_size({'width': 390, 'height': 844})
    expect(page.locator('#list .row').first).to_be_visible()
    # Tapping a file opens its readout directly under the row and moves focus to it.
    page.locator('#list .row[data-path="CLAUDE.md"]').click()
    assert page.evaluate('document.querySelector(\'#list .row[data-path="CLAUDE.md"]\').nextElementSibling.id') == 'inspector'
    assert page.evaluate('document.activeElement.id') == 'inspector-name'
    box = page.locator('#inspector-name').bounding_box()
    assert 0 <= box['y'] < 844, box
    assert page.locator('#list .row[data-path="CLAUDE.md"]').get_attribute('aria-expanded') == 'true'
    # Agent switch on phones.
    page.locator('#agent-switch label:has(input[value="Cursor rules"])').click()
    expect(page.locator('#summary')).to_contain_text('Cursor rules')
    # Touch targets of at least 44 CSS pixels high for the main controls.
    small = page.evaluate('''[...document.querySelectorAll('.actions .button, .actions .file-button, #agent-switch label, #list .row, #list .group-head, #filters label')]
        .filter(e => e.offsetParent).map(e => [e.id || e.dataset.path || e.textContent.trim().slice(0, 20), e.getBoundingClientRect().height])
        .filter(([, h]) => h < 44)''')
    assert not small, small
    page.screenshot(path=str(tmp_dir / 'mobile.png'), full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Back to desktop: the readout returns beside the spectrum.
    page.set_viewport_size({'width': 1440, 'height': 1000})
    expect(page.locator('#bench > #inspector')).to_have_count(1)
    expect(page.locator('#options .option').first).to_be_visible()


def scenario_explorer_activation(page):
    hostile_name = 'docs/"><img src=x onerror=alert(1)>.md'
    hostile_reason = '<svg onload=alert(1)>'
    files = [
        {'path': 'AGENTS.md', 'text': '# Team notes'},
        {'path': 'CLAUDE.md', 'text': '@docs/guide.md'},
        {'path': 'src/ui/AGENTS.md', 'text': '# UI instructions'},
        {'path': 'src/ui/AGENTS.override.md', 'text': '# Priority instructions'},
        {'path': 'services/AGENTS.md', 'text': '# Service instructions'},
        {'path': 'services/AGENTS.override.md', 'text': ' '},
        {'path': '.agents/skills/release/SKILL.md', 'text': '---\nname: release\ndescription: Check the release.\n---'},
        {'path': '.claude/rules/paths.md', 'text': '---\n"paths": src/**\n---'},
        {'path': '.cursor/rules/UI.mdc', 'text': '---\ndescription: ' + hostile_reason + '\n---\nGuide'},
        {'path': 'docs/guide.md', 'text': '# Guide'},
        {'path': hostile_name, 'text': '# Safe title'},
    ]
    snapshot = write_snapshot('explorer.json', 'Explorer fixture', files)
    page.locator('#snapshot').set_input_files(str(snapshot))
    page.locator('[data-view="explorer"]').click()
    agent(page, 'Codex')
    set_scope(page, 'src/ui')
    heading = page.locator('#spectrum-title')
    expect(heading).to_have_text('How Codex uses your files')
    expect(page.locator('.explorer-note')).to_contain_text('Static estimates')
    items = page.locator('#explorer-list')
    expect(items.get_by_role('button')).to_have_count(len(files))

    def row(path):
        return items.locator(f'[data-path={json.dumps(path, ensure_ascii=False)}]')

    def activation(path, label, icon, reason):
        status = row(path).locator('.activation-status')
        expect(status).to_have_text(label)
        expect(status.locator('use')).to_have_attribute('href', '#icon-' + icon)
        expect(row(path).locator('.explorer-reason')).to_contain_text(reason)

    activation('AGENTS.md', 'Expected to load', 'circle-check', 'current directory chain')
    activation('services/AGENTS.md', 'Depends on conditions', 'git-branch', 'outside Codex')
    activation('CLAUDE.md', 'Not automatically loaded', 'circle-minus', 'intended for Claude Code')
    activation('.agents/skills/release/SKILL.md', 'Available on demand', 'zap', 'activated when relevant')
    activation('src/ui/AGENTS.md', 'Overridden', 'skip-forward', 'takes priority in this directory')
    expect(row('AGENTS.md')).to_have_accessible_name('AGENTS.md Project root')
    expect(row('src/ui/AGENTS.md')).to_have_accessible_name('AGENTS.md src/ui')
    expect(row('docs/guide.md').locator('.explorer-path')).to_have_count(0)
    row('src/ui/AGENTS.md').click()
    expect(row('src/ui/AGENTS.md')).to_have_attribute('aria-current', 'true')
    expect(page.locator('#inspector .reader-activation')).to_contain_text('Overridden')
    analysis = page.locator('#inspector .reader-analysis')
    expect(analysis.locator('.reason').first).to_be_hidden()
    analysis.locator('summary').first.click()
    expect(analysis.locator('.reason').first).to_contain_text('exists here and takes precedence')
    expect(analysis.locator('.reason').first).to_be_visible()

    set_scope(page, 'services')
    activation('services/AGENTS.override.md', 'Empty file', 'skip-forward', 'empty override still takes priority')
    activation('src/ui/AGENTS.md', 'Depends on conditions', 'git-branch', 'outside Codex')
    agent(page, 'Claude Code')
    expect(heading).to_have_text('How Claude Code uses your files')
    activation('.claude/rules/paths.md', 'Uncertain', 'circle-question-mark', 'path scope unclear')
    activation('docs/guide.md', 'Expected to load', 'circle-check', 'Imported by CLAUDE.md')

    page.locator('#filters input[value="loaded"]').check()
    expect(items.get_by_role('button')).to_have_count(2)
    page.locator('#search').fill('Guide')
    expect(items.get_by_role('button')).to_have_count(1)
    page.locator('#search').fill('missing')
    expect(page.locator('#no-match')).to_be_visible()
    page.locator('#no-match').get_by_role('button', name='Show all files').click()
    expect(items.get_by_role('button')).to_have_count(len(files))

    agent(page, 'Cursor rules')
    expect(heading).to_have_text('How Cursor uses your files')
    activation('.cursor/rules/UI.mdc', 'Uncertain', 'circle-question-mark', hostile_reason)
    row('.cursor/rules/UI.mdc').click()
    expect(page.locator('#inspector .reader-reason')).to_contain_text(hostile_reason)
    expect(row(hostile_name).locator('.explorer-name')).to_have_text(hostile_name.removeprefix('docs/'))
    expect(page.locator('#bench img, #bench [onload], #bench [onerror]')).to_have_count(0)
    page.emulate_media(color_scheme='dark')
    expect(items).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.emulate_media(color_scheme='light')
    open_diagnostics(page)
    page.locator('#demo').click()


def scenario_markdown_reader(page):
    source = "\r\n".join([
        "", "# Local reader", "", "> A local document.", "", "## Details", "",
        "- [x] Review", "  - [ ] Follow up", "",
        "| Workflow | Owner | Status | Notes | Stage | Updated |",
        "| :--- | :--- | :--- | :--- | :--- | :--- |",
        "| Review | Maintainers | Ready | Wider than a small phone | Draft | Today |",
        "", "~~~js", 'const message = "<img src=x>"; // ' + 'x' * 110, "~~~", "",
        "[Jump to details](#details) and [linked file](other.md#linked-heading).",
        "[External docs](https://example.com/guide)",
        "", "<script>document.title = 'changed'</script>",
        '<img src="https://example.com/raw.png">', "",
        "![Image alternative](https://example.com/image.png)",
        "[Unsafe](jav&#x61;script:alert(1))",
        "[Protocol relative](//example.com/test)", "",
    ])
    snapshot = write_snapshot('markdown.json', 'Markdown fixture', [
        {'path': 'docs/reader.md', 'text': source},
        {'path': 'docs/other.md', 'text': '# Linked heading'},
        {'path': '.cursor/rules/blank.mdc', 'text': ''},
    ])
    page.locator('#snapshot').set_input_files(str(snapshot))
    page.locator('[data-view="explorer"]').click()
    page.locator('#explorer-list [data-path="docs/reader.md"]').click()
    tablist = page.get_by_role('tablist', name='File content')
    preview = tablist.get_by_role('tab', name='Preview')
    raw = tablist.get_by_role('tab', name='Raw')
    panel = page.get_by_role('tabpanel', name='Preview')
    expect(preview).to_have_attribute('aria-selected', 'true')
    expect(page.locator('.reader-analysis')).not_to_have_attribute('open', '')
    expect(panel.get_by_role('heading', name='Local reader')).to_be_visible()
    expect(panel.get_by_role('columnheader', name='Status')).to_be_visible()
    expect(panel.get_by_role('cell', name='Ready')).to_be_visible()
    expect(panel.locator('.hljs-keyword')).to_have_text('const')
    expect(panel.locator('.task-box').nth(0)).to_be_checked()
    expect(panel.locator('.task-box').nth(1)).to_be_disabled()
    expect(panel.locator('.task-box').nth(1)).not_to_be_checked()
    expect(panel.locator('script, img, iframe, svg, [onerror]')).to_have_count(0)
    expect(panel.locator('a[href]')).to_have_count(3)
    expect(panel).to_contain_text('Image alternative')
    external = panel.get_by_role('link', name='External docs')
    expect(external).to_have_attribute('target', '_blank')
    expect(external).to_have_attribute('rel', 'noopener noreferrer')

    raw.click()
    expect(raw).to_have_attribute('aria-selected', 'true')
    expect(preview).to_have_attribute('tabindex', '-1')
    expect(panel).to_be_hidden()
    assert page.locator('#reader-source').text_content() == source
    page.locator('#agent-switch input[value="Claude Code"]').check()
    expect(raw).to_have_attribute('aria-selected', 'true')
    raw.focus()
    raw.press('Home')
    expect(preview).to_be_focused()
    expect(panel).to_be_visible()
    preview.press('ArrowRight')
    expect(raw).to_be_focused()
    raw.press('ArrowRight')
    expect(preview).to_be_focused()

    panel.get_by_role('link', name='Jump to details').click()
    expect(panel.get_by_role('heading', name='Details')).to_be_focused()
    panel.get_by_role('link', name='linked file').click()
    expect(readout_name(page)).to_have_text('other.md')
    expect(panel.get_by_role('heading', name='Linked heading')).to_be_focused()
    assert page.evaluate('location.hash') == ''

    page.locator('#explorer-list [data-path=".cursor/rules/blank.mdc"]').click()
    expect(panel).to_contain_text('This file is empty.')
    raw.click()
    assert page.locator('#reader-source').text_content() == ''
    page.locator('#explorer-list [data-path="docs/reader.md"]').click()
    expect(preview).to_have_attribute('aria-selected', 'true')
    for width in (1440, 1024, 820, 390, 320):
        page.set_viewport_size({'width': width, 'height': 850})
        expect(page.locator('#bench > #inspector')).to_be_visible()
        if width < 900:
            expect(page.locator('#explorer-list')).to_be_hidden()
            expect(page.get_by_role('button', name='Files', exact=True)).to_be_visible()
        expect(panel.get_by_role('table')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        if width >= 901:
            rail = page.locator('.instrument').bounding_box()
            reader = page.locator('#inspector').bounding_box()
            assert abs(rail['y'] - reader['y']) <= 1 and reader['width'] > 1.8 * rail['width'], (width, rail, reader)
        if width <= 390:
            for selector in ('.reader-table', '.reader-code pre'):
                region = panel.locator(selector)
                assert region.evaluate('(el) => el.scrollWidth > el.clientWidth'), (width, selector)
            raw.click()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
            preview.click()
    page.set_viewport_size({'width': 1440, 'height': 1000})
    open_diagnostics(page)
    page.locator('#demo').click()


def scenario_workspace_header(page):
    """The same controls reflow and stay keyboard-operable in the compact layout."""
    page.set_viewport_size({'width': 1920, 'height': 850})
    page.locator('[data-view="explorer"]').click()
    agent(page, 'Codex')
    nav = page.locator('#workspace-nav')
    switch = page.locator('#agent-switch')
    expect(nav.get_by_role('button', name='File explorer')).to_have_attribute('aria-pressed', 'true')
    if page.locator('#scenario').evaluate('(el) => el.open'):
        page.locator('#scenario > summary').click()
    expect(page.locator('#scope')).to_be_hidden()
    page.locator('#scenario > summary').click()
    expect(page.locator('.premise')).to_contain_text('Static predictions')
    navigation = nav.bounding_box()
    agents = switch.bounding_box()
    files = page.locator('.instrument').bounding_box()
    assert abs(navigation['x'] - files['x']) <= 1
    assert abs(navigation['y'] + navigation['height'] / 2 - agents['y'] - agents['height'] / 2) <= 1

    switch.get_by_role('radio', name='Codex').focus()
    page.keyboard.press('ArrowRight')
    expect(switch.get_by_role('radio', name='Claude Code')).to_be_focused()
    expect(switch.get_by_role('radio', name='Claude Code')).to_be_checked()
    expect(page.locator('#spectrum-title')).to_have_text('How Claude Code uses your files')

    for width in (1024, 820, 390, 320):
        page.set_viewport_size({'width': width, 'height': 820})
        for selector in ('#folder', '#snapshot', '#demo', '#export', '#scope', '#claude-mode', '#workspace-nav', '#agent-switch'):
            expect(page.locator(selector)).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width

    page.evaluate("window.scrollBy(0, document.getElementById('agent-switch').getBoundingClientRect().top + 80)")
    expect(switch).to_be_in_viewport(ratio=1)
    assert abs(switch.bounding_box()['y']) <= 1
    page.set_viewport_size({'width': 1440, 'height': 1000})
    page.evaluate('window.scrollTo(0, 0)')


def scenario_no_url_state(page):
    """Nothing about the project is written to the address bar."""
    assert page.evaluate('location.search + location.hash') == ''


def main():
    fixture = build_cli_fixture()
    snapshot = scan_fixture(fixture)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        errors, requests = [], []
        page.on('pageerror', lambda x: errors.append(str(x)))
        page.on('request', lambda r: requests.append(r.url))

        open_app(page)
        scenario_agent_lens_and_relationships(page)
        scenario_explorer_search_and_scope(page)
        scenario_snapshot_escaping_and_audit(page, snapshot)
        scenario_folder_picker_and_reset(page, fixture)
        scenario_duplicate_findings(page)
        scenario_doctor_starter_draft(page)
        scenario_codex_budget(page)
        scenario_status_legend(page)
        scenario_keyboard_focus(page)
        scenario_mobile(page)
        scenario_explorer_activation(page)
        scenario_markdown_reader(page)
        scenario_workspace_header(page)
        scenario_no_url_state(page)

        # Checked across every scenario above.
        assert not errors, errors
        assert not [x for x in requests if x.startswith(('http://', 'https://'))], requests
        browser.close()
    print('PASS: CLI hidden files and symlink exclusion; browser demo first view, agent lens, evidence, import chain, Explorer file list, search, scope, snapshot, escaped content, audit download, folder picker, reset, duplicate findings, doctor draft, budget and zero limit, status legend, keyboard listbox and focus, phone readout and touch targets, Markdown tables and code, Preview/Raw keyboard and pointer, safe offline links, responsive reader, Explorer statuses and explanations, responsive workspace header, keyboard agent selection and sticky phone controls, no URL state or network requests')


if __name__ == '__main__':
    main()
