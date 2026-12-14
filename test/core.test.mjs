import {test} from 'node:test';import assert from 'node:assert/strict';
import {analyze,codexBlank,decodeUtf8,rawSizeFits,kind,metadata,imports,audit,MAX_BYTES,setupAdvice,contextBudget,DEFAULT_CODEX_BUDGET,STATUSES,WARNING_CODES} from '../src/core.mjs';import {DEMO} from '../src/demo.mjs';
const file=(path,text='guide')=>({path,text});const get=(m,p,a='Codex')=>m.artifacts.find(x=>x.path===p).links[a];
test('recognized paths and traversal rejection',()=>{assert.equal(kind('docs/intro.md'),'Knowledge');assert.equal(kind('../AGENTS.md'),null);assert.equal(kind('.env'),null);assert.equal(kind('node_modules/x/AGENTS.md'),null);assert.equal(kind('a/.claude/skills/x/SKILL.md'),'Skill');});
test('Codex directory scope and override',()=>{const m=analyze(DEMO,{cwd:'src/ui'});assert.equal(get(m,'AGENTS.md').status,'Expected');assert.equal(get(m,'src/ui/AGENTS.md').status,'Skipped');assert.equal(get(m,'src/ui/AGENTS.override.md').status,'Expected');assert.equal(get(analyze(DEMO),'src/ui/AGENTS.md').status,'Conditional');});
test('Claude fallback mode and both mode',()=>{const a=[file('AGENTS.md'),file('CLAUDE.md')];assert.equal(get(analyze(a),'AGENTS.md','Claude Code').status,'Conditional');assert.equal(get(analyze(a,{claudeMode:'both'}),'AGENTS.md','Claude Code').status,'Expected');assert.equal(get(analyze(a.slice(0,1)),'AGENTS.md','Claude Code').status,'Expected');});
test('Claude hidden instruction path',()=>{assert.equal(get(analyze([file('.claude/CLAUDE.md')]),'.claude/CLAUDE.md','Claude Code').status,'Expected');});
test('Claude imports and missing target',()=>{const m=analyze(DEMO);assert.equal(get(m,'docs/architecture.md','Claude Code').status,'Expected');assert.ok(m.warnings.some(w=>w.message.includes('missing.md')));assert.equal(get(m,'docs/product.md','Claude Code').status,'Not auto-loaded');});
test('recursive imports, cycles and depth',()=>{const m=analyze([file('CLAUDE.md','@docs/a.md'),file('docs/a.md','@b.md'),file('docs/b.md','@a.md\n@c.md'),file('docs/c.md','@d.md'),file('docs/d.md','@e.md'),file('docs/e.md')]);assert.equal(get(m,'docs/d.md','Claude Code').status,'Expected');assert.equal(get(m,'docs/e.md','Claude Code').status,'Not auto-loaded');assert.ok(m.warnings.some(w=>w.message.includes('cycle')));});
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
 assert.equal(get(m,'docs/unloaded.md','Claude Code').status,'Not auto-loaded');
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

test('budget measures UTF-8 inventory text and groups by selected status',()=>{
 const m=analyze([file('AGENTS.md','é🙂'),file('docs/a.md','abcd'),file('src/AGENTS.md','x')]);
 const b=contextBudget(m,'Codex');
 assert.equal(b.total,11);assert.equal(b.totals.Expected,6);assert.equal(b.totals['Not auto-loaded'],4);assert.equal(b.totals['On demand'],0);assert.equal(b.totals.Conditional,1);
 assert.equal(b.ranked[0].path,'AGENTS.md');assert.equal(b.codex.limit,DEFAULT_CODEX_BUDGET);
});
test('Codex scenario follows root-to-leaf, override and scope, and shows partial overflow',()=>{
 const m=analyze([file('src/ui/AGENTS.md','xxx'),file('src/AGENTS.md','ignored'),file('AGENTS.md','12345'),file('src/AGENTS.override.md','6789'),file('other/AGENTS.md','unrelated')],{cwd:'src/ui'});
 const c=contextBudget(m,'Codex',7).codex;
 assert.deepEqual(c.entries.map(r=>[r.path,r.within,r.beyond,r.fit]),[['AGENTS.md',5,0,'Fits'],['src/AGENTS.override.md',2,2,'Partially fits'],['src/ui/AGENTS.md',0,3,'Beyond limit']]);
 assert.equal(c.requested,12);assert.equal(c.within,7);assert.equal(c.beyond,5);
});
test('budget handles exact fit, zero, empty inventory and invalid input',()=>{
 const m=analyze([file('AGENTS.md','123')]);
 assert.equal(contextBudget(m,'Codex',3).codex.beyond,0);
 assert.equal(contextBudget(m,'Codex',0).codex.entries[0].fit,'Beyond limit');
 assert.equal(contextBudget(analyze([]),'Codex',0).codex.requested,0);
 for(const n of [-1,1.5,NaN,Infinity])assert.throws(()=>contextBudget(m,'Codex',n));
 assert.throws(()=>contextBudget(m,'Other'));
});
test('other agents receive size breakdown, not a fictional limit; model and audit stay unchanged',()=>{
 const m=analyze([file('CLAUDE.md','@docs/a.md'),file('docs/a.md','é')]);const before=JSON.stringify(m);
 const c=contextBudget(m,'Claude Code');assert.equal(c.codex,null);assert.equal(c.totals.Expected,12);
 assert.equal(contextBudget(m,'Cursor rules').codex,null);assert.equal(JSON.stringify(m),before);
 assert.ok(!JSON.stringify(audit(m)).includes('budget'));
});

