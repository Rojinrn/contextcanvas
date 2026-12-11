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


def open_app(page):
    if os.environ.get('CONTEXTCANVAS_TEST_SET_CONTENT') == '1':
        page.set_content(Path('index.html').read_text())  # Fallback; does not verify file:// navigation.
    else:
        page.goto((root / 'index.html').as_uri())
    page.wait_for_selector('.node')
    assert page.locator('#total').inner_text() == '11'
    page.screenshot(path=str(tmp_dir / 'preview.png'), full_page=True)


def scenario_agent_lens_and_relationships(page):
    page.get_by_role('button', name='Claude Code').click()
    assert page.locator('#map-title').inner_text() == 'Claude Code'
    page.locator('#map [data-path="docs/architecture.md"]').click()
    assert 'Imported from CLAUDE.md' in page.locator('#inspector').inner_text()
    assert 'Incoming' in page.locator('#inspector').inner_text()
    # Following a reference clears filters and shows missing targets as text.
    page.locator('#search').fill('architecture')
    page.locator('#inspector [data-context-path="CLAUDE.md"]').click()
    assert page.locator('#inspector h2').inner_text() == 'CLAUDE.md'
    assert page.locator('#search').input_value() == ''
    assert 'Not in inventory' in page.locator('#inspector').inner_text()
    page.locator('#inspector [data-context-path="docs/architecture.md"]').click()
    assert page.locator('#inspector h2').inner_text() == 'architecture.md'


def scenario_matrix_search_and_scope(page):
    page.locator('[data-view="matrix"]').click()
    assert page.locator('#matrix tr').count() == 11
    page.locator('#search').fill('architecture')
    assert page.locator('#matrix tr').count() == 1
    page.locator('#search').fill('')
    page.locator('#scope').fill('src/ui')
    page.locator('#scope').press('Tab')
    page.get_by_role('button', name='Codex').click()
    assert page.locator('#expected').inner_text() == '2'


def scenario_snapshot_escaping_and_audit(page, snapshot):
    page.locator('#snapshot').set_input_files(str(snapshot))
    expect(page.locator('#total')).to_have_text('4')
    page.locator('[data-view="map"]').click()
    page.locator('#map [data-path="docs/notes.md"]').click()
    assert '<script>' in page.locator('#inspector pre').inner_text()
    assert not page.locator('#inspector script').count()
    with page.expect_download() as dl:
        page.locator('#export').click()
    data = json.loads(Path(dl.value.path()).read_text())
    assert len(data['artifacts']) == 4 and 'injected' not in json.dumps(data)
    assert data['schema'] == 2 and all(list(w) == ['code', 'path'] for w in data['warnings'])
    # An audit export is not a snapshot; importing it is refused and the current inventory is kept.
    page.locator('#snapshot').set_input_files(dl.value.path())
    expect(page.locator('#error')).to_have_text('Invalid snapshot')
    expect(page.locator('#total')).to_have_text('4')


def scenario_folder_picker_and_reset(page, fixture):
    page.locator('#folder').set_input_files(str(fixture))
    expect(page.locator('#scan-note')).to_contain_text('Browser folder scan')
    assert int(page.locator('#total').inner_text()) >= 3
    page.locator('#demo').click()
    assert page.locator('#total').inner_text() == '11'


def scenario_duplicate_findings(page):
    duplicate = write_snapshot('duplicates.json', 'Duplicate fixture', [
        {'path': 'AGENTS.md', 'text': 'Shared guidance'},
        {'path': 'CLAUDE.md', 'text': 'Shared guidance'},
    ])
    page.locator('#snapshot').set_input_files(str(duplicate))
    expect(page.locator('#warnings')).to_contain_text('Identical instructions')
    page.locator('#search').fill('AGENTS')
    page.locator('#warnings [data-context-path="CLAUDE.md"]').click()
    expect(page.locator('#inspector h2')).to_have_text('CLAUDE.md')
    assert page.locator('#search').input_value() == ''
    page.locator('#demo').click()


def scenario_doctor_starter_draft(page):
    empty = write_snapshot('empty.json', 'New workspace', [])
    page.locator('#snapshot').set_input_files(str(empty))
    expect(page.locator('#doctor')).to_contain_text('Optional starting point')
    page.locator('#doctor summary').click()
    with page.expect_download() as draft_dl:
        page.locator('#download-starter').click()
    assert draft_dl.value.suggested_filename == 'contextcanvas-AGENTS.starter.md'
    assert '[Add the actual build/test commands' in Path(draft_dl.value.path()).read_text()
    page.locator('#demo').click()
    expect(page.locator('#doctor')).to_contain_text('Existing guidance')
    assert not page.locator('#download-starter').count()


