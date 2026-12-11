// Local CLI scanner: writes a private snapshot of recognized context files.
// Reads files only; never executes them. Symbolic links are skipped, not followed.
import {readdir, readFile, stat, lstat, writeFile} from 'node:fs/promises';
import {resolve, relative, basename, sep} from 'node:path';
import {kind, decodeUtf8, MAX_BYTES, MAX_FILES} from './src/core.mjs';

const root = resolve(process.argv[2] || '.');
const out = process.argv[3];
if (!out) {
  console.error('Usage: node scan.mjs /path/to/project /path/to/snapshot.json');
  process.exit(1);
}
if (!(await stat(root)).isDirectory()) throw Error('Project must be a directory');

const files = [];
let skipped = 0;
let visited = 0;

async function walk(dir) {
  for (const e of (await readdir(dir, {withFileTypes: true})).sort((a, b) => a.name.localeCompare(b.name))) {
    if (++visited > 50000) throw Error('Scan exceeds 50,000 entries; select smaller root');
    if (['.git', 'node_modules', 'dist', 'build', '.venv', 'vendor'].includes(e.name)) continue;
    const p = resolve(dir, e.name);
    if (e.isSymbolicLink()) {
      skipped++;
      continue;
    }
    if (e.isDirectory()) {
      await walk(p);
      continue;
    }
    const rel = relative(root, p).split(sep).join('/');
    if (!e.isFile() || !kind(rel)) continue;
    if (files.length >= MAX_FILES || (await lstat(p)).size > MAX_BYTES) {
      skipped++;
      continue;
    }
    const buf = await readFile(p);
    if (buf.length > MAX_BYTES) {
      skipped++;
      continue;
    }
    // The same decoder as the browser import; bytes is the measured raw size (snapshot schema 1, optional field).
    files.push({path: rel, bytes: buf.length, text: decodeUtf8(buf)});
  }
}

await walk(root);
// 'wx' refuses to overwrite an existing file; 0600 keeps the snapshot private to the user.
await writeFile(resolve(out), JSON.stringify({schema: 1, project: basename(root), skipped, files}, null, 2), {flag: 'wx', mode: 0o600});
console.log(`Saved ${files.length} artifacts (${skipped} skipped). Snapshot contains source text; keep private.`);
