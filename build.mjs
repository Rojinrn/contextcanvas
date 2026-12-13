// Bundle the browser entry point into the standalone HTML. No assets are fetched at runtime.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const {outputFiles: [script]} = await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['src/ui.mjs'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  minify: true,
  // Emit escaped multiline strings so vendor string whitespace stays intact.
  supported: {'template-literal': false},
  legalComments: 'eof',
  write: false
});

const notices = read('THIRD_PARTY_NOTICES.txt').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
// Replacement functions preserve literal dollar signs in the bundled source and notices.
const html = read('src/index.html')
  .replace('/*CSS*/', () => read('src/style.css'))
  .replace('/*LICENSES*/', () => notices)
  .replace('/*JS*/', () => script.text);
writeFileSync(new URL('index.html', import.meta.url), html);
