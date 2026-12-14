#!/usr/bin/env node
import {readFile, realpath} from 'node:fs/promises';
import {basename, extname, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs, stripVTControlCharacters} from 'node:util';
import {AGENTS, analyze} from './src/core.mjs';
import {scanProject, MAX_ENTRIES} from './scanner.mjs';
import {renderReport, saveReport} from './report.mjs';
import {openBrowser} from './open-browser.mjs';
import {readContracts, evaluateContracts} from './contracts.mjs';

const agents = new Map(AGENTS.map(name => [name.split(' ', 1)[0].toLowerCase(), name]));

const help = `ContextCanvas

Usage: contextcanvas [project-directory] [options]

Scans the current directory by default and opens a private, offline HTML report.

  --agent <codex|claude|cursor>  Initial agent (default: codex)
  --check <contract.json>      Verify static context contracts; no browser or report
  --no-open                    Generate the report without opening the browser
  --output <path.html>         Save to a new .html or .htm file
  --help, -h                   Show this help
  --version, -v                Show the package version

Relative project and output paths are resolved from your current directory.
`;

export function parseOptions(args) {
  const {values, positionals} = parseArgs({
    args,
    allowPositionals: true,
    options: {
      agent: {type: 'string'},
      check: {type: 'string'},
      'no-open': {type: 'boolean'},
      output: {type: 'string'},
      help: {type: 'boolean', short: 'h'},
      version: {type: 'boolean', short: 'v'}
    }
  });
  if (positionals.length > 1) throw Error('Pass at most one project directory.');
  if (positionals[0] === '') throw Error('Project directory cannot be empty.');
  if (!agents.has(values.agent ?? 'codex')) throw Error('Unknown agent. Choose codex, claude or cursor.');
  if (values.output !== undefined && !['.html', '.htm'].includes(extname(values.output).toLowerCase())) {
    throw Error('--output must name a new .html or .htm file.');
  }
  if (values.check !== undefined && (!values.check || values.agent !== undefined || values.output !== undefined || values['no-open'])) {
    throw Error('--check requires a contract path and cannot be combined with --agent, --output or --no-open.');
  }
  return {project: positionals[0] ?? '.', output: values.output, agent: agents.get(values.agent ?? 'codex'),
    ...(values.check !== undefined ? {check: values.check} : {}),
    open: !values['no-open'], help: Boolean(values.help), version: Boolean(values.version)};
}

function printable(value) {
  return stripVTControlCharacters(value).replace(/[\p{Cc}\u2028\u2029]/gu, c => JSON.stringify(c).slice(1, -1));
}

function scanError(error) {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return 'Project directory does not exist.';
  if (['EACCES', 'EPERM'].includes(error.code)) return 'Permission denied while accessing the project directory.';
  return error.message;
}

async function main(args) {
  let options;
  try {
    options = parseOptions(args);
  } catch (error) {
    console.error(printable(error.message) + ' Run contextcanvas --help for usage.');
    return 1;
  }
  if (options.help) {
    process.stdout.write(help);
    return 0;
  }
  if (options.version) {
    const {version} = JSON.parse(await readFile(new URL('package.json', import.meta.url), 'utf8'));
    console.log(version);
    return 0;
  }

  let checks;
  if (options.check !== undefined) {
    try { checks = await readContracts(resolve(options.check)); }
    catch (error) {
      console.error('Invalid contract. ' + printable(error.message));
      return 1;
    }
  }
  const root = resolve(options.project);
  console.log(`ContextCanvas\n\nScanning ${printable(basename(root) || root)}…`);
  let project;
  try {
    project = await scanProject(root);
  } catch (error) {
    console.error(`Scan failed for ${printable(root)}. ${printable(scanError(error))}`);
    return 1;
  }

  if (checks) {
    try {
      const results = evaluateContracts(project, checks);
      console.log('\nContext contracts (static predictions, not runtime observations)');
      for (const result of results) {
        const scenario = result.agent + ' · ' + (result.cwd || '.') + (result.agent === 'claude' ? ' · ' + result.claudeMode : '');
        console.log(printable((result.pass ? 'PASS' : 'FAIL') + ' [' + scenario + '] ' + result.path));
        console.log(printable('  Expected: ' + result.expect + ' | Modeled: ' + result.actual + ' — ' + result.reason));
      }
      const failed = results.filter(result => !result.pass).length;
      console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed.');
      return failed ? 2 : 0;
    } catch (error) {
      console.error('Contract check inconclusive. ' + printable(error.message));
      return 1;
    }
  }

  let report;
  try {
    const html = await renderReport(project, options.agent);
    report = await saveReport(html, options.output && resolve(options.output));
  } catch (error) {
    const reason = error.code === 'EEXIST' ? 'The output file already exists.' : error.message;
    console.error(`Could not generate the report. ${printable(reason)}`);
    return 1;
  }

  const model = analyze(project.files);
  console.log(`\nContext files: ${model.artifacts.length}\nFindings:      ${model.warnings.length}`);
  const {limits} = project;
  if (project.skipped) {
    const reasons = [[limits.size, 'size limit'], [limits.count, 'file limit'], [limits.permissions, 'permissions'],
      [limits.unreadable, 'unreadable or changed'], [limits.symlinks, 'symbolic links']];
    console.log('Skipped:       ' + reasons.filter(([count]) => count).map(([count, label]) => `${count} ${label}`).join(', '));
  }
  if (limits.entryLimitReached) console.log(`Scan stopped visiting directories after ${MAX_ENTRIES.toLocaleString('en-US')} entries. Coverage is partial.`);
  console.log(`Report:        ${printable(report)}`);
  if (options.open) {
    console.log('\nOpening ContextCanvas in your browser…');
    try {
      await openBrowser(report);
    } catch (error) {
      console.error(`Could not open the browser. Open the saved report manually. ${printable(error.message)}`);
    }
  }
  return 0;
}

if (process.argv[1]) {
  // npm may invoke the CLI through a symlink in node_modules/.bin.
  if (pathToFileURL(await realpath(process.argv[1])).href === import.meta.url) {
    try {
      process.exitCode = await main(process.argv.slice(2));
    } catch (error) {
      console.error(`ContextCanvas failed. ${printable(error.message)}`);
      process.exitCode = 1;
    }
  }
}