// Integration review regressions (2026-12-11).
test('identical import-only wrappers in different directories are not duplicate instruction findings',()=>{
 const m=analyze([file('AGENTS.md','Root guide'),file('CLAUDE.md','@AGENTS.md\n'),file('src/AGENTS.md','Src guide'),file('src/CLAUDE.md','\uFEFF@AGENTS.md\r\n')]);
 assert.equal(m.warnings.filter(w=>w.relatedPaths).length,0);
 // A wrapper that also carries its own prose is real duplicated text.
 const n=analyze([file('CLAUDE.md','@AGENTS.md\nShared rule'),file('src/CLAUDE.md','@AGENTS.md\nShared rule')]);
 assert.equal(n.warnings.filter(w=>w.relatedPaths).length,1);
});
test('Claude project rules without paths frontmatter are expected at launch; path-scoped and nested rules stay conditional',()=>{
 // Source: https://code.claude.com/docs/en/memory (reviewed 2026-12-11): rules without paths load at launch; paths-scoped rules load on matching file reads.
 const m=analyze([file('.claude/rules/style.md','Use tabs.'),file('.claude/rules/api.md','---\npaths:\n  - "src/api/**"\n---\nValidate input.'),file('.claude/rules/inline.md','---\npaths: src/**\n---\nx'),file('pkg/.claude/rules/nested.md','Nested rule.')]);
 assert.equal(get(m,'.claude/rules/style.md','Claude Code').status,'Expected');
 assert.equal(get(m,'.claude/rules/api.md','Claude Code').status,'Conditional');
 assert.equal(get(m,'.claude/rules/inline.md','Claude Code').status,'Conditional');
 assert.equal(get(m,'pkg/.claude/rules/nested.md','Claude Code').status,'Conditional');
 assert.equal(get(m,'.claude/rules/style.md','Codex').status,'Not auto-loaded');
});

