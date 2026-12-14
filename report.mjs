import {open, readFile, realpath, lstat, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

const DATA_SLOT = '<!--CONTEXTCANVAS_PROJECT_DATA-->';

export async function renderReport(project, agent) {
  const template = await readFile(new URL('index.html', import.meta.url), 'utf8');
  if (!template.includes(DATA_SLOT)) throw Error('The HTML template is out of date. Run npm run build in the ContextCanvas checkout.');
  // A JSON data block is inert, but the HTML parser still recognizes a closing script tag.
  // Escape every opening angle bracket so payload data cannot change the HTML parser's state.
  const data = JSON.stringify({...project, agent}).replace(/</g, '\\u003c');
  return template.replace(DATA_SLOT, () => `<script type="application/json" id="project-data">${data}</script>`);
}

async function makeReportDirectory() {
  const parent = await realpath(tmpdir());
  for (let dir = parent; ; dir = dirname(dir)) {
    const inRepository = await lstat(join(dir, '.git')).then(() => true, error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    });
    if (inRepository) throw Error('The system temporary directory is inside a Git repository. Set a different temporary directory or pass --output.');
    if (dir === dirname(dir)) break;
  }
  return mkdtemp(join(parent, 'contextcanvas-'));
}

export async function saveReport(html, output) {
  const directory = output ? null : await makeReportDirectory();
  const path = output ?? join(directory, 'report.html');
  let created = false;
  try {
    const file = await open(path, 'wx', 0o600);
    created = true;
    try {
      await file.writeFile(html, 'utf8');
    } finally {
      await file.close();
    }
    return path;
  } catch (error) {
    if (directory || created) {
      await rm(directory ?? path, {recursive: Boolean(directory), force: true}).catch(() => {});
    }
    throw error;
  }
}
