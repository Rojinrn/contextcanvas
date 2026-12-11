// Builds the single-file index.html from src/. Deterministic: same sources, same output.
// This simple bundler only supports the known layout: single-line imports and top-level exports.
import {readFileSync, writeFileSync} from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const js = ['src/core.mjs', 'src/demo.mjs', 'src/ui.mjs']
  .map(p => read(p).replace(/^import .*?;\n/gm, '').replace(/^export /gm, ''))
  .join('\n');
// Replacement functions avoid special "$" patterns in String.replace.
writeFileSync(
  new URL('index.html', import.meta.url),
  read('src/index.html').replace('/*CSS*/', () => read('src/style.css')).replace('/*JS*/', () => js)
);
