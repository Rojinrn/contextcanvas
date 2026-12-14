import {AGENTS, STATUSES, metadata} from './core.mjs';

// Display helpers for the browser UI. Pure functions of the analysis model, without DOM access, so
// they can be unit-tested in Node. They decide what to show: order, filters, the spectrum window,
// the instruction chain, the budget ruler and the findings summary. ui.mjs decides how to draw it.
// Activation rules live only in core.mjs; nothing here derives a prediction.

// One plain-language meaning per status, shared by the key, readout, table and budget.
export const STATUS_HELP = {
  'Expected': 'Predicted to load automatically for this agent and working directory.',
  'Conditional': 'May load only in some situations: another directory, matching files or settings.',
  'On demand': 'A skill this agent supports. It can be activated when relevant.',
  'Not auto-loaded': 'No automatic loading is modeled. The agent can still read it when asked.',
  'Skipped': 'Present but not used by the modeled rule: empty, or replaced by another file.',
  'Unknown': 'Could not be determined from the supported rules or file format.'
};
export const SHORT_AGENT = {'Codex': 'Codex', 'Claude Code': 'Claude', 'Cursor rules': 'Cursor'};
// Titles for the stable finding codes in core.mjs (WARNING_CODES).
export const FINDING_TITLES = {
  'import-target-missing': 'Import points to a missing file',
  'import-outside-scope': 'Import outside the scanned folder',
  'import-cycle': 'Import cycle',
  'skill-metadata-incomplete': 'Skill metadata incomplete',
  'duplicate-instructions': 'Identical instruction files',
  'no-root-instructions': 'No root instructions'
};
export const FILTER_IDS = ['all', 'loaded', 'on-demand', 'differ', 'findings'];

export const dirName = path => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
export const fileName = path => path.slice(path.lastIndexOf('/') + 1);
const topFolder = path => path.includes('/') ? path.slice(0, path.indexOf('/')) : '';
const dirDepth = dir => dir ? dir.split('/').length : 0;

export function formatBytes(n) {
  if (n < 1024) return n.toLocaleString('en-US') + ' B';
  const kib = n / 1024;
  return (Number.isInteger(kib) ? kib : kib.toFixed(1)) + ' KiB';
}
export const exactBytes = n => n.toLocaleString('en-US') + ' B';

export function middleEllipsis(text, max) {
  if (text.length <= max) return text;
  const keep = max - 1;
  return text.slice(0, Math.ceil(keep / 2)) + '…' + text.slice(text.length - Math.floor(keep / 2));
}

export function tailEllipsis(text, max) {
  if (max < 2) return '';
  return text.length <= max ? text : '…' + text.slice(text.length - max + 1);
}

// A skill's directory identifies it; SKILL.md alone is not a useful human label.
export function artifactTitle(artifact) {
  return artifact.kind === 'Skill' ? fileName(dirName(artifact.path)) : fileName(artifact.path);
}

export function skillDescription(artifact) {
  if (artifact.kind !== 'Skill') return '';
  const description = metadata(artifact.text).description || '';
  return description.length > 160 ? description.slice(0, 157) + '…' : description;
}

// Counts describe the recognized inventory and the selected static model, not an actual session.
const displayCategory = kind => kind === 'Rule' ? 'Instructions' : kind;

export function projectOverview(model, agent) {
  const statuses = Object.fromEntries(STATUSES.map(status => [status, 0]));
  const categories = {Instructions: 0, Skill: 0, Knowledge: 0};
  let different = 0;
  for (const artifact of model.artifacts) {
    statuses[artifact.links[agent].status]++;
    categories[displayCategory(artifact.kind)]++;
    if (new Set(AGENTS.map(a => artifact.links[a].status)).size > 1) different++;
  }
  return {total: model.artifacts.length, statuses, categories, different, warnings: model.warnings.length};
}

// Files grouped by directory, project root first, so related files sit next to each other.
export function displayOrder(artifacts) {
  return artifacts.slice().sort((a, b) => {
    const da = dirName(a.path);
    const db = dirName(b.path);
    if (da !== db) return da === '' ? -1 : db === '' ? 1 : da.localeCompare(db);
    return fileName(a.path).localeCompare(fileName(b.path));
  });
}

// Paths named by a finding, including every file of a duplicate group.
export function flaggedPaths(model) {
  const paths = new Set();
  for (const w of model.warnings) {
    if (w.path) paths.add(w.path);
    for (const p of w.relatedPaths || []) paths.add(p);
  }
  return paths;
}

export function matchesFilter(artifact, filter, agent, flagged) {
  if (filter === 'loaded') return artifact.links[agent].status === 'Expected';
  if (filter === 'on-demand') return artifact.links[agent].status === 'On demand';
  if (filter === 'differ') return new Set(AGENTS.map(x => artifact.links[x].status)).size > 1;
  if (filter === 'findings') return flagged.has(artifact.path);
  return true;
}

