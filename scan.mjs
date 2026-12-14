// Legacy local snapshot command. Snapshots contain source text.
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {scanProject} from './scanner.mjs';

const [, , directory, output] = process.argv;
if (!output) {
  console.error('Usage: node scan.mjs /path/to/project /path/to/snapshot.json');
  process.exitCode = 1;
} else {
  try {
    const snapshot = await scanProject(directory);
    await writeFile(resolve(output), JSON.stringify(snapshot, null, 2), {flag: 'wx', mode: 0o600});
    const {files, skipped, limits} = snapshot;
    console.log(`Saved ${files.length} artifacts (${skipped} skipped). Snapshot contains source text; keep private.`);
    if (limits.entryLimitReached) console.warn('Entry limit reached. Some of the project was unvisited.');
  } catch (error) {
    console.error(`Snapshot failed: ${error.message}`);
    process.exitCode = 1;
  }
}
