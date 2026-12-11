"""Capture the B.2 screenshots in shots/. Requires Python Playwright with Chromium (outside the repository).

    python tools/capture.py
"""
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent.parent
PAGE = (HERE / 'index.html').as_uri()
SHOTS = HERE / 'shots'

# name, width, height, query, options
VIEWS = [
    ('desktop-light', 1440, 900, '', {}),
    ('desktop-dark', 1440, 900, '?theme=dark', {}),
    ('desktop-500-light', 1440, 900, '?inv=500', {}),
    ('desktop-500-dark', 1440, 900, '?inv=500&theme=dark', {}),
    ('desktop-100-claude', 1440, 900, '?inv=100&agent=Claude%20Code&scope=packages/api&file=packages/api/AGENTS.md', {}),
    ('desktop-500-differ', 1440, 900, '?inv=500&filter=differ&scope=packages/api&file=packages/api/AGENTS.md', {}),
    ('desktop-full-light', 1440, 900, '', {'full': True}),
    ('tablet-light', 820, 1180, '', {}),
    ('tablet-dark', 820, 1180, '?inv=100&theme=dark', {}),
    ('tablet-landscape', 1180, 820, '?inv=100', {}),
    ('phone-first', 390, 844, '', {'phone': True}),
    ('phone-open', 390, 844, '', {'phone': True, 'tap': '#list .row[aria-label^="src/ui/AGENTS.md."]'}),
    ('phone-500', 390, 844, '?inv=500', {'phone': True}),
    ('phone-500-list', 390, 844, '?inv=500', {'phone': True, 'scroll': '#spectrum'}),
    ('phone-dark', 390, 844, '?theme=dark', {'phone': True, 'tap': '#list .row[aria-label^="CLAUDE.md."]'}),
    ('empty', 1440, 900, '?inv=empty', {}),
    ('hero-light', 1280, 640, '?frame=hero&theme=light&inv=100&agent=Codex&scope=packages/web/src/app&file=packages/web/src/AGENTS.md', {}),
    ('hero-dark', 1280, 640, '?frame=hero&theme=dark&inv=100&agent=Codex&scope=packages/web/src/app&file=packages/web/src/AGENTS.md', {}),
]

# Element shots: name, query, selector
ELEMENTS = [
    ('chain-partial-fit', '?inv=500', '#chain'),
    ('chain-demo-limit-128', '?limit=128', '#chain'),
    ('chain-claude-imports', '?agent=Claude%20Code', '#chain'),
    ('spectrum-500', '?inv=500', '#spectrum'),
]


def main():
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, width, height, query, options in VIEWS:
            page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1,
                                    has_touch=options.get('phone', False), is_mobile=options.get('phone', False))
            page.goto(PAGE + query)
            page.wait_for_timeout(400)
            if 'tap' in options:
                page.locator(options['tap']).tap()
                page.wait_for_timeout(400)
            if 'scroll' in options:
                page.locator(options['scroll']).scroll_into_view_if_needed()
                page.evaluate('document.querySelector("%s").scrollIntoView({block: "start"})' % options['scroll'])
                page.wait_for_timeout(200)
            page.screenshot(path=str(SHOTS / ('b2-' + name + '.png')), full_page=options.get('full', False))
            page.close()
        for name, query, selector in ELEMENTS:
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            page.goto(PAGE + query)
            page.wait_for_timeout(400)
            page.locator(selector).screenshot(path=str(SHOTS / ('b2-' + name + '.png')))
            page.close()

        # Icon at the sizes it is used, on light and dark grounds.
        icon = (HERE / 'icons' / 'b2-icon.svg').as_uri()
        html = ''.join(
            f'<div style="display:flex;gap:20px;align-items:end;padding:20px;background:{bg}">'
            + ''.join(f'<img src="{icon}" width="{s}" height="{s}">' for s in (16, 32, 64, 128)) + '</div>'
            for bg in ('#e1e8e4', '#0d1117'))
        page = browser.new_page(viewport={'width': 320, 'height': 336})
        with tempfile.NamedTemporaryFile('w', suffix='.html', delete=False) as preview:
            preview.write('<body style="margin:0">' + html + '</body>')
        page.goto(Path(preview.name).as_uri())
        page.wait_for_timeout(200)
        page.screenshot(path=str(SHOTS / 'b2-icon-sizes.png'))
        browser.close()


if __name__ == '__main__':
    main()