// Codex selects one instruction file per directory by existence (AGENTS.override.md, then AGENTS.md) and reads it afterwards.
// Source: openai/codex codex-rs/core/src/agents_md.rs at ec29bc224d01685e84c0886f2aa2b204bfa5db63, L379-L394 and L198-L208.
test('an existing empty or whitespace-only AGENTS.override.md shadows AGENTS.md in its directory',()=>{
 for(const empty of ['',' ','\n\t\n']){
  const m=analyze([file('AGENTS.md','root guide'),file('AGENTS.override.md',empty)]);
  assert.equal(get(m,'AGENTS.md').status,'Skipped');
  assert.match(get(m,'AGENTS.md').reason,/AGENTS\.override\.md exists/);
  assert.equal(get(m,'AGENTS.override.md').status,'Skipped');
  assert.match(get(m,'AGENTS.override.md').reason,/still shadows AGENTS\.md/);
 }
});
test('override shadowing is per directory and only inside the selected scope',()=>{
 const files=[file('AGENTS.md','root'),file('src/AGENTS.md','src'),file('src/AGENTS.override.md',''),file('lib/AGENTS.md','lib')];
 const m=analyze(files,{cwd:'src'});
 assert.equal(get(m,'AGENTS.md').status,'Expected');
 assert.equal(get(m,'src/AGENTS.md').status,'Skipped');
 assert.equal(get(m,'src/AGENTS.override.md').status,'Skipped');
 assert.equal(get(m,'lib/AGENTS.md').status,'Conditional');
 // Outside the selected scope both stay Conditional; shadowing is not reported for directories Codex does not visit.
 const root=analyze(files);
 assert.equal(get(root,'src/AGENTS.md').status,'Conditional');
 assert.equal(get(root,'src/AGENTS.override.md').status,'Conditional');
 // A nonempty override still wins and an empty AGENTS.md without an override is still skipped.
 assert.equal(get(analyze([file('AGENTS.md','a'),file('AGENTS.override.md','b')]),'AGENTS.md').status,'Skipped');
 assert.equal(get(analyze([file('AGENTS.md',' ')]),'AGENTS.md').status,'Skipped');
});
test('budget and Doctor stay consistent when an empty override shadows AGENTS.md',()=>{
 const m=analyze([file('AGENTS.md','root guide'),file('AGENTS.override.md',''),file('src/AGENTS.md','src')],{cwd:'src'});
 const c=contextBudget(m,'Codex').codex;
 assert.deepEqual(c.entries.map(e=>e.path),['src/AGENTS.md']);
 assert.equal(c.requested,3);
 const advice=setupAdvice(m,'Codex');
 assert.equal(advice.status,'Review existing setup');
 assert.equal(advice.draft,null);
 assert.deepEqual(advice.paths,['AGENTS.md','AGENTS.override.md','src/AGENTS.md']);
 // Other agents are unaffected by the Codex override.
 assert.equal(get(m,'AGENTS.md','Claude Code').status,'Expected');
 assert.equal(get(m,'AGENTS.md','Cursor rules').status,'Expected');
});

// Claude project rules: Expected only when the limited parser can establish that the rule is not path-scoped.
// Source: https://code.claude.com/docs/en/memory (reviewed 2026-12-11): rules without paths load at launch.
test('Claude rules: unscoped only when front matter is absent or reliably has no paths key',()=>{
 const status=text=>get(analyze([file('.claude/rules/r.md',text)]),'.claude/rules/r.md','Claude Code').status;
 for(const text of [
  'No front matter.',
  '---\ndescription: Style rules\n---\nUse tabs.',
  '---\ndescription: >\n  Applies to all paths in the repo\n---\nx',
  '\uFEFF---\r\ndescription: CRLF and BOM\r\n---\r\nx'
 ])assert.equal(status(text),'Expected',JSON.stringify(text));
 for(const text of [
  '---\npaths:\n  - "src/api/**"\n---\nx',
  '---\npaths: src/**\n---\nx',
  '---\r\npaths: src/**\r\n---\r\nx',
  '\uFEFF---\npaths: src/**\n---\nx'
 ])assert.equal(status(text),'Conditional',JSON.stringify(text));
});
test('Claude rules: unsupported or ambiguous front matter is Unknown, never unconditional',()=>{
 const link=text=>get(analyze([file('.claude/rules/r.md',text)]),'.claude/rules/r.md','Claude Code');
 for(const text of [
  '---\n"paths": ["src/**"]\n---\nx',
  "---\n'paths': src/**\n---\nx",
  '---\n{paths: [src/**]}\n---\nx',
  '---\n  paths: src/**\n---\nx',
  '---\nbase: &b\n  paths: [src/**]\n<<: *b\n---\nx',
  '---\npaths: src/**\n--- \nx',
  '---\ndescription: never closed\nx',
  '--- \npaths: src/**\n---\nx'
 ]){const l=link(text);assert.equal(l.status,'Unknown',JSON.stringify(text));assert.match(l.reason,/could not determine/);}
 // Nested rule directories stay Conditional whatever their front matter says.
 assert.equal(get(analyze([file('pkg/.claude/rules/r.md','No front matter.')]),'pkg/.claude/rules/r.md','Claude Code').status,'Conditional');
});
test('Doctor counts unscoped Claude project rules as existing guidance, but not scoped, unknown or empty ones',()=>{
 const advice=(files,agent='Claude Code')=>setupAdvice(analyze(files),agent);
 const rulesOnly=advice([file('.claude/rules/style.md','Use tabs.')]);
 assert.equal(rulesOnly.status,'Existing guidance');
 assert.deepEqual(rulesOnly.paths,['.claude/rules/style.md']);
 assert.equal(rulesOnly.draft,null);
 assert.match(rulesOnly.message,/root instruction or project rule/);
 for(const text of ['---\npaths: src/**\n---\nx','---\n"paths": src/**\n---\nx',' ']){
  const a=advice([file('.claude/rules/r.md',text)]);
  assert.equal(a.status,'Review existing setup',JSON.stringify(text));
  assert.equal(a.draft,null);
 }
 // Instructions keep the existing message; rules do not affect other agents' advice.
 assert.doesNotMatch(advice([file('CLAUDE.md','x')]).message,/project rule/);
 assert.equal(advice([file('.claude/rules/style.md','Use tabs.')],'Codex').status,'Optional starting point');
});
test('Claude rules: explicit, escaped and non-mapping YAML keys are Unknown; ordinary metadata stays unscoped',()=>{
 const status=text=>get(analyze([file('.claude/rules/r.md',text)]),'.claude/rules/r.md','Claude Code').status;
 for(const text of [
  '---\n? paths\n: ["src/**"]\n---\nx',
  '---\n? "paths"\n: src/**\n---\nx',
  '---\n"pa\\x74hs": src/**\n---\nx',
  '---\n"p\\u0061ths": src/**\n---\nx',
  '---\n- paths\n---\nx',
  '---\n  name: a\n  ? paths\n  : x\n---\nx',
  '---\n  "p\\u0061ths": x\n---\nx'
 ])assert.equal(status(text),'Unknown',JSON.stringify(text));
 for(const text of [
  '---\n# A comment\ndescription: Style\n---\nx',
  '---\ndescription: >\n  "Quoted" text: with a colon\nname: style\n---\nx',
  '---\ndisable-model-invocation: true\n---\nx'
 ])assert.equal(status(text),'Expected',JSON.stringify(text));
});

