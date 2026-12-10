import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const js=['src/core.mjs','src/demo.mjs','src/ui.mjs'].map(p=>read(p).replace(/^import .*?;\n/gm,'').replace(/^export /gm,'')).join('\n');
writeFileSync(new URL('index.html',import.meta.url),read('src/index.html').replace('/*CSS*/',()=>read('src/style.css')).replace('/*JS*/',()=>js));
