import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chmod, lstat, mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseOptions} from '../cli.mjs';
import {scanProject} from '../scanner.mjs';
import {MAX_BYTES, MAX_FILES} from '../src/core.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const cli = join(repository, 'cli.mjs');
const npm = process.env.npm_execpath;
const run = (args, options) => spawnSync(process.execPath, [cli, ...args], {encoding: 'utf8', ...options});

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'cc-cli-test-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  return dir;
}

async function create(root, path, text = '') {
  const target = join(root, path);
  await mkdir(dirname(target), {recursive: true});
  await writeFile(target, text);
  return target;
}

function reportPath(stdout) {
  return /^Report:\s+(.+)$/m.exec(stdout)?.[1];
}

async function loadReport(path) {
  const html = await readFile(path, 'utf8');
  const block = /<script type="application\/json" id="project-data">([^<]+)<\/script>/.exec(html);
  assert.ok(block, 'Project payload must be one inert block with no raw HTML tags');
  return {html, project: JSON.parse(block[1])};
}

test('CLI argument parsing and help/version', () => {
  assert.deepEqual(parseOptions([]), {project: '.', output: undefined, agent: 'Codex', open: true, help: false, version: false});
  assert.deepEqual(parseOptions(['--agent=claude', '--no-open', '--output', 'my report.html', '--', '-my-project']),
    {project: '-my-project', output: 'my report.html', agent: 'Claude Code', open: false, help: false, version: false});
  for (const args of [['--nope'], ['--agent', 'unknown'], ['--agent'], ['one', 'two'], ['--output='], ['--output=notes.md']]) {
    const result = run(args);
    assert.equal(result.status, 1, JSON.stringify(args));
    assert.match(result.stderr, /--help/);
  }
  assert.match(run(['--help']).stdout, /Usage: contextcanvas/);
  assert.match(run(['--version']).stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('scans the current directory and safely embeds a standalone report in a private temporary directory', async t => {
  const dir = await temporary(t);
  const root = join(dir, 'Café 日本');
  const raw = '# Fixture\n\n</ScRiPt><div id="should-not-exist">inert</div><script type="text/plain">test</script>\n';
  await create(root, 'README.md', raw);
  await create(root, '.agents/skills/review/SKILL.md', '---\nname: review\ndescription: Check changes\n---\n');
  await create(root, '.cursor/rules/notes.mdc', '---\nalwaysApply: true\n---\n');
  const result = run(['--no-open'], {cwd: root, env: {...process.env, TMPDIR: dir, TMP: dir, TEMP: dir, NO_COLOR: '1'}});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Scanning Café 日本/);
  assert.match(result.stdout, /Context files:\s+3\s+Findings:\s+1/);
  assert.doesNotMatch(result.stdout, /Opening|\u001b/);
  const path = reportPath(result.stdout);
  assert.ok(path);
  const {html, project} = await loadReport(path);
  assert.equal(project.project, 'Café 日本');
  assert.equal(project.agent, 'Codex');
  assert.ok(Number.isFinite(Date.parse(project.scannedAt)));
  assert.equal(project.files.find(f => f.path === 'README.md')?.text, raw);
  assert.ok(!html.includes(raw));
  assert.deepEqual((await readdir(root)).sort(), ['.agents', '.cursor', 'README.md']);
  if (process.platform !== 'win32') {
    assert.equal((await lstat(dirname(path))).mode & 0o777, 0o700);
    assert.equal((await lstat(path)).mode & 0o777, 0o600);
  }
});

test('explicit relative project and output paths, empty inventory, and clear failures', async t => {
  const dir = await temporary(t);
  const project = 'Empty project 西';
  const output = 'My report ü.htm';
  const path = join(dir, output);
  await mkdir(join(dir, project));
  const args = [project, '--agent', 'cursor', '--output', output, '--no-open'];
  const result = run(args, {cwd: dir});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Context files:\s+0\s+Findings:\s+1/);
  assert.equal(await readFile(reportPath(result.stdout), 'utf8'), await readFile(path, 'utf8'));
  const {html, project: data} = await loadReport(path);
  assert.equal(data.project, project);
  assert.equal(data.agent, 'Cursor rules');
  assert.deepEqual(data.files, []);
  const exists = run(args, {cwd: dir});
  assert.equal(exists.status, 1);
  assert.match(exists.stderr, /output file already exists/);
  assert.equal(await readFile(path, 'utf8'), html);

  for (const [invalid, message] of [['does not exist', /directory does not exist/], [output, /must be a directory/]]) {
    const failure = run([invalid, '--no-open'], {cwd: dir});
    assert.equal(failure.status, 1);
    assert.match(failure.stderr, message);
  }
  const badOutput = run([project, '--output', join('missing', 'report.html'), '--no-open'], {cwd: dir});
  assert.equal(badOutput.status, 1);
  assert.match(badOutput.stderr, /Could not generate the report/);
});

test('default output avoids a Git repository even when the temporary directory points inside it', async t => {
  const dir = await temporary(t);
  await mkdir(join(dir, '.git'));
  const result = run(['--no-open'], {cwd: dir, env: {...process.env, TMPDIR: dir, TMP: dir, TEMP: dir}});
  assert.equal(result.status, 1);
  assert.match(result.stderr, /temporary directory is inside a Git repository/);
  assert.deepEqual(await readdir(dir), ['.git']);
});

test('scanner shares classification, ignores symlinks and ordinary source, and accounts for limits', async t => {
  const dir = await temporary(t);
  const files = ['AGENTS.md', 'packages/AGENTS.override.md', 'CLAUDE.md', 'CLAUDE.local.md',
    '.agents/skills/scan/SKILL.md', '.claude/skills/scan/SKILL.md', '.cursor/skills/scan/SKILL.md',
    '.claude/rules/check.md', '.cursor/rules/check.mdc', 'docs/guide.md', 'README.md'];
  for (const path of files) await create(dir, path, 'Fixture');
  for (const name of ['.git', 'node_modules', 'dist', 'build', 'vendor', '.venv']) {
    await create(dir, name + '/AGENTS.md', 'Excluded text');
  }
  await create(dir, 'ordinary.js', 'ordinary source');
  await create(dir, '.agent-unsupported/config.md', 'unsupported');
  await create(dir, 'docs/too-big.md', Buffer.alloc(MAX_BYTES + 1));
  await create(dir, 'docs/decoded-too-big.md', Buffer.alloc(MAX_BYTES, 0xff));
  if (process.platform !== 'win32') {
    await symlink(join(dir, 'README.md'), join(dir, 'docs/linked.md'));
    await symlink(join(dir, 'docs'), join(dir, 'linked-docs'));
    await assert.rejects(scanProject(join(dir, 'linked-docs')), /symbolic link/);
  }

  const scan = await scanProject(dir);
  assert.deepEqual(scan.files.map(f => f.path).sort(), files.sort());
  assert.equal(scan.limits.size, 2);
  assert.equal(scan.limits.excluded, 6);
  assert.equal(scan.limits.unsupported, 2);
  assert.equal(scan.limits.symlinks, process.platform === 'win32' ? 0 : 2);
  assert.equal(scan.skipped, scan.limits.size + scan.limits.symlinks);

  const truncated = await scanProject(dir, {entryLimit: 2});
  assert.equal(truncated.limits.entryLimitReached, true);
  assert.ok(truncated.files.length <= 2);

  for (let i = 0; i < MAX_FILES; i++) await create(dir, `docs/cap-${i}.md`, 'Fixture');
  const capped = await scanProject(dir);
  assert.equal(capped.files.length, MAX_FILES);
  assert.ok(capped.limits.count >= files.length);
});

test('scanner can continue past a permissions failure', {skip: process.platform === 'win32' || process.getuid?.() === 0}, async t => {
  const dir = await temporary(t);
  const file = await create(dir, 'README.md', 'Unreadable');
  await create(dir, 'AGENTS.md', 'Readable');
  await chmod(file, 0);
  try {
    const scan = await scanProject(dir);
    assert.equal(scan.limits.permissions, 1);
    assert.deepEqual(scan.files.map(f => f.path), ['AGENTS.md']);
  } finally {
    await chmod(file, 0o600);
  }
});

test('browser launcher receives one encoded file URL and surfaces launcher failures', {skip: process.platform === 'win32'}, async t => {
  const dir = await temporary(t);
  const log = join(dir, 'args.json');
  const shim = await create(dir, 'xdg-open', '#!/usr/bin/env node\nrequire("node:fs").writeFileSync(process.env.TEST_OPEN_LOG, JSON.stringify(process.argv.slice(2)));\nprocess.exitCode = Number(process.env.TEST_OPEN_STATUS || 0);\n');
  await chmod(shim, 0o700);
  const path = join(dir, 'report & Café.html');
  const url = pathToFileURL(join(repository, 'open-browser.mjs')).href;
  const code = `import {openBrowser} from ${JSON.stringify(url)}; await openBrowser(process.argv[1], 'linux');`;
  const env = {...process.env, PATH: dir + ':' + process.env.PATH, TEST_OPEN_LOG: log};
  const launch = spawnSync(process.execPath, ['--input-type=module', '-e', code, path], {env, encoding: 'utf8'});
  assert.equal(launch.status, 0, launch.stderr);
  assert.deepEqual(JSON.parse(await readFile(log, 'utf8')), [pathToFileURL(path).href]);

  if (process.platform === 'linux') {
    await rm(log);
    const suppressed = run(['--no-open', '--output', path], {cwd: dir, env});
    assert.equal(suppressed.status, 0, suppressed.stderr);
    await assert.rejects(lstat(log), {code: 'ENOENT'});
    const automatic = run(['--output', join(dir, 'automatic.html')], {cwd: dir, env});
    assert.equal(automatic.status, 0, automatic.stderr);
    assert.deepEqual(JSON.parse(await readFile(log, 'utf8')), [pathToFileURL(reportPath(automatic.stdout)).href]);
    const fallback = run(['--output', join(dir, 'fallback.html')], {cwd: dir, env: {...env, TEST_OPEN_STATUS: '4'}});
    assert.equal(fallback.status, 0);
    assert.match(fallback.stderr, /Open the saved report manually/);
    await lstat(reportPath(fallback.stdout));
  }
  const failed = spawnSync(process.execPath, ['--input-type=module', '-e', code, path], {
    env: {...env, TEST_OPEN_STATUS: '4'}, encoding: 'utf8'
  });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /status 4/);
});