// Status vocabulary: 'On demand' only for supported skill activation; 'Not auto-loaded' when no automatic loading is modeled.
test('On demand is reserved for skills an agent supports; other unmodeled files are Not auto-loaded',()=>{
 const m=analyze([file('AGENTS.md'),file('docs/a.md'),file('README.md'),
  file('.agents/skills/a/SKILL.md','---\nname: a\ndescription: d\n---'),
  file('.claude/skills/b/SKILL.md','---\nname: b\ndescription: d\n---'),
  file('.cursor/skills/c/SKILL.md','---\nname: c\ndescription: d\n---'),
  file('pkg/.agents/skills/d/SKILL.md','---\nname: d\ndescription: d\n---')]);
 assert.equal(get(m,'.agents/skills/a/SKILL.md','Codex').status,'On demand');
 assert.equal(get(m,'.claude/skills/b/SKILL.md','Claude Code').status,'On demand');
 assert.equal(get(m,'.cursor/skills/c/SKILL.md','Cursor rules').status,'On demand');
 assert.equal(get(m,'pkg/.agents/skills/d/SKILL.md','Codex').status,'Conditional');
 // A skill in another agent's directory is not a supported activation path for this agent.
 assert.equal(get(m,'.claude/skills/b/SKILL.md','Codex').status,'Not auto-loaded');
 assert.equal(get(m,'.agents/skills/a/SKILL.md','Claude Code').status,'Not auto-loaded');
 for(const agent of ['Codex','Claude Code','Cursor rules'])assert.equal(get(m,'docs/a.md',agent).status,'Not auto-loaded');
 // The reason must not suggest the agent cannot read the file.
 assert.match(get(m,'docs/a.md').reason,/can still read/);
 // Every status used anywhere is in the shared vocabulary; On demand only ever applies to skills.
 for(const a of [...m.artifacts,...analyze(DEMO).artifacts])for(const link of Object.values(a.links)){
  assert.ok(STATUSES.includes(link.status),link.status);
  if(link.status==='On demand')assert.equal(a.kind,'Skill',a.path);
 }
});
test('budget totals use the shared status vocabulary and add up to the total',()=>{
 const m=analyze(DEMO,{cwd:'src/ui'});
 for(const agent of ['Codex','Claude Code','Cursor rules']){
  const b=contextBudget(m,agent);
  assert.deepEqual(Object.keys(b.totals),STATUSES);
  assert.equal(Object.values(b.totals).reduce((x,y)=>x+y,0),b.total);
 }
});

