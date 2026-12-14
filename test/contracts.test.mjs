import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm, readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {validateContracts, evaluateContracts} from '../contracts.mjs';
import {MAX_BYTES} from '../src/core.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const skill = '.agents/skills/review/SKILL.md';
const check = {agent: 'codex', cwd: '.', path: 'AGENTS.md', expect: 'Expected'};
const manifest = (...checks) => ({schema: 1, checks});
const project = files => ({files, skipped: 0, limits: {entryLimitReached: false}});
const file = (path, text = 'fixture') => ({path, text});
const evaluate = (files, ...checks) => evaluateContracts(project(files), validateContracts(manifest(...checks)));

test('contracts detect missing skills, overrides, and different scopes without new rules', () => {
  const skillCheck = {...check, path: skill, expect: 'On demand'};
  const nested = {...check, cwd: 'src', path: 'src/AGENTS.md'};
  const files = [file('AGENTS.md'), file(skill), file('src/AGENTS.md')];
  assert.ok(evaluate(files, check, skillCheck, nested).every(r => r.pass));
  assert.equal(evaluate(files.filter(f => f.path !== skill), skillCheck)[0].actual, 'Not in inventory');
  assert.equal(evaluate([...files, file('AGENTS.override.md', '')], check)[0].actual, 'Skipped');
  assert.equal(evaluate(files, {...nested, cwd: '.'})[0].actual, 'Conditional');
  assert.equal(evaluate(files, {...check, agent: 'claude', claudeMode: 'claude'})[0].actual, 'Conditional');
});

test('Fits uses the existing Codex byte model, including partial and zero limits', () => {
  const files = [file('AGENTS.md', '12345678'), file('src/AGENTS.md', '1234')];
  const fits = {...check, cwd: 'src', path: 'src/AGENTS.md', expect: 'Fits'};
  assert.equal(evaluate(files, {...fits, budgetBytes: 12})[0].pass, true);
  assert.equal(evaluate(files, {...fits, budgetBytes: 10})[0].actual, 'Partially fits');
  assert.equal(evaluate(files, {...fits, budgetBytes: 0})[0].actual, 'Beyond limit');
});

test('rejects invalid contracts and fails closed on incomplete scans', () => {
  for (const bad of [null, {schema: 2, checks: [check]}, manifest(), manifest({...check, typo: true}),
    manifest({...check, path: '../AGENTS.md'}), manifest({...check, path: 'app.js'}),
    manifest({...check, cwd: '/root'}), manifest({...check, agent: 'other'}),
    manifest({...check, expect: 'Unknown'}), manifest({...check, budgetBytes: 1}),
    manifest({...check, expect: 'Fits', agent: 'claude'}), manifest({...check, claudeMode: 'both'}),
    manifest({...check, expect: 'Fits', budgetBytes: -1}), manifest(...Array.from({length: 21}, (_, i) => ({...check, cwd: 'dir' + i})))]) {
    assert.throws(() => validateContracts(bad));
  }
  const checks = validateContracts(manifest(check));
  assert.throws(() => evaluateContracts({...project([]), skipped: 1}, checks), /Incomplete scan/);
  assert.throws(() => evaluateContracts({...project([]), limits: {entryLimitReached: true}}, checks), /Incomplete scan/);
});

test('CLI contracts: exit codes, no report, no file contents, and incomplete coverage', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cc-contract-test-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const path = join(root, 'contract.json');
  const target = join(root, skill);
  await mkdir(dirname(target), {recursive: true});
  await writeFile(target, 'private fixture content');
  await writeFile(path, JSON.stringify(manifest({...check, path: skill, expect: 'On demand'})));
  const run = (...args) => spawnSync(process.execPath, [cli, '--check', path, ...args], {cwd: root, encoding: 'utf8'});
  const before = (await readdir(root)).sort();
  const pass = run();
  assert.equal(pass.status, 0, pass.stderr);
  assert.match(pass.stdout, /PASS.*review\/SKILL\.md/);
  assert.doesNotMatch(pass.stdout, /private fixture content|Report:|Opening/);
  assert.deepEqual((await readdir(root)).sort(), before);
  await rm(target);
  const fail = run();
  assert.equal(fail.status, 2, fail.stderr);
  assert.match(fail.stdout, /Not in inventory/);
  assert.equal(run('--output', 'report.html').status, 1);
  assert.equal(run('--agent', 'codex').status, 1);
  await writeFile(join(root, 'AGENTS.md'), Buffer.alloc(MAX_BYTES + 1));
  assert.equal(run().status, 1);
  assert.match(run().stderr, /Incomplete scan/);
  await writeFile(path, '{bad');
  assert.equal(run().status, 1);
  await writeFile(path, Buffer.alloc(65537));
  assert.equal(run().status, 1);
});