def scenario_codex_budget(page):
    budget = write_snapshot('budget.json', 'Budget fixture', [
        {'path': 'AGENTS.md', 'text': 'x' * 900},
        {'path': 'src/AGENTS.md', 'text': 'y' * 500},
    ])
    page.locator('#snapshot').set_input_files(str(budget))
    expect(page.locator('#total')).to_have_text('2')
    page.get_by_role('button', name='Codex').click()
    page.locator('#scope').fill('src')
    page.locator('#scope').press('Tab')
    page.locator('#budget-limit').fill('1')
    page.locator('#budget-limit').press('Tab')
    expect(page.locator('#budget-content')).to_contain_text('376 B beyond')
    expect(page.locator('#budget-content')).to_contain_text('Partially fits')
    page.locator('#budget-content [data-context-path="src/AGENTS.md"]').first.click()
    expect(page.locator('#inspector .path')).to_have_text('src/AGENTS.md')
    # The Codex limit control is hidden for agents without a modeled limit.
    page.get_by_role('button', name='Claude Code').click()
    expect(page.locator('#budget-controls')).to_be_hidden()
    page.get_by_role('button', name='Codex').click()
    page.locator('#budget-limit').fill('32')
    page.locator('#budget-limit').press('Tab')
    page.locator('#demo').click()


def scenario_status_legend(page):
    """Status meanings are shown once in a legend and stay consistent in badges and the inspector."""
    legend = page.locator('#legend dt')
    expect(legend).to_have_count(6)
    assert legend.all_inner_texts() == ['Expected', 'Conditional', 'On demand', 'Not auto-loaded', 'Skipped', 'Unknown']
    page.get_by_role('button', name='Codex').click()
    not_loaded = page.locator('#map .group-head .not-auto-loaded')
    expect(not_loaded).to_have_count(1)
    page.locator('#map [data-path="docs/product.md"]').click()
    meaning = page.locator('#legend dt:has-text("Not auto-loaded") + dd').inner_text()
    expect(page.locator('#inspector .status-help')).to_have_text(meaning)
    assert not_loaded.get_attribute('title') == meaning
    # Skills keep On demand.
    page.locator('#map [data-path=".agents/skills/release/SKILL.md"]').click()
    expect(page.locator('#inspector .status-help')).to_have_text(page.locator('#legend dt:has-text("On demand") + dd').inner_text())
    page.locator('#demo').click()


def scenario_keyboard_focus(page):
    """Keyboard activation re-renders the view; focus must stay on the equivalent control, not fall back to <body>."""
    def focused():
        return page.evaluate('(document.activeElement.dataset.agent||document.activeElement.dataset.path||document.activeElement.tagName)')
    page.locator('#agents [data-agent="Claude Code"]').focus()
    page.keyboard.press('Enter')
    assert focused() == 'Claude Code', focused()
    page.locator('#map [data-path="CLAUDE.md"]').focus()
    page.keyboard.press('Enter')
    assert focused() == 'CLAUDE.md', focused()
    expect(page.locator('#inspector h2')).to_have_text('CLAUDE.md')
    page.locator('[data-view="matrix"]').click()
    page.locator('#matrix [data-path="README.md"]').focus()
    page.keyboard.press('Enter')
    assert focused() == 'README.md', focused()
    page.locator('[data-view="map"]').click()
    page.get_by_role('button', name='Codex').click()


def scenario_mobile_width(page):
    page.set_viewport_size({'width': 390, 'height': 844})
    page.screenshot(path=str(tmp_dir / 'mobile.png'), full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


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
        scenario_matrix_search_and_scope(page)
        scenario_snapshot_escaping_and_audit(page, snapshot)
        scenario_folder_picker_and_reset(page, fixture)
        scenario_duplicate_findings(page)
        scenario_doctor_starter_draft(page)
        scenario_codex_budget(page)
        scenario_status_legend(page)
        scenario_keyboard_focus(page)
        scenario_mobile_width(page)

        # Checked across every scenario above.
        assert not errors, errors
        assert not [x for x in requests if x.startswith(('http://', 'https://'))], requests
        browser.close()
    print('PASS: CLI hidden files and symlink exclusion; browser demo, agent lens, evidence, matrix, search, scope, snapshot, escaped content, audit download, folder picker, reset, duplicate findings, doctor draft, budget scenario, status legend, keyboard focus, no network requests throughout, mobile width')


if __name__ == '__main__':
    main()
