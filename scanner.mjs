import {constants} from 'node:fs';
import {lstat, open, opendir} from 'node:fs/promises';
import {basename, join, resolve} from 'node:path';
import {decodeUtf8, kind, MAX_BYTES, MAX_FILES, utf8Length} from './src/core.mjs';

export const MAX_ENTRIES = 50_000;
const EXCLUDED = new Set(['.git', 'node_modules', 'dist', 'build', '.venv', 'vendor']);
const PERMISSION_ERRORS = new Set(['EACCES', 'EPERM']);
const READ_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

async function readContextFile(path, info) {
  const file = await open(path, READ_FLAGS);
  try {
    const current = await file.stat();
    if (!current.isFile() || current.dev !== info.dev || current.ino !== info.ino) return {reason: 'unreadable'};
    if (current.size > MAX_BYTES) return {reason: 'size'};
    // Cap the bytes read even if the file grows after stat.
    const raw = Buffer.allocUnsafe(current.size + 1);
    let bytes = 0;
    while (bytes < raw.length) {
      const result = await file.read(raw, bytes, raw.length - bytes, bytes);
      if (result.bytesRead === 0) break;
      bytes += result.bytesRead;
    }
    if (bytes > current.size) return {reason: bytes > MAX_BYTES ? 'size' : 'unreadable'};
    const text = decodeUtf8(raw.subarray(0, bytes));
    // Keep the scanner inventory in agreement with the core's decoded-text limit.
    return utf8Length(text) > MAX_BYTES ? {reason: 'size'} : {text, bytes};
  } finally {
    await file.close();
  }
}

function readFailure(error) {
  if (PERMISSION_ERRORS.has(error.code)) return 'permissions';
  return error.code === 'ELOOP' ? 'symlinks' : 'unreadable';
}

export async function scanProject(directory = '.', {entryLimit = MAX_ENTRIES} = {}) {
  if (!Number.isInteger(entryLimit) || entryLimit < 1 || entryLimit > MAX_ENTRIES) {
    throw new RangeError(`The scan entry limit must be between 1 and ${MAX_ENTRIES}.`);
  }
  const root = resolve(directory);
  const started = Date.now();
  const stat = await lstat(root);
  if (stat.isSymbolicLink()) throw Error('Project directory is a symbolic link. Choose its real path.');
  if (!stat.isDirectory()) throw Error('Project path must be a directory.');

  const files = [];
  const limits = {maxEntries: entryLimit, size: 0, count: 0, permissions: 0, unreadable: 0, symlinks: 0,
    excluded: 0, unsupported: 0, entryLimitReached: false};
  let visited = 0;

  async function walk(dir, prefix = '') {
    const entries = [];
    try {
      const handle = await opendir(dir);
      for await (const entry of handle) {
        if (visited === entryLimit) {
          limits.entryLimitReached = true;
          break;
        }
        visited++;
        entries.push(entry);
      }
    } catch (error) {
      if (dir === root) throw error;
      limits[readFailure(error)]++;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (EXCLUDED.has(entry.name)) {
        limits.excluded++;
        continue;
      }
      if (entry.isSymbolicLink()) {
        limits.symlinks++;
        continue;
      }
      const path = join(dir, entry.name);
      const relativePath = prefix + entry.name;
      if (!entry.isDirectory() && (!entry.isFile() || !kind(relativePath))) {
        limits.unsupported++;
        continue;
      }
      if (entry.isFile() && files.length === MAX_FILES) {
        limits.count++;
        continue;
      }
      if (entry.isDirectory() && visited === entryLimit) {
        limits.entryLimitReached = true;
        continue;
      }
      try {
        const info = await lstat(path);
        if (info.isSymbolicLink()) limits.symlinks++;
        else if (entry.isDirectory() && info.isDirectory()) await walk(path, relativePath + '/');
        else if (!info.isFile() || !entry.isFile()) limits.unreadable++;
        else if (info.size > MAX_BYTES) limits.size++;
        else {
          const result = await readContextFile(path, info);
          if (result.reason) limits[result.reason]++;
          else files.push({path: relativePath, ...result});
        }
      } catch (error) {
        limits[readFailure(error)]++;
      }
    }
  }

  await walk(root);
  const {size, count, permissions, unreadable, symlinks} = limits;
  return {schema: 1, project: basename(root) || root, scannedAt: new Date(started).toISOString(),
    skipped: size + count + permissions + unreadable + symlinks, limits, files};
}