export function visibleArtifacts(ordered, {filter = 'all', agent, query = '', category = 'All', flagged}) {
  const q = query.trim().toLowerCase();
  return ordered.filter(a => matchesFilter(a, filter, agent, flagged)
    && (category === 'All' || displayCategory(a.kind) === category)
    && (!q || a.path.toLowerCase().includes(q)));
}

// Columns that fit the plot. When every file fits, columns widen up to maxPitch; otherwise the
// spectrum shows a window of files that keeps the probed position inside it.
export function spectrumWindow({count, width, position = -1, start = 0, minPitch = 24, maxPitch = 64, centre = false}) {
  if (!count || !(width > 0)) return {capacity: 0, pitch: 0, start: 0, windowed: false};
  const fitsAll = count * minPitch <= width;
  const capacity = fitsAll ? count : Math.max(1, Math.floor(width / minPitch));
  const pitch = fitsAll ? Math.min(maxPitch, width / count) : width / capacity;
  let first = start;
  if (position >= 0 && (position < first || position >= first + capacity)) {
    // Out of the window: a jump centres the file; a step scrolls just enough to show it.
    if (centre) first = position - Math.floor(capacity / 2);
    else if (position < first) first = position;
    else first = position - capacity + 1;
  }
  first = Math.max(0, Math.min(first, count - capacity));
  return {capacity, pitch, start: first, windowed: !fitsAll};
}

// Consecutive runs of the same directory, for the brackets above the spectrum.
export function directoryRuns(paths) {
  const runs = [];
  paths.forEach((path, i) => {
    const dir = dirName(path);
    const last = runs.at(-1);
    if (last && last.dir === dir) last.to = i + 1;
    else runs.push({dir, from: i, to: i + 1});
  });
  return runs;
}

// Codex: the files the core budget lists, grouped by directory from the project root to the working
// directory (the order the pinned Codex source joins them), with skipped files beside their stage.
export function codexChain(model, codex) {
  const stages = new Map();
  const stage = dir => {
    if (!stages.has(dir)) stages.set(dir, {dir, files: [], skipped: []});
    return stages.get(dir);
  };
  for (const entry of codex.entries) stage(dirName(entry.path)).files.push(entry);
  for (const a of model.artifacts) {
    if (a.kind === 'Instructions' && a.links.Codex.status === 'Skipped') stage(dirName(a.path)).skipped.push(a.path);
  }
  return [...stages.values()].sort((a, b) => dirDepth(a.dir) - dirDepth(b.dir) || a.dir.localeCompare(b.dir));
}

// Claude Code and Cursor: files predicted to load, with Claude's @path imports nested under the file
// that contains them. No load order is claimed. Missing imports stay next to their importing file.
export function importTree(model, agent, sizes) {
  const byPath = new Map(model.artifacts.map(a => [a.path, a]));
  const loaded = a => a && a.links[agent].status === 'Expected';
  const rank = a => a.kind === 'Instructions' ? 0 : a.kind === 'Rule' ? 1 : 2;
  const seen = new Set();
  const node = a => {
    seen.add(a.path);
    const imports = [];
    if (agent === 'Claude Code') {
      const refs = model.references.filter(r => r.from === a.path).sort((x, y) => x.line - y.line);
      for (const r of refs) {
        const target = r.status === 'Found' ? byPath.get(r.to) : null;
        if (!target) imports.push({line: r.line, raw: r.raw, path: r.to, kind: 'missing', status: r.status});
        else if (!loaded(target)) imports.push({line: r.line, raw: r.raw, path: r.to, kind: 'not-loaded'});
        else if (target.links[agent].importedFrom === a.path && !seen.has(target.path)) imports.push({line: r.line, raw: r.raw, path: r.to, kind: 'loaded', node: node(target)});
        else imports.push({line: r.line, raw: r.raw, path: r.to, kind: 'elsewhere'});
      }
    }
    return {path: a.path, kind: a.kind, bytes: sizes.get(a.path) ?? 0, imports};
  };
  const roots = model.artifacts
    .filter(a => loaded(a) && !a.links[agent].importedFrom)
    .sort((a, b) => rank(a) - rank(b) || dirDepth(dirName(a.path)) - dirDepth(dirName(b.path)) || a.path.localeCompare(b.path))
    .map(node);
  // Safety net: an imported file whose importer was not reached still appears once.
  for (const a of model.artifacts) if (loaded(a) && !seen.has(a.path)) roots.push(node(a));
  return roots;
}

