"""Production browser test for the B.2 UI at 11, 100 and 500 files (development only).

Covers what the smoke test does not: real folder and snapshot imports at scale, timings for
analysis, rendering and probe moves measured separately, spectrum readability, long paths,
label collisions, Claude modes, phones at scale, empty and zero-budget states, downloads,
hostile file names and content, fallback fonts, dark mode, reduced motion and overflow.

Timings are measured in the page with the User Timing marks the app records (cc:analyze,
cc:render, cc:probe) and printed. The limits asserted here are loose regression guards for
slow CI machines, not performance claims.

Run: python test/browser-production.py   (set CONTEXTCANVAS_PERF_OUT=file.json to keep the numbers)
"""
from playwright.sync_api import sync_playwright, expect
import json, os, statistics, subprocess, sys, tempfile, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from synthetic_inventory import monorepo, write_snapshot, write_folder, DEEP_SCOPE, WEB_SCOPE  # noqa: E402

root = Path(__file__).resolve().parents[1]
tmp = tempfile.TemporaryDirectory()
tmp_dir = Path(tmp.name)
results = {}

ALL = '#filters label:has(input[value="all"]) .count'
WIDTHS = [320, 390, 600, 719, 720, 820, 1024, 1099, 1100, 1280, 1440]


def median(values):
    return round(statistics.median(values), 2)


def page_for(browser, overview=False, **options):
    page = browser.new_page(accept_downloads=True, **options)
    page.errors, page.requests, page.dialogs = [], [], []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and page.errors.append(m.text))
    page.on('request', lambda r: page.requests.append(r.url))
    page.on('dialog', lambda d: (page.dialogs.append(d.message), d.dismiss()))
    page.goto((root / 'index.html').as_uri())
    expect(page.locator('#clarity')).to_be_visible()
    if not overview:
        open_diagnostics(page)
        page.wait_for_selector('#inspector-name')
    page.start_url = page.url
    return page


def clean_exit(page):
    """No errors, dialogs, network requests or URL changes over the page's whole life."""
    assert not page.errors, page.errors
    assert not page.dialogs, page.dialogs
    assert all(u.startswith(('file:', 'data:', 'blob:')) for u in page.requests), [u for u in page.requests if not u.startswith(('file:', 'data:', 'blob:'))]
    assert page.url == page.start_url, page.url
    page.close()


def open_diagnostics(page):
    page.locator('#workspace-nav [data-view="contracts"]').click()
    page.locator('.contract-diagnostics summary').click() if not page.locator('.contract-diagnostics').evaluate('(el) => el.open') else None
    page.locator('#contracts [data-view="spectrum"]').click()


def set_scope(page, value):
    if not page.locator('#scenario').evaluate('(el) => el.open'):
        page.locator('#scenario > summary').click()
    page.locator('#scope').fill(value)
    page.locator('#scope').press('Tab')


def import_snapshot(page, path, count):
    started = time.perf_counter()
    page.locator('#snapshot').set_input_files(str(path))
    expect(page.locator(ALL)).to_have_text(str(count))
    return round((time.perf_counter() - started) * 1000)


def timings(page, rounds=9):
    """Analysis, render and probe durations from the app's own User Timing measures."""
    return page.evaluate('''([rounds, deep]) => {
        const read = name => performance.getEntriesByName(name, 'measure').at(-1).duration;
        const out = {analyze: [], renderAfterAnalyze: [], renderAgent: [], probe: [], interaction: []};
        const scope = document.getElementById('scope');
        const before = scope.value;
        for (let i = 0; i < rounds; i++) {
            scope.value = i % 2 ? '' : deep;
            const t = performance.now();
            scope.dispatchEvent(new Event('change', {bubbles: true}));
            document.body.offsetHeight;  // include style and layout in the interaction time
            out.interaction.push(performance.now() - t);
            out.analyze.push(read('cc:analyze'));
            out.renderAfterAnalyze.push(read('cc:render'));
        }
        scope.value = before;
        scope.dispatchEvent(new Event('change', {bubbles: true}));
        const agents = [...document.querySelectorAll('#agents input')];
        for (let i = 0; i < rounds; i++) {
            agents[(i + 1) % agents.length].click();
            out.renderAgent.push(read('cc:render'));
        }
        agents[0].click();
        const options = document.getElementById('options');
        for (let i = 0; i < rounds * 2; i++) {
            options.dispatchEvent(new KeyboardEvent('keydown', {key: i % 4 === 3 ? 'ArrowLeft' : 'ArrowRight', bubbles: true}));
            out.probe.push(read('cc:probe'));
        }
        return out;
    }''', [rounds, DEEP_SCOPE])


