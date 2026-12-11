"""Measure the B.2 prototype: scale, keyboard, accessibility basics and rendering time.

Not part of `npm test`. Requires Python Playwright with Chromium (installed outside the repository):
    python tools/measure.py > results.json

Every number it prints was measured by driving the prototype in headless Chromium on this machine.
Timings depend on the machine; compare them with each other, not with other computers.
"""
import json
import re
import statistics
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent.parent
PAGE = (HERE / 'index.html').as_uri()
INVENTORIES = ['demo', '100', '500']
WIDTHS = [320, 390, 768, 820, 1024, 1280, 1440]


# ------------------------------------------------------------------------------------------------
# Contrast, from the tokens in b2.css

def tokens(theme):
    css = (HERE / 'b2.css').read_text()
    block = re.search(r':root \{(.*?)\n\}', css, re.S).group(1) if theme == 'light' else \
        re.search(r':root\[data-theme="dark"\] \{(.*?)\n\}', css, re.S).group(1)
    return dict(re.findall(r'--([a-z0-9-]+):\s*(#[0-9a-f]{6})', block))


def luminance(hex_colour):
    channels = [int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def ratio(a, b):
    la, lb = sorted([luminance(a), luminance(b)], reverse=True)
    return round((la + 0.05) / (lb + 0.05), 2)


def contrast():
    pairs = [
        ('ink', 'sheet', 'text', 4.5), ('ink-2', 'sheet', 'text', 4.5), ('ink-3', 'sheet', 'text', 4.5),
        ('ink', 'body', 'text', 4.5), ('ink-2', 'body', 'text', 4.5), ('ink-3', 'body', 'text', 4.5),
        ('probe', 'sheet', 'text', 4.5), ('alert', 'sheet', 'text', 4.5), ('potential', 'sheet', 'non-text', 3),
        ('probe-line', 'sheet', 'non-text', 3), ('control', 'sheet', 'non-text', 3), ('control', 'body', 'non-text', 3),
        ('ink-3', 'sheet', 'non-text', 3),
    ]
    out = []
    for theme in ('light', 'dark'):
        t = tokens(theme)
        for fg, bg, kind, need in pairs:
            r = ratio(t[fg], t[bg])
            out.append({'theme': theme, 'pair': fg + ' on ' + bg, 'kind': kind, 'ratio': r, 'needed': need, 'pass': r >= need})
    return out


# ------------------------------------------------------------------------------------------------
# Browser measurements

def render_ms(page):
    return page.evaluate('window.__b2.renderMs')


def desktop(page, inventory):
    result = {'inventory': inventory}
    page.goto(PAGE + '?inv=' + inventory)
    page.wait_for_function('window.__b2 && window.__b2.view !== undefined')
    page.wait_for_timeout(200)
    result['files'] = page.evaluate('window.__b2.view')
    result['window_capacity'] = page.evaluate('window.__b2.capacity')
    result['initial_render_ms'] = round(render_ms(page), 1)
    result['navigation_to_first_render_ms'] = round(page.evaluate('window.__b2first'), 1)
    result['dom_nodes'] = page.evaluate('document.getElementsByTagName("*").length')
    result['option_nodes_in_dom'] = page.locator('[role=option]').count()

    # Probe moves with the keyboard: 60 presses of the right arrow, then Home and End.
    page.focus('#options')
    page.keyboard.press('Home')
    times = []
    for _ in range(60):
        page.keyboard.press('ArrowRight')
        times.append(render_ms(page))
    result['probe_move_ms_median'] = round(statistics.median(times), 2)
    result['probe_move_ms_max'] = round(max(times), 2)
    page.keyboard.press('End')
    last = page.evaluate('document.getElementById("options").getAttribute("aria-activedescendant")')
    expected_last = page.evaluate('"opt-" + document.querySelector("#options [role=option]:last-child").dataset.file')
    total = page.evaluate('window.__b2.view')
    posinset = page.evaluate('document.querySelector("#options [aria-selected=true]").getAttribute("aria-posinset")')
    result['keyboard_end_reaches_last_file'] = last == expected_last and int(posinset) == total
    page.keyboard.press('Home')
    result['keyboard_home_reaches_first_file'] = page.evaluate('document.querySelector("#options [aria-selected=true]").getAttribute("aria-posinset")') == '1'
    page.keyboard.press('PageDown')
    result['keyboard_pagedown_position'] = int(page.evaluate('document.querySelector("#options [aria-selected=true]").getAttribute("aria-posinset")'))
    before = page.evaluate('document.querySelector("input[name=agent-row]:checked").value')
    page.keyboard.press('ArrowDown')
    after = page.evaluate('document.querySelector("input[name=agent-row]:checked").value')
    result['keyboard_arrowdown_changes_agent'] = before != after
    result['agent_switch_ms'] = round(render_ms(page), 1)
    result['focus_stays_on_spectrum'] = page.evaluate('document.activeElement.id') == 'options'

    # Filter change.
    page.click('label:has(input[value=differ])')
    result['filter_render_ms'] = round(render_ms(page), 1)
    page.click('label:has(input[value=all])')

    # Label collisions in the detail window: vertical labels must not overlap each other,
    # and band labels must not overflow their bracket (callouts are allowed to extend).
    collisions = page.evaluate('''() => {
      const boxes = [...document.querySelectorAll('#labels .label')].map(e => e.getBoundingClientRect());
      let overlaps = 0;
      for (let i = 1; i < boxes.length; i++) if (boxes[i].left < boxes[i - 1].right - 0.5) overlaps++;
      const bandOverflow = [...document.querySelectorAll('#bands .band:not(.callout):not(.narrow)')]
        .filter(e => e.scrollWidth > e.clientWidth + 1).length;
      const callouts = [...document.querySelectorAll('#bands .band.callout')].map(e => e.getBoundingClientRect());
      const field = document.getElementById('field').getBoundingClientRect();
      const calloutOutside = callouts.filter(r => r.left < field.left - 1 || r.right > field.right + 1).length;
      return {label_overlaps: overlaps, band_label_overflow: bandOverflow, callout_outside_plot: calloutOutside};
    }''')
    result.update(collisions)

    # Longest path: probe it and check nothing in the readout overflows.
    longest = page.evaluate('window.CC_INVENTORIES[new URLSearchParams(location.search).get("inv")].files.map(f => f.path).sort((a, b) => b.length - a.length)[0]')
    page.goto(PAGE + '?inv=' + inventory + '&file=' + longest)
    page.wait_for_timeout(200)
    result['longest_path'] = longest
    result['longest_path_chars'] = len(longest)
    result['readout_overflow_with_longest_path'] = page.evaluate('''() => [...document.querySelectorAll('#readout *')]
      .filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.tagName !== 'svg').length''')
    return result


def tab_stops(page, inventory):
    page.goto(PAGE + '?inv=' + inventory)
    page.wait_for_timeout(200)
    seen, unnamed, invisible_focus = [], [], []
    for _ in range(400):
        page.keyboard.press('Tab')
        info = page.evaluate('''() => {
          const e = document.activeElement;
          if (!e || e === document.body) return null;
          const name = (e.getAttribute('aria-label') || (e.labels && e.labels[0] && e.labels[0].textContent) || e.textContent || e.value || '').trim();
          const cs = getComputedStyle(e);
          const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
          const label = e.closest('label');
          const labelRing = label ? getComputedStyle(label).outlineStyle !== 'none' : false;
          return {key: e.id || e.tagName + ':' + name.slice(0, 40), name, ring: ring || labelRing, tag: e.tagName};
        }''')
        if info is None or (seen and info['key'] == seen[0]):
            break
        seen.append(info['key'])
        if not info['name']:
            unnamed.append(info['key'])
        if not info['ring']:
            invisible_focus.append(info['key'])
    return {'inventory': inventory, 'tab_stops': len(seen), 'unnamed': unnamed, 'no_visible_focus': invisible_focus[:10]}


def overflow(page, inventory, width):
    page.set_viewport_size({'width': width, 'height': 900})
    page.goto(PAGE + '?inv=' + inventory)
    page.wait_for_timeout(250)
    return page.evaluate('document.documentElement.scrollWidth') - width


def phone_readout(browser, inventory):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    page.goto(PAGE + '?inv=' + inventory)
    page.wait_for_timeout(300)
    rows = page.locator('#list .row:visible')
    target = rows.nth(min(4, rows.count() - 1))
    target.tap()
    page.wait_for_timeout(300)
    box = page.evaluate('''() => { const r = document.getElementById('readout').getBoundingClientRect();
      return {top: Math.round(r.top), bottom: Math.round(r.bottom), focused: document.activeElement.id === 'readout'}; }''')
    row = page.evaluate('''() => { const r = document.querySelector('#list .row[aria-expanded=true]'); return r ? Math.round(r.getBoundingClientRect().bottom) : null; }''')
    # Hidden radio inputs are measured through their visible label, which is the real target.
    small = page.evaluate('''() => [...document.querySelectorAll('button, select, input:not(label input), label:has(input)')]
      .filter(e => e.offsetParent && !e.closest('[hidden]'))
      .map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && (r.height < 44 || r.width < 44)).length''')
    height = page.evaluate('document.documentElement.scrollHeight')
    page.close()
    return {'inventory': inventory, 'readout_top_px': box['top'], 'readout_visible': 0 <= box['top'] < 844,
            'readout_focused': box['focused'], 'readout_starts_below_row': row is not None and box['top'] >= row - 1,
            'targets_under_44px': small, 'page_height_px': height}


def reduced_motion(browser):
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    page.goto(PAGE + '?inv=100')
    page.wait_for_timeout(200)
    page.click('label.agent:has(input[value="Claude Code"])')
    pulses = page.locator('.g-changed.pulse').count()
    page.close()
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.goto(PAGE + '?inv=100')
    page.wait_for_timeout(200)
    page.click('label.agent:has(input[value="Claude Code"])')
    pulses_normal = page.locator('.g-changed.pulse').count()
    page.close()
    return {'changed_rings_with_reduced_motion': pulses, 'changed_rings_normally': pulses_normal}


def main():
    out = {'contrast': contrast(), 'desktop': [], 'tab_stops': [], 'overflow': {}, 'phone': [], 'errors': []}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        page.on('pageerror', lambda e: out['errors'].append(str(e)))
        page.on('request', lambda r: out['errors'].append('request ' + r.url) if not r.url.startswith('file:') and not r.url.startswith('blob:') else None)
        for inventory in INVENTORIES:
            out['desktop'].append(desktop(page, inventory))
            out['tab_stops'].append(tab_stops(page, inventory))
        for inventory in INVENTORIES + ['empty']:
            out['overflow'][inventory] = {w: overflow(page, inventory, w) for w in WIDTHS}
        for inventory in INVENTORIES:
            out['phone'].append(phone_readout(browser, inventory))
        out['motion'] = reduced_motion(browser)
        browser.close()
    json.dump(out, sys.stdout, indent=1)


if __name__ == '__main__':
    main()
