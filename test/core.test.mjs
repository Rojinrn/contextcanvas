import {test} from 'node:test';import assert from 'node:assert/strict';
import {analyze,kind,metadata,imports,audit,MAX_BYTES,setupAdvice} from '../src/core.mjs';import {DEMO} from '../src/demo.mjs';
const file=(path,text='guide')=>({path,text});const get=(m,p,a='Codex')=>m.artifacts.find(x=>x.path===p).links[a];
test('recognized paths and traversal rejection',()=>{assert.equal(kind('docs/intro.md'),'Knowledge');assert.equal(kind('../AGENTS.md'),null);assert.equal(kind('.env'),null);assert.equal(kind('node_modules/x/AGENTS.md'),null);assert.equal(kind('a/.claude/skills/x/SKILL.md'),'Skill');});
test('Codex directory scope and override',()=>{const m=analyze(DEMO,{cwd:'src/ui'});assert.equal(get(m,'AGENTS.md').status,'Expected');assert.equal(get(m,'src/ui/AGENTS.md').status,'Skipped');assert.equal(get(m,'src/ui/AGENTS.override.md').status,'Expected');assert.equal(get(analyze(DEMO),'src/ui/AGENTS.md').status,'Conditional');});
test('empty override does not shadow',()=>{assert.equal(get(analyze([file('AGENTS.md'),file('AGENTS.override.md',' ')]),'AGENTS.md').status,'Expected');});
test('Claude fallback mode and both mode',()=>{const a=[file('AGENTS.md'),file('CLAUDE.md')];assert.equal(get(analyze(a),'AGENTS.md','Claude Code').status,'Conditional');assert.equal(get(analyze(a,{claudeMode:'both'}),'AGENTS.md','Claude Code').status,'Expected');assert.equal(get(analyze(a.slice(0,1)),'AGENTS.md','Claude Code').status,'Expected');});
test('Claude hidden instruction path',()=>{assert.equal(get(analyze([file('.claude/CLAUDE.md')]),'.claude/CLAUDE.md','Claude Code').status,'Expected');});
test('Claude imports and missing target',()=>{const m=analyze(DEMO);assert.equal(get(m,'docs/architecture.md','Claude Code').status,'Expected');assert.ok(m.warnings.some(w=>w.message.includes('missing.md')));assert.equal(get(m,'docs/product.md','Claude Code').status,'On demand');});
test('recursive imports, cycles and depth',()=>{const m=analyze([file('CLAUDE.md','@docs/a.md'),file('docs/a.md','@b.md'),file('docs/b.md','@a.md\n@c.md'),file('docs/c.md','@d.md'),file('docs/d.md','@e.md'),file('docs/e.md')]);assert.equal(get(m,'docs/d.md','Claude Code').status,'Expected');assert.equal(get(m,'docs/e.md','Claude Code').status,'On demand');assert.ok(m.warnings.some(w=>w.message.includes('cycle')));});
test('ignores fenced and external imports',()=>{const i=imports(file('CLAUDE.md','```md\n@x.md\n```\n@../../private.md\n@docs/a.md'));assert.deepEqual(i.map(x=>x.target),[null,'docs/a.md']);});
test('Cursor rules scalar modes',()=>{const m=analyze(DEMO);assert.equal(get(m,'.cursor/rules/quality.mdc','Cursor rules').status,'Expected');assert.equal(get(m,'.cursor/rules/ui.mdc','Cursor rules').status,'Conditional');assert.match(get(m,'.cursor/rules/ui.mdc','Cursor rules').reason,/src\/ui/);});
test('skill metadata validation',()=>{assert.deepEqual(metadata('---\nname: "review"\n---\nBody'),{name:'review'});assert.ok(analyze([file('.agents/skills/x/SKILL.md')]).warnings.some(w=>w.message.includes('metadata')));});
test('deduplicate and cap file size',()=>{const m=analyze([file('AGENTS.md'),file('AGENTS.md','other'),file('README.md','é'.repeat(MAX_BYTES))]);assert.equal(m.artifacts.length,1);});
test('audit omits contents and arbitrary reasons',()=>{const m=analyze([file('AGENTS.md','TOP_SECRET_EXAMPLE'),file('.cursor/rules/test.mdc','---\nalwaysApply: false\ndescription: TOP_SECRET_EXAMPLE\n---')]);assert.ok(!JSON.stringify(audit(m)).includes('TOP_SECRET_EXAMPLE'));});
test('no telemetry claims and invalid scope rejected',()=>{assert.throws(()=>analyze(DEMO,{cwd:'../'}));assert.ok(analyze(DEMO).artifacts.every(a=>Object.values(a.links).every(x=>x.status!=='Observed')));});

