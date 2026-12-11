from playwright.sync_api import sync_playwright, expect
import json, tempfile, subprocess, os
from pathlib import Path
root=Path(__file__).resolve().parents[1]
os.chdir(root)
tmp=tempfile.TemporaryDirectory()
fixture=Path(tmp.name)/'fixture'
(fixture/'.agents/skills/check').mkdir(parents=True)
(fixture/'docs').mkdir()
(fixture/'AGENTS.md').write_text('# Instructions')
(fixture/'CLAUDE.md').write_text('@AGENTS.md\n@docs/missing.md')
(fixture/'.agents/skills/check/SKILL.md').write_text('---\nname: check\ndescription: Review changes\n---')
(fixture/'docs/notes.md').write_text('<script>throw Error("injected")</script>')
(fixture/'docs/external.md').symlink_to(fixture/'AGENTS.md')
snapshot=Path(tmp.name)/'snapshot.json'
subprocess.run(['node','scan.mjs',str(fixture),str(snapshot)],check=True)
snap=json.loads(snapshot.read_text()); assert len(snap['files'])==4 and snap['skipped']==1
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox']);page=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True); errors=[]; requests=[];page.on('pageerror',lambda x:errors.append(str(x)));page.on('request',lambda r:requests.append(r.url));page.set_content(Path('index.html').read_text()) if os.environ.get('CONTEXTCANVAS_TEST_SET_CONTENT')=='1' else page.goto((root/'index.html').as_uri());page.wait_for_selector('.node');assert page.locator('#total').inner_text()=='11';page.screenshot(path=str(Path(tmp.name)/'preview.png'),full_page=True);page.get_by_role('button',name='Claude Code').click();assert page.locator('#map-title').inner_text()=='Claude Code';page.locator('#map [data-path="docs/architecture.md"]').click();assert 'Imported from CLAUDE.md' in page.locator('#inspector').inner_text();assert 'Incoming' in page.locator('#inspector').inner_text();page.locator('#search').fill('architecture');page.locator('#inspector [data-context-path="CLAUDE.md"]').click();assert page.locator('#inspector h2').inner_text()=='CLAUDE.md';assert page.locator('#search').input_value()=='';assert 'Not in inventory' in page.locator('#inspector').inner_text();page.locator('#inspector [data-context-path="docs/architecture.md"]').click();assert page.locator('#inspector h2').inner_text()=='architecture.md';page.locator('[data-view="matrix"]').click();assert page.locator('#matrix tr').count()==11;page.locator('#search').fill('architecture');assert page.locator('#matrix tr').count()==1;page.locator('#search').fill('');page.locator('#scope').fill('src/ui');page.locator('#scope').press('Tab');page.get_by_role('button',name='Codex').click();assert page.locator('#expected').inner_text()=='2';page.locator('#snapshot').set_input_files(str(snapshot));expect(page.locator("#total")).to_have_text("4");page.locator('[data-view="map"]').click();page.locator('#map [data-path="docs/notes.md"]').click();assert '<script>' in page.locator('#inspector pre').inner_text();assert not page.locator('#inspector script').count();
 with page.expect_download() as dl:page.locator('#export').click()
 data=json.loads(Path(dl.value.path()).read_text());assert len(data['artifacts'])==4 and 'injected' not in json.dumps(data)
 page.locator('#folder').set_input_files(str(fixture));expect(page.locator("#scan-note")).to_contain_text("Browser folder scan");assert int(page.locator('#total').inner_text())>=3;page.locator('#demo').click();assert page.locator('#total').inner_text()=='11'
 duplicate=Path(tmp.name)/'duplicates.json';duplicate.write_text(json.dumps({'schema':1,'project':'Duplicate fixture','files':[{'path':'AGENTS.md','text':'Shared guidance'},{'path':'CLAUDE.md','text':'Shared guidance'}]}))
 page.locator('#snapshot').set_input_files(str(duplicate));expect(page.locator('#warnings')).to_contain_text('Identical instructions');page.locator('#search').fill('AGENTS');page.locator('#warnings [data-context-path="CLAUDE.md"]').click();expect(page.locator('#inspector h2')).to_have_text('CLAUDE.md');assert page.locator('#search').input_value()=='';page.locator('#demo').click()
 empty=Path(tmp.name)/'empty.json';empty.write_text(json.dumps({'schema':1,'project':'New workspace','files':[]}))
 page.locator('#snapshot').set_input_files(str(empty));expect(page.locator('#doctor')).to_contain_text('Optional starting point');page.locator('#doctor summary').click()
 with page.expect_download() as draft_dl:page.locator('#download-starter').click()
 assert draft_dl.value.suggested_filename=='contextcanvas-AGENTS.starter.md';assert '[Add the actual build/test commands' in Path(draft_dl.value.path()).read_text()
 page.locator('#demo').click();expect(page.locator('#doctor')).to_contain_text('Existing guidance');assert not page.locator('#download-starter').count()
 budget=Path(tmp.name)/'budget.json';budget.write_text(json.dumps({'schema':1,'project':'Budget fixture','files':[{'path':'AGENTS.md','text':'x'*900},{'path':'src/AGENTS.md','text':'y'*500}]}))
 page.locator('#snapshot').set_input_files(str(budget));expect(page.locator('#total')).to_have_text('2');page.get_by_role('button',name='Codex').click();page.locator('#scope').fill('src');page.locator('#scope').press('Tab');page.locator('#budget-limit').fill('1');page.locator('#budget-limit').press('Tab');expect(page.locator('#budget-content')).to_contain_text('376 B beyond');expect(page.locator('#budget-content')).to_contain_text('Partially fits')
 page.locator('#budget-content [data-context-path="src/AGENTS.md"]').first.click();expect(page.locator('#inspector .path')).to_have_text('src/AGENTS.md');page.get_by_role('button',name='Claude Code').click();expect(page.locator('#budget-controls')).to_be_hidden();page.get_by_role('button',name='Codex').click();page.locator('#budget-limit').fill('32');page.locator('#budget-limit').press('Tab');page.locator('#demo').click()
 # Keyboard activation re-renders the view; focus must stay on the equivalent control, not fall back to <body>.
 focused=lambda: page.evaluate("(document.activeElement.dataset.agent||document.activeElement.dataset.path||document.activeElement.tagName)")
 page.locator('#agents [data-agent="Claude Code"]').focus();page.keyboard.press('Enter');assert focused()=='Claude Code',focused()
 page.locator('#map [data-path="CLAUDE.md"]').focus();page.keyboard.press('Enter');assert focused()=='CLAUDE.md',focused();expect(page.locator('#inspector h2')).to_have_text('CLAUDE.md')
 page.locator('[data-view="matrix"]').click();page.locator('#matrix [data-path="README.md"]').focus();page.keyboard.press('Enter');assert focused()=='README.md',focused();page.locator('[data-view="map"]').click();page.get_by_role('button',name='Codex').click()
 page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(Path(tmp.name)/'mobile.png'),full_page=True);assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');assert not errors,errors;assert not [x for x in requests if x.startswith(('http://','https://'))],requests;b.close()
print('PASS: CLI hidden files and symlink exclusion; browser demo, agent lens, evidence, matrix, search, scope, snapshot, escaped content, audit download, folder picker, reset, duplicate findings, doctor draft, budget scenario, no network requests throughout, mobile width')