def check_spectrum(page, count):
    """Readable at any size: pitch never below 24 px, only the window in the DOM, no text collisions."""
    info = page.evaluate('''() => {
        const rect = e => e.getBoundingClientRect();
        const overlap = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        const options = [...document.querySelectorAll('#options .option')];
        const bands = [...document.querySelectorAll('#bands .band:not(.narrow):not(.callout)')].filter(b => b.textContent.trim());
        const callout = document.querySelector('#bands .callout');
        const labels = [...document.querySelectorAll('#labels .label')];
        const pairs = list => { const hits = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (overlap(rect(list[i]), rect(list[j]))) hits.push([list[i].textContent, list[j].textContent]); return hits; };
        const field = rect(document.getElementById('field'));
        return {
            options: options.length,
            minWidth: Math.min(...options.map(o => rect(o).width)),
            bandCollisions: pairs(bands),
            bandClipped: bands.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent),
            calloutCovers: callout ? bands.filter(b => overlap(rect(b), rect(callout))).map(b => b.textContent) : [],
            calloutInside: !callout || (rect(callout).left >= field.left - 1 && rect(callout).right <= field.right + 1),
            labelCollisions: pairs(labels),
            overview: !document.getElementById('overview').hidden,
            range: document.getElementById('overview-range').textContent,
            elements: document.querySelectorAll('*').length
        };
    }''')
    assert info['minWidth'] >= 24, info
    assert info['options'] <= count
    assert not info['bandCollisions'], info['bandCollisions']
    assert not info['bandClipped'], info['bandClipped']
    assert info['calloutInside'], info
    assert not info['labelCollisions'], info['labelCollisions']
    if count > info['options']:
        assert info['overview'] and str(count) in info['range'], info
    return info


def check_no_overflow(page, label):
    for w in WIDTHS:
        page.set_viewport_size({'width': w, 'height': 900})
        page.wait_for_timeout(60)
        wide = page.evaluate('document.documentElement.scrollWidth - innerWidth')
        assert wide <= 0, (label, w, wide)
    page.set_viewport_size({'width': 1440, 'height': 1000})
    expect(page.locator('#bench > #inspector')).to_have_count(1)