test('reference inventory records directions, source lines and uncertainty without asserting activation',()=>{
 const m=analyze([file('CLAUDE.md','# Guide\n@docs/a.md\n@docs/missing.md\n@../external.md\n\x60\x60\x60md\n@docs/ignored.md\n\x60\x60\x60'),file('docs/a.md','@../CLAUDE.md'),file('docs/unloaded.md','@a.md')]);
 assert.deepEqual(m.references.filter(r=>r.from==='CLAUDE.md').map(({to,line,status})=>({to,line,status})),[{to:'docs/a.md',line:2,status:'Found'},{to:'docs/missing.md',line:3,status:'Not in inventory'},{to:null,line:4,status:'Outside supported scope'}]);
 assert.equal(m.references.filter(r=>r.to==='docs/a.md'&&r.status==='Found').length,2);
 assert.equal(get(m,'docs/unloaded.md','Claude Code').status,'On demand');
 assert.ok(!JSON.stringify(audit(m)).includes('references'));
});

test('identical nonempty instruction copies form one finding, including BOM and CRLF variants',()=>{
 const m=analyze([file('AGENTS.md','# Guide\nRun tests.'),file('CLAUDE.md','\uFEFF# Guide\r\nRun tests.'),file('src/AGENTS.md','# Guide\nRun tests.')]);
 const matches=m.warnings.filter(w=>w.relatedPaths);
 assert.equal(matches.length,1);
 assert.deepEqual(matches[0].relatedPaths,['AGENTS.md','CLAUDE.md','src/AGENTS.md']);
 assert.match(matches[0].message,/does not establish duplicate runtime loading/);
 assert.equal(get(m,'CLAUDE.md','Claude Code').status,'Expected');
 assert.ok(!JSON.stringify(audit(m)).includes('Run tests.'));
 assert.ok(!JSON.stringify(audit(m)).includes('relatedPaths'));
});
test('distinct instructions, empty files, wrappers and other artifact kinds are not duplicate findings',()=>{
 const m=analyze([file('AGENTS.md','# Guide'),file('CLAUDE.md','@AGENTS.md'),file('src/AGENTS.md','# Guide '),file('a/AGENTS.md',' '),file('b/AGENTS.md',' '),file('docs/guide.md','# Guide'),file('.cursor/rules/guide.mdc','# Guide')]);
 assert.equal(m.warnings.filter(w=>w.relatedPaths).length,0);
});
test('independent identical instruction groups remain separate and order independent',()=>{
 const f=[file('z/AGENTS.md','B'),file('CLAUDE.md','A'),file('AGENTS.md','A'),file('a/AGENTS.md','B')];
 const groups=m=>m.warnings.filter(w=>w.relatedPaths).map(w=>w.relatedPaths).sort((a,b)=>a[0].localeCompare(b[0]));
 assert.deepEqual(groups(analyze(f)),[['AGENTS.md','CLAUDE.md'],['a/AGENTS.md','z/AGENTS.md']].sort((a,b)=>a[0].localeCompare(b[0])));
 assert.deepEqual(groups(analyze(f)),groups(analyze(f.slice().reverse())));
});

test('doctor offers an optional separate draft only for a new relevant inventory',()=>{
 const m=analyze([file('README.md')]);const a=setupAdvice(m,'Codex');
 assert.equal(a.status,'Optional starting point');assert.equal(a.draft.target,'AGENTS.md');assert.equal(a.draft.filename,'contextcanvas-AGENTS.starter.md');assert.match(a.draft.text,/actual build\/test commands/);
 assert.equal(setupAdvice(analyze([],{claudeMode:'claude'}),'Claude Code').draft.target,'CLAUDE.md');
 assert.equal(setupAdvice(m,'Claude Code').draft.target,'AGENTS.md');
 assert.equal(setupAdvice(m,'Cursor rules').draft.target,'AGENTS.md');
});
test('doctor respects root instruction precedence and does not suggest redundant Claude files',()=>{
 const m=analyze([file('AGENTS.md'),file('AGENTS.override.md')]);
 assert.deepEqual(setupAdvice(m,'Codex').paths,['AGENTS.override.md']);
 assert.equal(setupAdvice(m,'Codex').draft,null);
 assert.deepEqual(setupAdvice(analyze([file('AGENTS.md')]),'Claude Code').paths,['AGENTS.md']);
 assert.equal(setupAdvice(analyze([file('AGENTS.md')]),'Claude Code').draft,null);
});
test('doctor recommends review instead of replacing empty, scoped or conditional guidance',()=>{
 for(const [m,agent] of [
  [analyze([file('AGENTS.md',' ')]),'Codex'],
  [analyze([file('AGENTS.md')],{claudeMode:'claude'}),'Claude Code'],
  [analyze([file('src/AGENTS.md')],{cwd:'src'}),'Codex'],
  [analyze([file('.cursor/rules/test.mdc','---\nalwaysApply: true\n---\nTest')]),'Cursor rules'],
  [analyze([file('.claude/CLAUDE.md',' ')]),'Claude Code']
 ]){const a=setupAdvice(m,agent);assert.equal(a.status,'Review existing setup');assert.equal(a.draft,null);}
});
test('doctor is advisory and does not alter model or audit schema',()=>{
 const m=analyze(DEMO),before=JSON.stringify(m);for(const agent of ['Codex','Claude Code','Cursor rules'])setupAdvice(m,agent);
 assert.equal(JSON.stringify(m),before);assert.ok(!JSON.stringify(audit(m)).includes('starter'));assert.throws(()=>setupAdvice(m,'Other'));
});
