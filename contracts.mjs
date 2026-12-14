import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {analyze, contextBudget, DEFAULT_CODEX_BUDGET, kind, safePath} from './src/core.mjs';

const agents = new Map([['codex', 'Codex'], ['claude', 'Claude Code'], ['cursor', 'Cursor rules']]);
const MAX_BYTES = 64 * 1024;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const allowed = (obj, keys) => Object.keys(obj).every(key => keys.includes(key));

export function validateContracts(input) {
  if (!record(input) || !allowed(input, ['schema', 'checks']) || input.schema !== 1 ||
      !Array.isArray(input.checks) || input.checks.length < 1 || input.checks.length > 100) {
    throw Error('Contract must have schema 1 and 1–100 checks.');
  }
  const scenarios = new Set();
  return input.checks.map((check, index) => {
    const fail = message => { throw Error('Check ' + (index + 1) + ': ' + message); };
    if (!record(check) || !allowed(check, ['agent', 'cwd', 'path', 'expect', 'claudeMode', 'budgetBytes'])) fail('invalid or unknown fields.');
    if (!agents.has(check.agent)) fail('agent must be codex, claude or cursor.');
    if (check.cwd !== '.' && !safePath(check.cwd)) fail('cwd must be . or a safe project-relative directory.');
    if (!kind(check.path)) fail('path must be a recognized project-relative context file.');
    if (!['Expected', 'On demand', 'Fits'].includes(check.expect)) fail('expect must be Expected, On demand or Fits.');
    if (Object.hasOwn(check, 'claudeMode') && (check.agent !== 'claude' || !['fallback', 'both', 'claude'].includes(check.claudeMode))) fail('invalid Claude mode.');
    if (check.expect === 'Fits' && (check.agent !== 'codex' || !/(^|\/)AGENTS(?:\.override)?\.md$/.test(check.path))) fail('Fits is only for Codex AGENTS instruction files.');
    if (Object.hasOwn(check, 'budgetBytes') && (check.expect !== 'Fits' || !Number.isSafeInteger(check.budgetBytes) ||
        check.budgetBytes < 0 || check.budgetBytes > 1024 * 1024)) fail('budgetBytes requires Fits and must be 0–1048576.');
    const cwd = check.cwd === '.' ? '' : check.cwd;
    const claudeMode = check.claudeMode ?? 'fallback';
    scenarios.add(JSON.stringify([cwd, claudeMode]));
    if (scenarios.size > 20) fail('at most 20 distinct working-directory and Claude-mode scenarios.');
    return {agent: check.agent, cwd, path: check.path, expect: check.expect, claudeMode,
      budgetBytes: check.budgetBytes ?? DEFAULT_CODEX_BUDGET};
  });
}

export async function readContracts(path) {
  const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > MAX_BYTES) throw Error('Contract must be a regular JSON file of at most 64 KiB.');
    const buffer = Buffer.alloc(MAX_BYTES + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const {bytesRead} = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset > MAX_BYTES) throw Error('Contract exceeds 64 KiB.');
    let parsed;
    try { parsed = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(buffer.subarray(0, offset))); }
    catch { throw Error('Contract is not valid UTF-8 JSON.'); }
    return validateContracts(parsed);
  } finally { await file.close(); }
}

// A passing assertion is about the bounded static model, never agent execution or obedience.
export function evaluateContracts(project, checks) {
  if (project.skipped || project.limits.entryLimitReached) {
    throw Error('Incomplete scan: skipped files or entries. No contract result can be trusted.');
  }
  const models = new Map();
  return checks.map(check => {
    const key = JSON.stringify([check.cwd, check.claudeMode]);
    if (!models.has(key)) models.set(key, analyze(project.files, {cwd: check.cwd, claudeMode: check.claudeMode}));
    const model = models.get(key);
    const agent = agents.get(check.agent);
    const artifact = model.artifacts.find(a => a.path === check.path);
    let actual = 'Not in inventory';
    let reason = 'The path is absent from the recognized scan inventory.';
    if (artifact) {
      const link = artifact.links[agent];
      actual = link.status;
      reason = link.reason;
      if (check.expect === 'Fits' && link.status === 'Expected') {
        const entry = contextBudget(model, agent, check.budgetBytes).codex.entries.find(e => e.path === check.path);
        actual = entry?.fit ?? 'Not in modeled chain';
        reason = entry ? entry.within + ' of ' + entry.bytes + ' file bytes within assumed ' + check.budgetBytes + '-byte limit.' : 'No modeled instruction chain entry.';
      }
    }
    return {...check, actual, reason, pass: actual === check.expect};
  });
}
