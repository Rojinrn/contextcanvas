import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {analyze,contextBudget,setupAdvice} from '../src/core.mjs';

test('self-dogfood: scanner and resolver agree on tracked project guidance',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const tmp=await mkdtemp(join(tmpdir(),'contextcanvas-self-'));
 try{
  const path=join(tmp,'snapshot.json');
  execFileSync(process.execPath,[join(root,'scan.mjs'),root,path],{cwd:root});
  const snapshot=JSON.parse(await readFile(path,'utf8'));
  const model=analyze(snapshot.files);
  const a=model.artifacts.find(x=>x.path==='AGENTS.md');
  assert.ok(a?.text.includes('Research before implementation'),'Contributor research policy must be present in integrated guidance');
  assert.equal(a.links.Codex.status,'Expected');
  assert.equal(a.links['Claude Code'].status,'Expected');
  assert.ok(model.references.some(r=>r.from==='CLAUDE.md'&&r.to==='AGENTS.md'&&r.status==='Found'));
  assert.ok(model.artifacts.some(x=>x.path==='.agents/skills/context-rule-review/SKILL.md'));
  assert.equal(setupAdvice(model,'Codex').draft,null);
  assert.equal(setupAdvice(model,'Claude Code').draft,null);
  const budget=contextBudget(model,'Codex');
  assert.equal(budget.codex.beyond,0);
  assert.equal(budget.codex.requested,new TextEncoder().encode(a.text).length);
  // Print counts only, never raw snapshot contents. This is a static self-scan, not a live agent test.
  console.log('SELF_SCAN '+JSON.stringify({artifacts:model.artifacts.length,references:model.references.length,findings:model.warnings.length,codexExpectedBytes:budget.codex.requested,claudeExpectedBytes:contextBudget(model,'Claude Code').totals.Expected}));
 }finally{await rm(tmp,{recursive:true,force:true});}
});