// Audit schema 2: stable warning codes assigned where findings are generated, never parsed from messages.
const codeFixture=()=>analyze([
 file('CLAUDE.md','@docs/missing-SECRET_IMPORT.md\n@~/SECRET_HOME.md\n@docs/a.md'),
 file('docs/a.md','@b.md'),file('docs/b.md','@a.md'),
 file('.agents/skills/x/SKILL.md','---\nname: x\n---\nSECRET_SKILL_BODY'),
 file('AGENTS.md','SECRET_SHARED_TEXT'),file('.claude/CLAUDE.md','SECRET_SHARED_TEXT')
]);
test('every finding carries a stable code from the documented list',()=>{
 const m=codeFixture();
 const byCode=c=>m.warnings.filter(w=>w.code===c).map(w=>w.path);
 assert.deepEqual(byCode('import-target-missing'),['CLAUDE.md']);
 assert.deepEqual(byCode('import-outside-scope'),['CLAUDE.md']);
 assert.deepEqual(byCode('skill-metadata-incomplete'),['.agents/skills/x/SKILL.md']);
 assert.deepEqual(byCode('duplicate-instructions'),['.claude/CLAUDE.md']);
 assert.equal(byCode('import-cycle').length,1);
 assert.deepEqual(analyze([file('docs/a.md')]).warnings.map(w=>[w.code,w.path]),[['no-root-instructions',null]]);
 for(const model of [m,analyze(DEMO),analyze(DEMO,{cwd:'src/ui'})])for(const w of model.warnings)assert.ok(WARNING_CODES.includes(w.code),w.code);
 assert.equal(new Set(WARNING_CODES).size,WARNING_CODES.length);
});
test('audit schema 2 exports status, source, code and path only',()=>{
 const m=codeFixture(),out=audit(m),json=JSON.stringify(out);
 assert.equal(out.schema,2);
 assert.deepEqual(Object.keys(out),['schema','scope','claudeMode','artifacts','warnings','note']);
 for(const w of out.warnings){assert.deepEqual(Object.keys(w),['code','path']);assert.ok(WARNING_CODES.includes(w.code));}
 assert.equal(out.warnings.length,m.warnings.length);
 for(const a of out.artifacts){
  assert.deepEqual(Object.keys(a),['path','kind','links']);
  for(const l of Object.values(a.links)){assert.deepEqual(Object.keys(l),['status','source']);assert.ok(STATUSES.includes(l.status));}
 }
 // No contents, raw import strings, finding messages or free-text reasons.
 for(const secret of ['SECRET','@','Import cycle','Unresolved','Identical','reason','relatedPaths','message'])assert.ok(!json.includes(secret),secret);
 assert.ok(json.includes('Not auto-loaded'));
});
test('import-derived Claude predictions name the importing file; native ones do not',()=>{
 const m=analyze(DEMO);
 assert.equal(get(m,'docs/architecture.md','Claude Code').importedFrom,'CLAUDE.md');
 assert.equal(get(m,'AGENTS.md','Claude Code').importedFrom,'CLAUDE.md');
 assert.equal(get(m,'CLAUDE.md','Claude Code').importedFrom,undefined);
 assert.equal(get(analyze(DEMO,{claudeMode:'both'}),'AGENTS.md','Claude Code').importedFrom,undefined);
 for(const a of m.artifacts)for(const agent of ['Codex','Cursor rules'])assert.equal(a.links[agent].importedFrom,undefined);
 assert.ok(!JSON.stringify(audit(m)).includes('importedFrom'));
});

// T9: byte measurement. Codex reads raw bytes, cuts them at the budget and decodes with
// String::from_utf8_lossy (pinned source, docs/RULES.md). The app decodes with decodeUtf8 everywhere.
const bytes = list => new Uint8Array(list);

test('decodeUtf8 keeps a BOM and replaces invalid UTF-8 like a lossy decoder', () => {
  assert.equal(decodeUtf8(bytes([0xEF, 0xBB, 0xBF, 0x41])), '﻿A');
  assert.equal(decodeUtf8(bytes([0xEF, 0xBB, 0xBF])), '﻿');
  assert.equal(decodeUtf8(new TextEncoder().encode('Grüße — 日本 🙂')), 'Grüße — 日本 🙂');
  // The example in Rust's from_utf8_lossy documentation: a truncated 4-byte sequence becomes one U+FFFD.
  assert.equal(decodeUtf8(new Uint8Array([...new TextEncoder().encode('Hello '), 0xF0, 0x90, 0x80, ...new TextEncoder().encode('World')])), 'Hello �World');
  assert.equal(decodeUtf8(bytes([0xC3, 0x28])), '�(');
  assert.equal(decodeUtf8(bytes([0xFF])), '�');
  assert.equal(decodeUtf8(bytes([0xE2, 0x82])), '�');
});