// Codex budget on a linear scale from 0 to the larger of the limit and the chain. When the chain is
// under a quarter of the limit it is hard to see, so a second, magnified bar shows the chain alone.
export function budgetRuler(codex) {
  const {limit, requested, entries} = codex;
  const scale = Math.max(limit, requested);
  const pct = n => scale ? n / scale * 100 : 0;
  const segments = [];
  let at = 0;
  for (const e of entries) {
    if (e.within) segments.push({path: e.path, part: 'within', left: pct(at), width: pct(e.within)});
    if (e.beyond) segments.push({path: e.path, part: 'beyond', left: pct(at + e.within), width: pct(e.beyond)});
    at += e.bytes;
  }
  const magnified = requested > 0 && limit > 0 && requested / limit < 0.25;
  let detail = null;
  if (magnified) {
    let x = 0;
    detail = entries.map(e => {
      const seg = {path: e.path, left: x / requested * 100, width: e.bytes / requested * 100};
      x += e.bytes;
      return seg;
    });
  }
  return {scale, limitAt: pct(limit), segments, detail, share: limit ? requested / limit : null};
}

// The last figure of the budget line. A zero limit means no bytes fit, not that there is no limit.
export function limitShare({limit, requested}) {
  if (limit === 0) return {label: 'Limit 0 B:', value: requested ? 'no instruction bytes fit' : 'nothing would fit'};
  const share = requested / limit;
  const value = share > 0 && share < 0.001 ? 'under 0.1%' : (share * 100).toFixed(1).replace(/\.0$/, '') + '%';
  return {label: 'Share of the limit', value};
}

// What needs a look, near the top of the page. Findings come from the analyzer and carry stable
// codes. Skipped and Unknown are status notes for the selected agent, not errors.
export function attentionSummary(model, agent) {
  const groups = new Map();
  for (const w of model.warnings) {
    if (!groups.has(w.code)) groups.set(w.code, {code: w.code, title: FINDING_TITLES[w.code] || w.code, items: []});
    groups.get(w.code).items.push(w);
  }
  const notes = ['Skipped', 'Unknown']
    .map(status => ({status, paths: model.artifacts.filter(a => a.links[agent].status === status).map(a => a.path)}))
    .filter(n => n.paths.length);
  return {findings: [...groups.values()], notes};
}

// Phone list: groups by top-level folder. Long lists collapse every group except the one holding
// the selected file; long groups show a slice around it with a way to show all.
export function phoneGroups(list, {selected = null, expanded = new Set(), full = new Set(), collapseOver = 60, slice = 40} = {}) {
  const groups = new Map();
  for (const a of list) {
    const key = topFolder(a.path);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  }
  const collapse = list.length > collapseOver;
  return [...groups].map(([key, items]) => {
    const at = items.findIndex(a => a.path === selected);
    const open = !collapse || expanded.has(key) || at >= 0;
    let from = 0;
    let rows = items;
    if (items.length > slice && !full.has(key)) {
      from = Math.max(0, Math.min(items.length - slice, Math.max(0, at) - Math.floor(slice / 4)));
      rows = items.slice(from, from + slice);
    }
    return {key, items, open, rows, from, sliced: rows.length < items.length};
  });
}

// Status glyphs: one shape per status, so colour is never the only signal. Returns SVG markup.
export function glyph(status, x, top, height, width) {
  const left = x - width / 2;
  switch (status) {
    case 'Expected':
      return `<rect class="g-expected" x="${left}" y="${top}" width="${width}" height="${height}"/>`;
    case 'Conditional':
      return `<rect class="g-ghost" x="${left + 0.5}" y="${top + 0.5}" width="${width - 1}" height="${height - 1}"/>`
        + `<rect class="g-potential" x="${left}" y="${top + height / 2}" width="${width}" height="${height / 2}"/>`;
    case 'On demand':
      return `<rect class="g-potential-line" x="${left + 0.75}" y="${top + 0.75}" width="${width - 1.5}" height="${height - 1.5}"/>`;
    case 'Not auto-loaded':
      return `<rect class="g-tick" x="${left}" y="${top + height - 3}" width="${width}" height="3"/>`;
    case 'Skipped': {
      const cy = top + 6;
      return `<rect class="g-skipped" x="${left + 0.6}" y="${top + 0.6}" width="${width - 1.2}" height="${height - 1.2}"/>`
        + `<path class="g-cross" d="M${x - 4} ${cy - 4}l8 8M${x + 4} ${cy - 4}l-8 8"/>`;
    }
    default:
      return `<rect class="g-unknown" x="${left + 0.5}" y="${top + 0.5}" width="${width - 1}" height="${height - 1}"/>`;
  }
}

export const glyphIcon = status => `<svg class="glyph" viewBox="0 0 12 26" aria-hidden="true">${glyph(status, 6, 1, 24, 8)}</svg>`;
export const flagIcon = () => '<svg class="flag-icon" viewBox="0 0 14 14" aria-hidden="true"><path class="g-flag" d="M2 1h2v12H2zM4 1l9 3.5L4 8z"/></svg>';
