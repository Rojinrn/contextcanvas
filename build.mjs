// Builds the single-file index.html from src/. Deterministic: same sources, same output.
// This simple bundler only supports the known layout: single-line imports and top-level exports.
import {readFileSync, writeFileSync} from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const MODULES = ['src/core.mjs', 'src/demo.mjs', 'src/view.mjs', 'src/ui.mjs'];
const sources = MODULES.map(p => [p, read(p).replace(/^import .*?;\n/gm, '').replace(/^export /gm, '')]);

// The modules share one script scope once concatenated, so a top-level name may be declared once.
const declared = new Map();
for (const [path, source] of sources) {
  for (const m of source.matchAll(/^(?:async )?(?:const|let|var|function\*?|class) ([A-Za-z_$][\w$]*)/gm)) {
    if (declared.has(m[1])) throw Error(`Top-level name "${m[1]}" is declared in both ${declared.get(m[1])} and ${path}`);
    declared.set(m[1], path);
  }
}

const js = sources.map(([, source]) => source).join('\n');
// Replacement functions avoid special "$" patterns in String.replace.
writeFileSync(
  new URL('index.html', import.meta.url),
  read('src/index.html').replace('/*CSS*/', () => read('src/style.css')).replace('/*JS*/', () => js)
);