test('raw size metadata is accepted only when the text could come from that many bytes', () => {
  assert.equal(rawSizeFits('abc', 3), true);
  assert.equal(rawSizeFits('﻿é', 5), true);
  for (const bad of ['3', -1, 1.5, NaN, Infinity, null, MAX_BYTES + 1, 4, 2]) assert.equal(rawSizeFits('abc', bad), false, String(bad));
  // One U+FFFD stands for 1 to 3 invalid bytes: 'Hello \xF0\x90\x80World' is 14 raw bytes, 14 re-encoded.
  const lossy = 'Hello �World';
  assert.equal(rawSizeFits(lossy, 12), true);
  assert.equal(rawSizeFits(lossy, 14), true);
  assert.equal(rawSizeFits(lossy, 11), false);
});

test('analyze keeps plausible raw sizes and ignores missing or implausible ones', () => {
  const m = analyze([
    {path: 'AGENTS.md', text: '﻿Run tests', bytes: 12},
    {path: 'CLAUDE.md', text: 'Legacy snapshot entry'},
    {path: 'docs/a.md', text: 'abc', bytes: 9999},
    {path: 'docs/b.md', text: 'abc', bytes: '3'}
  ]);
  const raw = Object.fromEntries(m.artifacts.map(a => [a.path, a.rawBytes]));
  assert.deepEqual(raw, {'AGENTS.md': 12, 'CLAUDE.md': null, 'docs/a.md': null, 'docs/b.md': null});
});

test('the Codex budget uses raw bytes when measured and says which bytes it used', () => {
  const text = 'x'.repeat(10) + '�';  // 10 + 3 re-encoded bytes, from 10 + 1 raw bytes
  const m = analyze([{path: 'AGENTS.md', text, bytes: 11}, {path: 'src/AGENTS.md', text: 'é'.repeat(5)}], {cwd: 'src'});
  const b = contextBudget(m, 'Codex', 14);
  const [root, src] = b.codex.entries;
  assert.deepEqual([root.bytes, root.measured, root.rawBytes, root.textBytes], [11, 'raw', 11, 13]);
  assert.deepEqual([src.bytes, src.measured, src.rawBytes, src.textBytes], [10, 'text', null, 10]);
  // 3 bytes remain for src/AGENTS.md: the cut falls inside the second two-byte 'é'.
  assert.deepEqual([src.within, src.fit, src.cutsCharacter], [3, 'Partially fits', true]);
  assert.equal(contextBudget(m, 'Codex', 15).codex.entries[1].cutsCharacter, false);
  // Unknown when replaced bytes make the raw layout uncertain.
  assert.equal(contextBudget(m, 'Codex', 5).codex.entries[0].cutsCharacter, null);
  assert.equal(b.total, 21);
});

test('the audit stays schema 2 without sizes or text', () => {
  const m = analyze([{path: 'AGENTS.md', text: '﻿secret guidance', bytes: 18}]);
  const out = JSON.stringify(audit(m));
  assert.equal(audit(m).schema, 2);
  assert.doesNotMatch(out, /rawBytes|textBytes|"bytes"|secret guidance/);
});

test('Codex emptiness follows Rust trim: a BOM-only file is not empty, a NEL-only file is', () => {
  assert.equal(codexBlank('\uFEFF'), false);
  assert.equal(codexBlank(' \t\r\n\u0085\u00A0\u3000'), true);
  assert.equal(codexBlank('\uFEFF\n'), false);
  const status = files => Object.fromEntries(analyze(files).artifacts.map(a => [a.path, a.links.Codex.status]));
  assert.deepEqual(status([{path: 'AGENTS.md', text: '\uFEFF'}]), {'AGENTS.md': 'Expected'});
  assert.deepEqual(status([{path: 'AGENTS.md', text: '\u0085\n'}]), {'AGENTS.md': 'Skipped'});
  // A BOM-only override is read (3 bytes) and still shadows AGENTS.md.
  assert.deepEqual(status([{path: 'AGENTS.md', text: 'Guide'}, {path: 'AGENTS.override.md', text: '\uFEFF', bytes: 3}]), {'AGENTS.md': 'Skipped', 'AGENTS.override.md': 'Expected'});
  const m = analyze([{path: 'AGENTS.override.md', text: '\uFEFF', bytes: 3}]);
  assert.equal(contextBudget(m, 'Codex').codex.requested, 3);
  // The Doctor still sees no guidance text in it and asks for a review rather than counting it as guidance.
  assert.equal(setupAdvice(analyze([{path: 'AGENTS.md', text: '\uFEFF'}]), 'Codex').status, 'Review existing setup');
});