def scenario_scale(browser):
    """11 (built-in demo), 100 and 500 files through snapshot and folder import."""
    for count in (11, 100, 500):
        page = page_for(browser, viewport={'width': 1440, 'height': 1000})
        files = None
        if count == 11:
            import_ms = None
        else:
            files = monorepo(count)
            snapshot = write_snapshot(tmp_dir / f'mono-{count}.json', files, f'Synthetic monorepo {count}')
            import_ms = import_snapshot(page, snapshot, count)
        first = page.evaluate('({analyze: performance.getEntriesByName("cc:analyze").at(-1).duration, render: performance.getEntriesByName("cc:render").at(-1).duration})')
        spectrum = check_spectrum(page, count)
        t = timings(page)
        row = {
            'snapshotImportWallMs': import_ms,
            'firstAnalyzeMs': round(first['analyze'], 2),
            'firstRenderMs': round(first['render'], 2),
            'analyzeMedianMs': median(t['analyze']), 'analyzeMaxMs': round(max(t['analyze']), 2),
            'renderAfterAnalyzeMedianMs': median(t['renderAfterAnalyze']),
            'renderAgentSwitchMedianMs': median(t['renderAgent']), 'renderAgentSwitchMaxMs': round(max(t['renderAgent']), 2),
            'probeMedianMs': median(t['probe']), 'probeMaxMs': round(max(t['probe']), 2),
            'scopeChangeWithLayoutMedianMs': median(t['interaction']),
            'spectrumColumnsInDom': spectrum['options'], 'domElements': spectrum['elements'],
            'calloutCovers': spectrum['calloutCovers'],
        }
        # Loose guards against regressions (CI machines are slow); the printed numbers are the result.
        assert row['analyzeMedianMs'] < 1000 and row['renderAgentSwitchMedianMs'] < 500 and row['probeMedianMs'] < 100, row

        if count > 11:
            # Keyboard paging moves the window; End reaches the last file.
            page.locator('#options').focus()
            page.keyboard.press('Home')
            page.keyboard.press('PageDown')
            assert page.locator('#options [aria-selected="true"]').get_attribute('aria-posinset') == str(spectrum['options'] + 1)
            page.keyboard.press('End')
            assert page.locator('#options [aria-selected="true"]').get_attribute('aria-posinset') == str(count)
            expect(page.locator('#overview-range')).to_contain_text(f'of {count}')
            row['calloutCoversAtEnd'] = check_spectrum(page, count)['calloutCovers']
            # Search, filters and agent switching on real analysis.
            page.locator('#search').fill('packages/web')
            web = int(page.locator(ALL).inner_text())
            assert web == count  # the All count is the inventory, not the search result
            expected = sum('packages/web' in f['path'] for f in files)
            expect(page.locator('#options .option')).to_have_count(expected)
            page.locator('#search').fill('')
            page.locator('#filters label:has(input[value="findings"])').click()
            findings = int(page.locator('#filters label:has(input[value="findings"]) .count').inner_text())
            assert 0 < findings == min(page.locator('#options .option').count(), findings)
            page.locator('#filters label:has(input[value="all"])').click()
            # Arbitrary deep working directory: a long path in the chain and readout stays inside its box.
            set_scope(page, DEEP_SCOPE)
            expect(page.locator('#chain-summary')).to_contain_text('virtualized')
            page.locator(f'#chain-track [data-context-path="{DEEP_SCOPE}/AGENTS.md"]').click()
            boxes = page.evaluate('''() => ['#inspector', '#chain-track', '#spectrum'].map(s => { const e = document.querySelector(s); return [s, e.scrollWidth - e.clientWidth]; })''')
            assert all(over <= 1 for _, over in boxes), boxes
            # The web chain passes 32 KiB: the ruler shows the cut-off on a linear scale.
            set_scope(page, WEB_SCOPE)
            expect(page.locator('#budget-content')).to_contain_text('linear scale, 0 to')
            assert 'Cut off 0 B' not in page.locator('#budget-content').inner_text()
            row['webChainBudget'] = page.locator('#budget-content .budget-line').inner_text().replace('\n', ' ')
            # Following a link to a file outside the window centres it (unless the window is at an end).
            page.locator('#options').focus()
            page.keyboard.press('Home')
            page.locator('#chain-track [data-context-path="packages/web/src/AGENTS.md"]').click()
            words = page.locator('#overview-range').inner_text().split()
            first, last = int(words[1]), int(words[3])
            at = int(page.locator('#options [aria-selected="true"]').get_attribute('aria-posinset'))
            assert first <= at <= last and (abs(at - (first + last) / 2) <= 1.5 or first == 1 or last == count), (first, last, at)
            check_no_overflow(page, f'{count} files')
        results[f'{count} files'] = row
        print(count, 'files', json.dumps(row))
        clean_exit(page)


def scenario_folder_import(browser):
    """The real folder picker path (webkitdirectory) at 100 and 500 files."""
    for count in (100, 500):
        folder = write_folder(tmp_dir / f'folder-{count}', monorepo(count))
        page = page_for(browser, viewport={'width': 1440, 'height': 1000})
        started = time.perf_counter()
        page.locator('#folder').set_input_files(str(folder))
        expect(page.locator('#scan-note')).to_contain_text('Browser folder scan')
        expect(page.locator(ALL)).to_have_text(str(count))
        results[f'folder import {count}'] = {'wallMs': round((time.perf_counter() - started) * 1000)}
        assert page.locator('#project').inner_text() == f'folder-{count}'
        clean_exit(page)


def scenario_claude_modes(browser):
    page = page_for(browser, viewport={'width': 1440, 'height': 1000})
    both = write_snapshot(tmp_dir / 'modes.json', [{'path': 'AGENTS.md', 'text': 'Shared'}, {'path': 'CLAUDE.md', 'text': 'Claude only'}], 'Modes')
    import_snapshot(page, both, 2)
    page.locator('#scenario > summary').click()
    load = page.locator('#agents [data-agent="Claude Code"] .load')
    for mode, expected in (('fallback', '1/2'), ('both', '2/2'), ('claude', '1/2')):
        page.locator('#claude-mode').select_option(mode)
        expect(load).to_have_text(expected)
    page.locator('#claude-mode').select_option('fallback')
    clean_exit(page)


