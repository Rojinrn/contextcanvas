// T9: the CLI snapshot decodes and measures files the same way as the browser folder import
// (both call decodeUtf8 on the raw bytes) and records each file's raw size.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {analyze, contextBudget, decodeUtf8, rawSizeFits} from '../src/core.mjs';

const BYTE_FIXTURE = {
  'AGENTS.md': [0xEF, 0xBB, 0xBF, ...new TextEncoder().encode('# Guide\nRun tests.\n')],
  'src/AGENTS.override.md': [0xEF, 0xBB, 0xBF],
  'docs/unicode.md': [...new TextEncoder().encode('Grüße — 日本 🙂\n')],
  'docs/invalid.md': [...new TextEncoder().encode('Hello '), 0xF0, 0x90, 0x80, ...new TextEncoder().encode('World '), 0xC3, 0x28, 0xFF]
};

test('CLI snapshot: same decoder as the browser, raw sizes recorded and plausible', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cc-bytes-'));
  try {
    for (const [path, list] of Object.entries(BYTE_FIXTURE)) {
      await mkdir(join(dir, 'p', path, '..'), {recursive: true});
      await writeFile(join(dir, 'p', path), Buffer.from(list));
    }
    execFileSync(process.execPath, ['scan.mjs', join(dir, 'p'), join(dir, 'snap.json')], {stdio: 'pipe'});
    const snap = JSON.parse(await readFile(join(dir, 'snap.json'), 'utf8'));
    assert.equal(snap.schema, 1);
    for (const f of snap.files) {
      const raw = new Uint8Array(BYTE_FIXTURE[f.path]);
      assert.equal(f.text, decodeUtf8(raw), f.path);
      assert.equal(f.bytes, raw.length, f.path);
      assert.ok(rawSizeFits(f.text, f.bytes), f.path);
    }
    const byPath = Object.fromEntries(snap.files.map(f => [f.path, f]));
    assert.ok(byPath['AGENTS.md'].text.startsWith('﻿'));
    assert.equal(byPath['src/AGENTS.override.md'].text, '﻿');
    assert.equal(byPath['docs/invalid.md'].text, 'Hello �World �(�');
    // Raw bytes drive the Codex simulation: 22 + 3 bytes for root and the BOM-only override in src.
    const model = analyze(snap.files, {cwd: 'src'});
    const codex = contextBudget(model, 'Codex').codex;
    assert.deepEqual(codex.entries.map(e => [e.path, e.bytes, e.measured]), [['AGENTS.md', 22, 'raw'], ['src/AGENTS.override.md', 3, 'raw']]);
    // Invalid UTF-8: 18 raw bytes decode to text that re-encodes to 22 bytes (three U+FFFD of 3 bytes each).
    const invalid = contextBudget(model, 'Codex').ranked.find(r => r.path === 'docs/invalid.md');
    assert.deepEqual([invalid.rawBytes, invalid.textBytes, invalid.bytes], [18, 22, 18]);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});
