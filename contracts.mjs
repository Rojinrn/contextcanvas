import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {validateContracts, MAX_CONTRACT_BYTES as MAX_BYTES} from './src/contracts.mjs';
export {validateContracts, evaluateContracts} from './src/contracts.mjs';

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