test('packed npm bin runs outside the checkout with no installed runtime dependencies', {skip: !npm}, async t => {
  const dir = await temporary(t);
  const project = join(dir, 'Unrelated project 東京');
  await create(project, 'AGENTS.md', '# Packed fixture');
  const install = join(dir, 'install');
  await create(install, 'package.json', '{"name":"test-install","version":"1.0.0","private":true}');
  const npmRun = (args, cwd) => execFileSync(process.execPath, [npm, '--cache', join(dir, 'cache'), ...args],
    {cwd, encoding: 'utf8', stdio: 'pipe'});
  const [pack] = JSON.parse(npmRun(['pack', '--ignore-scripts', '--json', '--pack-destination', dir], repository));
  const paths = pack.files.map(entry => entry.path);
  for (const path of ['cli.mjs', 'contracts.mjs', 'scanner.mjs', 'src/core.mjs', 'report.mjs', 'open-browser.mjs', 'index.html', 'THIRD_PARTY_NOTICES.txt']) {
    assert.ok(paths.includes(path), path + ' is missing from the package');
  }
  assert.ok(paths.every(path => !path.startsWith('test/') && !path.includes('.snapshot.')));
  assert.ok(!paths.includes('src/index.html'));
  npmRun(['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', join(dir, pack.filename)], install);
  assert.deepEqual((await readdir(join(install, 'node_modules'))).sort(), ['.bin', '.package-lock.json', 'contextcanvas']);
  const output = join(dir, 'packed.html');
  const installedBin = join(install, 'node_modules', '.bin', 'contextcanvas');
  const args = ['--no-open', '--output', output];
  const result = process.platform === 'win32'
    ? npmRun(['exec', '--prefix', install, '--offline', '--', 'contextcanvas', ...args, project], project)
    : execFileSync(installedBin, args, {cwd: project, encoding: 'utf8'});
  assert.match(result, /Context files:\s+1/);
  const packed = await loadReport(output);
  assert.equal(packed.project.project, 'Unrelated project 東京');
  assert.equal(packed.project.files[0].text, '# Packed fixture');
  const contract = await create(project, 'contract.json', JSON.stringify({schema: 1, checks: [{agent: 'codex', cwd: '.', path: 'AGENTS.md', expect: 'Fits'}]}));
  const checkArgs = ['--check', contract];
  const checked = process.platform === 'win32'
    ? npmRun(['exec', '--prefix', install, '--offline', '--', 'contextcanvas', ...checkArgs, project], project)
    : execFileSync(installedBin, checkArgs, {cwd: project, encoding: 'utf8'});
  assert.match(checked, /1 passed, 0 failed/);
});