def scenario_phone_at_scale(browser):
    page = page_for(browser, viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    import_snapshot(page, tmp_dir / 'mono-500.json', 500)
    rows = page.locator('#list .row').count()
    assert rows <= 500
    results['phone 500'] = {'rowsInDom': rows, 'domElements': page.evaluate('document.querySelectorAll("*").length')}
    # Folder groups are collapsed at this size; opening one and tapping a row puts the readout under it.
    head = page.locator('#list .group-head[data-group="services"]')
    head.click()
    expect(head).to_have_attribute('aria-expanded', 'true')
    row = page.locator(f'#{head.get_attribute("aria-controls")} .row').first
    path = row.get_attribute('data-path')
    row.tap()
    assert page.evaluate(f'document.querySelector(\'#list .row[data-path="{path}"]\').nextElementSibling.id') == 'inspector'
    assert page.evaluate('document.activeElement.id') == 'inspector-name'
    top = page.locator('#inspector-name').bounding_box()['y']
    assert 0 <= top < 844, top
    # Groups longer than 40 files show a slice with a way to see the rest.
    group = page.locator(f'#{head.get_attribute("aria-controls")}')
    more = group.locator('.show-all')
    if more.count():
        size = int(more.inner_text().split()[2])
        more.click()
        expect(page.locator(f'#{head.get_attribute("aria-controls")} .row')).to_have_count(size)
        results['phone 500']['servicesGroupAfterShowAll'] = size
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    clean_exit(page)


def scenario_empty_and_zero(browser):
    page = page_for(browser, viewport={'width': 1440, 'height': 1000})
    empty = write_snapshot(tmp_dir / 'empty.json', [], 'Empty')
    import_snapshot(page, empty, 0)
    expect(page.locator('#empty-state')).to_be_visible()
    expect(page.locator('#summary')).to_have_text('No context files recognized')
    page.locator('#budget-limit').fill('0')
    page.locator('#budget-limit').press('Tab')
    html = page.locator('#bench').inner_html()
    assert 'NaN' not in html and 'Infinity' not in html and 'undefined' not in page.locator('#bench').inner_text()
    expect(page.locator('#budget-content')).to_contain_text('Limit 0 B: nothing would fit')
    assert 'no limit' not in page.locator('#budget-content').inner_text()
    # The Doctor offers a starter for every agent; each downloads under a separate file name.
    names = []
    for agent in ('Codex', 'Claude Code', 'Cursor rules'):
        expect(page.locator('#agent-switch')).to_be_visible()  # the spectrum rows are hidden without files
        page.locator(f'#agent-switch input[value="{agent}"]').check()
        draft = page.locator('#doctor .doctor-draft')
        if draft.count():
            draft.locator('summary').click()
            with page.expect_download() as dl:
                page.locator('#download-starter').click()
            names.append(dl.value.suggested_filename)
            assert 'starter' in dl.value.suggested_filename and Path(dl.value.path()).read_text().strip()
    results['starter drafts'] = names
    assert names, 'no starter draft offered for an empty project'
    check_no_overflow(page, 'empty')
    page.locator('[data-view="explorer"]').click()
    expect(page.locator('#empty-state')).to_be_visible()
    expect(page.locator('#inspector-name')).to_have_text('No file open')
    expect(page.locator('#explorer-results')).to_be_hidden()
    clean_exit(page)


def scenario_audit_privacy(browser):
    page = page_for(browser, viewport={'width': 1440, 'height': 1000})
    import_snapshot(page, tmp_dir / 'mono-500.json', 500)
    with page.expect_download() as dl:
        page.locator('#export').click()
    text = Path(dl.value.path()).read_text()
    data = json.loads(text)
    assert data['schema'] == 2 and len(data['artifacts']) == 500
    # Each record is path, kind and per-agent status and rule source: no reasons, text or import strings.
    assert all(set(a) == {'path', 'kind', 'links'} and all(set(l) == {'status', 'source'} for l in a['links'].values()) for a in data['artifacts']), data['artifacts'][0]
    assert all(list(w) == ['code', 'path'] for w in data['warnings'])
    # No file text: no line of guidance and no import strings appear in the export.
    assert 'Synthetic example guidance' not in text and '@docs/' not in text and 'Validate every request' not in text
    results['audit 500'] = {'bytes': len(text.encode()), 'warnings': len(data['warnings'])}
    clean_exit(page)


def scenario_hostile(browser):
    page = page_for(browser, viewport={'width': 1440, 'height': 1000})
    payload = '<img src=x onerror="document.title=\'pwned\'"><script>document.title="pwned"</script>'
    files = [
        {'path': 'AGENTS.md', 'text': '</pre>' + payload + '\n@docs/"><svg onload=alert(1)>.md\n[x](javascript:alert(1))'},
        {'path': 'CLAUDE.md', 'text': '@AGENTS.md\n@docs/<b>bold</b>.md'},
        {'path': 'docs/<img src=x onerror=alert(1)>.md', 'text': payload},
        {'path': 'docs/a"b\'c&d.md', 'text': '"><svg/onload=alert(1)>'},
        {'path': 'docs/' + 'very-long-name-' * 12 + '.md', 'text': 'long'},
        {'path': '.cursor/rules/</style><script>alert(1)</script>.mdc', 'text': '---\nglobs: "<script>"\n---\n' + payload},
    ]
    snapshot = write_snapshot(tmp_dir / 'hostile.json', files, '<img src=x onerror="document.title=\'pwned\'">')
    import_snapshot(page, snapshot, len(files))
    title = page.title()
    # Probe every file through the keyboard so each readout is rendered.
    page.locator('#options').focus()
    page.keyboard.press('Home')
    for _ in files:
        page.get_by_role('tab', name='Preview').click()
        expect(page.locator('#reader-preview script, #reader-preview img, #reader-preview a[href^="javascript:"]')).to_have_count(0)
        page.get_by_role('tab', name='Raw').click()
        expect(page.locator('#reader-source')).to_be_visible()
        assert page.locator('#reader-source').text_content().strip()
        page.locator('#options').focus()
        page.keyboard.press('ArrowRight')
    for agent in ('Claude Code', 'Cursor rules'):
        page.locator(f'#agents input[value="{agent}"]').check()
    page.locator('[data-view="explorer"]').click()
    open_diagnostics(page)
    injected = page.evaluate('''() => ({
        scripts: document.scripts.length,
        handlers: [...document.querySelectorAll('*')].filter(e => [...e.attributes].some(a => a.name.startsWith('on'))).map(e => e.outerHTML.slice(0, 80)),
        images: document.querySelectorAll('body img').length,
        bold: document.querySelectorAll('#bench b').length,
        jsLinks: document.querySelectorAll('a[href^="javascript:"]').length
    })''')
    assert injected['scripts'] == 1 and not injected['handlers'] and injected['images'] == 0 and injected['jsLinks'] == 0, injected
    assert page.title() == title and 'pwned' not in page.title()
    expect(page.locator('#project')).to_have_text('<img src=x onerror="document.title=\'pwned\'">')
    clean_exit(page)


def scenario_fonts_dark_motion(browser):
    """Generic fallback fonts, dark mode and reduced motion at 500 files."""
    page = page_for(browser, viewport={'width': 1440, 'height': 1000}, color_scheme='dark', reduced_motion='reduce')
    page.add_style_tag(content=':root { --font-ui: sans-serif; --font-scale: sans-serif; --font-mono: monospace; }')
    import_snapshot(page, tmp_dir / 'mono-500.json', 500)
    fonts = page.evaluate('''() => [getComputedStyle(document.body).fontFamily, getComputedStyle(document.querySelector('.label')).fontFamily]''')
    assert fonts == ['sans-serif', 'monospace'], fonts
    check_spectrum(page, 500)
    page.locator('#agents input[value="Claude Code"]').check()
    assert page.locator('#lines .pulse').count() == 0  # no status-change animation when motion is reduced
    transition = page.evaluate('getComputedStyle(document.querySelector(".probe-group")).transitionDuration')
    assert transition == '0s', transition
    background = page.evaluate('getComputedStyle(document.body).backgroundColor')
    channels = [int(c) for c in background[background.index('(') + 1:-1].split(',')[:3]]
    assert max(channels) < 60, background  # dark theme applied
    clipped = page.evaluate('''() => [...document.querySelectorAll('.button, .file-button, .segmented label, .agent .name, .view-switch button, h2, .verdict .status')]
        .filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 30))''')
    assert not clipped, clipped
    check_no_overflow(page, 'fallback fonts, dark')
    results['fallback fonts'] = 'generic sans-serif and monospace: no clipped controls, no collisions, no overflow'
    clean_exit(page)


def contrast(rgb_a, rgb_b):
    def lum(c):
        def ch(v):
            v /= 255
            return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        r, g, b = c
        return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
    hi, lo = sorted((lum(rgb_a[:3]), lum(rgb_b[:3])), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


# Colour pairs that occur in the UI: (foreground, background, minimum). Washes are translucent and are
# composited over the surface under them. Text needs 4.5:1; marks and borders (non-text) need 3:1.
CONTRAST_PAIRS = [
    ('--ink', '--body', 4.5), ('--ink-2', '--body', 4.5), ('--ink-3', '--body', 4.5),
    ('--ink', '--sheet', 4.5), ('--ink-2', '--sheet', 4.5), ('--ink-3', '--sheet', 4.5),
    ('--ink-2', '--probe-wash/--sheet', 4.5), ('--ink-3', '--probe-wash/--sheet', 4.5),  # selected verdict, current table row
    ('--probe', '--sheet', 4.5),                                                         # current bracket and file label
    ('--activation-green', '--sheet', 4.5), ('--activation-green', '--brand-soft', 4.5),
    ('--activation-amber', '--sheet', 4.5), ('--activation-amber', '--brand-soft', 4.5),
    ('--brand-accent', '--sheet', 4.5), ('--brand-accent', '--brand-soft', 4.5),
    ('--workspace-primary-ink', '--workspace-primary', 4.5),
    ('--workspace-primary-ink', '--workspace-primary-hover', 4.5),
    ('--ink-2', '--brand-soft', 4.5),
    ('--alert', '--sheet', 4.5), ('--alert', '--alert-wash/--sheet', 4.5),             # finding text, missing import chip
    ('--ink', '--alert-wash/--body', 4.5),                                               # error message
    ('--probe-line', '--sheet', 3), ('--potential', '--sheet', 3), ('--control', '--sheet', 3), ('--alert', '--body', 3),
]


def scenario_contrast(browser):
    found = {}
    for scheme in ('light', 'dark'):
        page = page_for(browser, viewport={'width': 1440, 'height': 1000}, color_scheme=scheme)
        names = sorted({n for fg, bg, _ in CONTRAST_PAIRS for n in [fg] + bg.split('/')})
        colors = page.evaluate('''names => {
            const probe = document.createElement('div');
            document.body.append(probe);
            const read = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color.match(/[\\d.]+/g).map(Number); };
            const out = Object.fromEntries(names.map(v => [v, read(v)]));
            probe.remove();
            return out;
        }''', names)

        def solid(name):
            parts = name.split('/')
            base = colors[parts[-1]][:3]
            for layer in reversed(parts[:-1]):
                r, g, b, *a = colors[layer]
                alpha = a[0] if a else 1
                base = [alpha * c + (1 - alpha) * u for c, u in zip((r, g, b), base)]
            return base
        pairs = {f'{fg} on {bg}': round(contrast(solid(fg), solid(bg)), 2) for fg, bg, _ in CONTRAST_PAIRS}
        low = {f'{fg} on {bg}': pairs[f'{fg} on {bg}'] for fg, bg, need in CONTRAST_PAIRS if pairs[f'{fg} on {bg}'] < need}
        found[scheme] = pairs
        assert not low, (scheme, low)
        clean_exit(page)
    results['contrast'] = found


BYTE_FIXTURE = {
    'AGENTS.md': b'\xef\xbb\xbf# Guide\nRun tests.\n',
    'src/AGENTS.override.md': b'\xef\xbb\xbf',
    'docs/unicode.md': 'Grüße — 日本 🙂\n'.encode(),
    'docs/invalid.md': b'Hello \xf0\x90\x80World \xc3\x28\xff',
}


def readouts(page):
    """Size facts and text of every file, read from the UI."""
    out = {}
    for path in sorted(BYTE_FIXTURE):
        page.locator(f'#options [data-path="{path}"]').click()
        out[path] = (page.locator('#inspector .facts').inner_text(), page.locator('#reader-source').text_content())
    return out


def scenario_bytes(browser):
    """T9: folder and CLI imports show the same text and sizes; snapshot sizes are untrusted."""
    folder = tmp_dir / 'bytes'
    for path, data in BYTE_FIXTURE.items():
        (folder / path).parent.mkdir(parents=True, exist_ok=True)
        (folder / path).write_bytes(data)
    snapshot = tmp_dir / 'bytes.json'
    subprocess.run(['node', str(root / 'scan.mjs'), str(folder), str(snapshot)], check=True, capture_output=True)
    page = page_for(browser, viewport={'width': 1440, 'height': 1000})
    page.locator('#folder').set_input_files(str(folder))
    expect(page.locator(ALL)).to_have_text('4')
    from_folder = readouts(page)
    import_snapshot(page, snapshot, 4)
    from_cli = readouts(page)
    assert from_folder == from_cli, (from_folder, from_cli)
    assert '25 B on disk' not in from_cli['AGENTS.md'][0] and '22 B on disk' in from_cli['AGENTS.md'][0]
    assert '18 B on disk' in from_cli['docs/invalid.md'][0] and '22 B as decoded text' in from_cli['docs/invalid.md'][0]
    assert '\ufffd' in from_cli['docs/invalid.md'][1]
    # A BOM-only override is not empty to Codex: Expected, 3 bytes, and it shadows nothing else here.
    set_scope(page, 'src')
    page.locator('#agents input[value="Codex"]').check()
    expect(page.locator('#chain-track')).to_contain_text('AGENTS.override.md')
    expect(page.locator('#budget-content')).to_contain_text('In the chain 25 B')
    # Legacy snapshot without sizes: loads, measured as decoded text.
    legacy = tmp_dir / 'legacy.json'
    legacy.write_text(json.dumps({'schema': 1, 'project': 'Legacy', 'files': [{'path': 'AGENTS.md', 'text': '\ufeffGuide'}]}))
    import_snapshot(page, legacy, 1)
    expect(page.locator('#inspector .facts')).to_contain_text('8 B of decoded text')
    # Untrusted sizes: each malformed value rejects the snapshot and keeps the current inventory.
    for bad in ['8', -1, 1.5, None, 300000, 9, 7, True]:
        path = tmp_dir / 'bad.json'
        path.write_text(json.dumps({'schema': 1, 'project': 'Bad', 'files': [{'path': 'AGENTS.md', 'text': '\ufeffGuide', 'bytes': bad}]}))
        page.locator('#snapshot').set_input_files(str(path))
        expect(page.locator('#error')).to_have_text('Invalid snapshot')
        expect(page.locator('#project')).to_have_text('Legacy')
    # A zero limit with files says nothing fits.
    page.locator('#budget-limit').fill('0')
    page.locator('#budget-limit').press('Tab')
    expect(page.locator('#budget-content')).to_contain_text('Limit 0 B: no instruction bytes fit')
    results['bytes'] = {k: v[0].replace('\n', ' ') for k, v in from_cli.items()}
    clean_exit(page)


def scenario_clarity(browser):
    """Regression from owner feedback: a skill-heavy inventory needs names and explanations first."""
    page = page_for(browser, overview=True, viewport={'width': 1440, 'height': 900})
    files = [{'path': f'.agents/skills/skill-{i:02}/SKILL.md', 'text': f'---\nname: skill-{i:02}\ndescription: Synthetic procedure {i}\n---\nGuide'} for i in range(40)]
    files += [{'path': f'docs/reference-{i:02}.md', 'text': 'Synthetic reference'} for i in range(61)]
    page.locator('#snapshot').set_input_files({'name': 'clarity.json', 'mimeType': 'application/json', 'buffer': json.dumps({'schema': 1, 'project': 'Synthetic skill-heavy project', 'files': files}).encode()})
    expect(page.locator('#clarity')).to_contain_text('101 recognized files')
    expect(page.locator('#clarity')).to_contain_text('That does not mean the agent has no context.')
    expect(page.locator('#clarity [data-filter="on-demand"] .stat-value')).to_have_text('40')
    expect(page.locator('#clarity [data-kind="Skill"] b')).to_have_text('40')
    expect(page.locator('#clarity .category-row')).to_have_count(3)
    expect(page.locator('#clarity .clarity-stat')).to_have_count(2)
    expect(page.locator('#clarity [data-filter="differ"]')).to_have_count(0)
    expect(page.locator('#clarity [data-kind="Instructions"]')).to_contain_text('Project Instructions')
    expect(page.locator('#clarity [data-kind="Knowledge"]')).to_contain_text('Knowledge')
    expect(page.locator('#bench')).to_be_hidden()
    page.locator('#clarity [data-kind="Skill"]').click()
    expect(page.locator('#explorer-list .explorer-file')).to_have_count(40)
    expect(page.locator('#chain')).to_be_hidden()
    expect(page.locator('#explorer-list .explorer-name').first).to_have_text('skill-00')
    page.locator('#explorer-list [data-path=".agents/skills/skill-00/SKILL.md"]').click()
    expect(page.locator('#inspector-name')).to_have_text('skill-00')
    expect(page.locator('#inspector .reader-skill-description')).to_have_text('Synthetic procedure 0')
    page.locator('[data-view="overview"]').click()
    page.locator('#agent-switch input[value="Claude Code"]').check()
    expect(page.locator('#clarity [data-filter="on-demand"] .stat-value')).to_have_text('0')
    page.locator('#agent-switch input[value="Codex"]').check()
    page.locator('#clarity [data-filter="on-demand"]').click()
    expect(page.locator('#explorer-list .explorer-file')).to_have_count(40)
    page.locator('#category').select_option('All')
    page.locator('#filters input[value="all"]').check()
    items = page.locator('#explorer-list .explorer-file')
    expect(items).to_have_count(101)
    expect(page.locator('#explorer-count')).to_have_text('101 files')
    items.first.focus()
    page.keyboard.press('End')
    expect(items.last).to_be_focused()
    page.keyboard.press('Space')
    expect(page.locator('#inspector-name')).to_have_text('reference-60.md')
    expect(page.locator('#explorer-list [tabindex="0"]')).to_have_count(1)
    page.locator('#search').fill('reference-60')
    expect(items).to_have_count(1)
    page.locator('#search').fill('')
    open_diagnostics(page)
    expect(page.locator('#options .option').first).to_be_visible()
    page.locator('[data-view="overview"]').click()
    page.set_viewport_size({'width': 390, 'height': 844})
    expect(page.locator('#clarity')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#clarity [data-kind="Skill"]').click()
    row = page.locator('#explorer-list [data-path=".agents/skills/skill-00/SKILL.md"]')
    expect(row.locator('.activation-status')).to_have_text('Available on demand')
    row.click()
    expect(page.locator('#inspector-name')).to_have_text('skill-00')
    expect(page.locator('#inspector .activation-status')).to_have_text('Available on demand')
    expect(row).to_be_hidden()
    expect(page.locator('#inspector-name')).to_be_focused()
    page.get_by_role('button', name='Files', exact=True).click()
    expect(row).to_be_focused()
    expect(row).to_have_attribute('aria-current', 'true')
    expect(page.locator('#inspector')).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.set_viewport_size({'width': 320, 'height': 820})
    expect(row.locator('.explorer-reason')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    clean_exit(page)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        scenario_clarity(browser)
        scenario_scale(browser)
        scenario_folder_import(browser)
        scenario_claude_modes(browser)
        scenario_phone_at_scale(browser)
        scenario_empty_and_zero(browser)
        scenario_audit_privacy(browser)
        scenario_hostile(browser)
        scenario_fonts_dark_motion(browser)
        scenario_contrast(browser)
        scenario_bytes(browser)
        browser.close()
    if os.environ.get('CONTEXTCANVAS_PERF_OUT'):
        Path(os.environ['CONTEXTCANVAS_PERF_OUT']).write_text(json.dumps(results, indent=2))
    print('PASS: responsive 101-file Explorer and Overview regression, 11/100/500-file spectrum, timings, keyboard paging, search, filters, deep scope, budget, overflow 320-1440, folder import, Claude modes, phone at 500, empty and zero limit, starter drafts, audit privacy, hostile names and content, fallback fonts, dark mode, reduced motion, contrast, folder and CLI byte consistency, untrusted snapshot sizes; no errors, dialogs, network requests or URL changes')


if __name__ == '__main__':
    main()
