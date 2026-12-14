import {AGENTS, STATUSES, analyze, audit, kind, decodeUtf8, rawSizeFits, utf8Length, MAX_BYTES, MAX_FILES, setupAdvice, contextBudget, DEFAULT_CODEX_BUDGET} from './core.mjs';
import {DEMO} from './demo.mjs';
import {STATUS_HELP, SHORT_AGENT, FINDING_TITLES, dirName, fileName, formatBytes, exactBytes, middleEllipsis, tailEllipsis, displayOrder, flaggedPaths, matchesFilter, visibleArtifacts, spectrumWindow, directoryRuns, codexChain, importTree, budgetRuler, limitShare, attentionSummary, phoneGroups, glyph, glyphIcon, flagIcon, artifactTitle, skillDescription, projectOverview} from './view.mjs';
import {renderMarkdown} from './markdown.mjs';
import {validateContracts, evaluateContracts, MAX_CONTRACT_BYTES} from './contracts.mjs';
import {EXPLORER_FILE_TYPE, explorerActivation, explorerDirectories} from './explorer.mjs';

// Browser UI, B.2 "Context Instrument". Predictions come from core.mjs and display decisions from
// view.mjs; this module draws them and handles input. Every value derived from user files goes
// through esc(), textContent or the Markdown renderer. Project data stays out of URLs and storage.

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const host = url => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
const scopeLabel = cwd => cwd || 'project root';
const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const contextLink = (path, label = path) => `<button class="filelink" type="button" data-context-path="${esc(path)}">${esc(label)}</button>`;
const phone = matchMedia('(max-width: 719px)');
const compactExplorer = matchMedia('(max-width: 899px)');
const explorerAgent = agent => agent === 'Cursor rules' ? 'Cursor' : agent;
const explorerIcon = (name, variant = '') => `<svg class="explorer-icon ${variant}" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Spectrum geometry, in CSS pixels.
const MIN_PITCH = 24;   // narrowest column, also the pointer target width
const MAX_PITCH = 64;   // widest column when few files are shown
const ROW = 46;         // height of one agent row
const FLAG_LANE = 14;   // space above the rows for finding flags
const CHAR = 7;         // approximate width of one 11.5 px monospace character

const DEMO_NAME = 'Synthetic demo';
const DEMO_NOTE = 'No files from your device';
// The demo opens on a prediction worth reading: an override that makes Codex skip a file.
const DEMO_START = {cwd: 'src/ui', path: 'src/ui/AGENTS.md'};
const CLAUDE_MODES = {fallback: 'Default (fallback)', both: 'Both files', claude: 'CLAUDE.md only'};
const projectData = $('project-data')?.textContent;
const report = projectData ? JSON.parse(projectData) : null;

// UI state. The analysis inputs are the files, the working directory and the Claude mode.
const ui = {
  files: DEMO,
  contracts: [],
  project: DEMO_NAME,
  note: DEMO_NOTE,
  agent: AGENTS[0],
  selected: null,          // path of the probed file
  filter: 'all',
  query: '',
  category: 'All',
  limit: DEFAULT_CODEX_BUDGET,
  view: 'overview',        // overview, explorer, or spectrum
  explorerPane: 'files',  // compact layout only
  explorerFocus: null,    // roving tab stop in the file list
  windowStart: 0,
  previousAgent: null,     // set for one render after an agent switch, to mark changed files
  glide: false,            // animate the probe for one render (pointer moves only)
  expanded: new Set(),     // phone list: folder groups the person opened
  fullGroups: new Set(),   // phone list: groups showing every row
  centre: false,           // centre the probed file in the window on the next draw (jumps, not steps)
  generation: 0            // ignores a slow import that a newer one replaced
};
let model = null;                 // analyze() output for the current inputs
let ordered = [];                 // artifacts in display order
let flagged = new Set();          // paths named by a finding
let artifactByPath = new Map();
let explorerPaths = new Map();
let sizes = new Map();            // raw bytes where measured, else UTF-8 bytes of the decoded text, per path
let maxBytes = 1;
let budgetCache = new Map();      // contextBudget() per agent and limit, for the current model
let visible = [];                 // ordered, after the filters
let budget = null;                // contextBudget() for the selected agent and limit
let summary = null;               // attentionSummary() for the selected agent
let layout = null;                // current spectrum window
let reader = null;                // selected document, tab and cached preview

// User Timing measures let tests read analysis, render and probe durations separately.
function timed(name, fn) {
  performance.mark(name);
  try {
    return fn();
  } finally {
    performance.clearMeasures(name);
    performance.measure(name, name);
    performance.clearMarks(name);
  }
}

// Regions re-render with innerHTML. If focus was on a control inside one, put it back on the same control.
function keepingFocus(fn) {
  const active = document.activeElement;
  const region = active && active.closest ? active.closest('[data-region]') : null;
  const data = active && active.dataset ? active.dataset : {};
  const key = data.path !== undefined ? ['data-path', data.path]
    : data.contextPath !== undefined ? ['data-context-path', data.contextPath]
      : data.readerTab !== undefined ? ['data-reader-tab', data.readerTab]
        : data.action !== undefined ? ['data-action', data.action] : null;
  fn();
  if (region && key && !active.isConnected) {
    const next = region.querySelector(`[${key[0]}="${CSS.escape(key[1])}"]`);
    if (next) next.focus({preventScroll: true});
  }
}

// ---------------------------------------------------------------------------------------------
// Analysis

function normalizeScope(value) {
  return value.trim().replace(/^\.\/+/, '').replace(/\/+$/, '').replace(/^\.$/, '');
}

// Runs the core. Throws (leaving the previous model in place) if the working directory is invalid.
function analyzeNow() {
  const next = timed('cc:analyze', () => analyze(ui.files, {cwd: normalizeScope($('scope').value), claudeMode: $('claude-mode').value}));
  model = next;
  $('scope').value = model.cwd;
  ordered = displayOrder(model.artifacts);
  explorerPaths = explorerDirectories(ordered);
  flagged = flaggedPaths(model);
  artifactByPath = new Map(model.artifacts.map(a => [a.path, a]));
  sizes = new Map(model.artifacts.map(a => [a.path, a.rawBytes ?? utf8Length(a.text)]));
  maxBytes = Math.max(1, ...sizes.values());
  budgetCache = new Map();
  // Working-directory suggestions: folders that hold recognized files, without hidden folders.
  const dirs = new Set();
  for (const a of model.artifacts) {
    for (let d = dirName(a.path); d; d = dirName(d)) if (!d.split('/').some(p => p.startsWith('.'))) dirs.add(d);
  }
  $('scope-dirs').innerHTML = [...dirs].sort().map(d => `<option value="${esc(d)}"></option>`).join('');
}

function budgetFor(agent, limit) {
  const key = agent + '|' + limit;
  if (!budgetCache.has(key)) budgetCache.set(key, contextBudget(model, agent, limit));
  return budgetCache.get(key);
}

const linkOf = (path, agent = ui.agent) => artifactByPath.get(path).links[agent];
const loadedCount = agent => model.artifacts.filter(a => a.links[agent].status === 'Expected').length;

// ---------------------------------------------------------------------------------------------
// Render everything, or only what a probe move changes

function render() {
  keepingFocus(() => timed('cc:render', () => {
    budget = budgetFor(ui.agent, ui.limit);
    summary = attentionSummary(model, ui.agent);
    visible = visibleArtifacts(ordered, {filter: ui.filter, agent: ui.agent, query: ui.query, category: ui.category, flagged});
    if (!visible.some(a => a.path === ui.selected)) ui.selected = visible[0]?.path ?? null;
    renderControls();
    renderClarity();
    renderContracts();
    renderAttention();
    renderInspector();
    renderFiles();
    renderChain();
    renderBudget();
    renderFindings();
    renderDoctor();
  }));
  ui.previousAgent = null;
  ui.glide = false;
}

function probe(path, {glide = false} = {}) {
  ui.selected = path;
  ui.glide = glide && !reducedMotion();
  keepingFocus(() => timed('cc:probe', () => {
    renderInspector();
    renderFiles();
    renderChain();
  }));
  ui.glide = false;
}

// ---------------------------------------------------------------------------------------------
// Header, agent rows, filters and summary

function buildControls() {
  $('agents').insertAdjacentHTML('beforeend', AGENTS.map(agent => `<label class="agent" data-agent="${esc(agent)}">`
    + `<input type="radio" name="agent" value="${esc(agent)}"><span class="ring" aria-hidden="true"></span>`
    + `<span class="name">${esc(agent)}</span><span class="load"></span></label>`).join(''));
  $('agent-options').innerHTML = AGENTS.map(agent => `<label><input type="radio" name="agent-phone" value="${esc(agent)}" aria-label="${esc(explorerAgent(agent))}">${esc(SHORT_AGENT[agent])}</label>`).join('');
  $('legend').innerHTML = STATUSES.map(s => `<div><dt>${glyphIcon(s)}${esc(s)}</dt><dd>${esc(STATUS_HELP[s])}</dd></div>`).join('');
  $('key-note').innerHTML = flagIcon() + 'A red flag above a column marks a file named by a finding.';
}

function renderControls() {
  $('project').textContent = ui.project;
  $('scenario-label').textContent = scopeLabel(model.cwd) + (ui.agent === 'Claude Code' ? ' · ' + CLAUDE_MODES[model.claudeMode] : '');
  $('scan-note').textContent = ui.note;
  const total = model.artifacts.length;
  for (const input of document.querySelectorAll('input[name="agent"], input[name="agent-phone"]')) input.checked = input.value === ui.agent;
  for (const label of $('agents').querySelectorAll('.agent')) {
    const n = loadedCount(label.dataset.agent);
    const load = label.querySelector('.load');
    load.textContent = n + '/' + total;
    load.setAttribute('aria-label', `${n} of ${total} predicted to load`);
  }
  for (const label of $('filters').querySelectorAll('label')) {
    const input = label.querySelector('input');
    input.checked = input.value === ui.filter;
    if (input.value === 'loaded') {
      label.querySelector('.label-text').textContent = ui.view === 'explorer' ? 'Expected to load' : 'Loaded by ' + SHORT_AGENT[ui.agent];
    }
    label.querySelector('.count').textContent = ordered.filter(a => matchesFilter(a, input.value, ui.agent, flagged)).length;
  }
  $('summary').innerHTML = total
    ? `<b>${esc(ui.agent)}</b> is predicted to load <b>${loadedCount(ui.agent)} of ${total}</b> files (${esc(formatBytes(budget.totals.Expected))}) in <span class="mono">${esc(scopeLabel(model.cwd))}</span>`
    : 'No context files recognized';
  $('budget-controls').hidden = !budget.codex;
}

// Overview first: explain the recognized inventory before offering file navigation.
function renderClarity() {
  const o = projectOverview(model, ui.agent);
  const c = o.statuses;
  const stats = [
    ['loaded', 'Expected to load automatically', c.Expected, 'Project files selected by the modeled rules.'],
    ['on-demand', 'Available when needed', c['On demand'], 'Skills available to this agent.']
  ];
  const categories = [
    ['Instructions', 'Project Instructions', 'Project guidance and rules, including agent-specific instructions.'],
    ['Skill', 'Skills', 'Reusable procedures and specialized workflows.'],
    ['Knowledge', 'Knowledge', 'Project reference material the agent may read.']
  ];
  const available = c['On demand'];
  const explanation = c.Expected === 0
    ? 'No recognized file is predicted to load automatically in this scope. That does not mean the agent has no context.'
      + (available ? ' ' + plural(available, 'skill') + ' may be activated on demand.' : '')
    : plural(c.Expected, 'file') + ' predicted to load automatically in this scope.'
      + (available ? ' Another ' + plural(available, 'skill') + ' may be activated on demand.' : '');
  const review = summary.findings.slice(0, 3).map(f => {
    const path = f.items.find(w => w.path)?.path;
    return '<li><strong>' + esc(f.title) + '</strong> '
      + (path ? contextLink(path, artifactTitle(artifactByPath.get(path))) : '<span>Workspace-level finding</span>') + '</li>';
  }).join('');
  $('clarity').innerHTML = '<header class="clarity-head"><p class="clarity-kicker">Project overview</p>'
    + '<h2 id="clarity-title" tabindex="-1">Your project context</h2>'
    + '<p><strong>' + esc(ui.agent) + '</strong> · <span class="mono">' + esc(scopeLabel(model.cwd)) + '</span> · '
    + esc(plural(o.total, 'recognized file')) + '</p><p class="clarity-explanation">' + esc(explanation) + '</p></header>'
    + '<div class="clarity-stats">' + stats.map(([filter, title, count, help]) =>
      '<button class="clarity-stat" type="button" data-action="overview-filter" data-filter="' + filter + '"><span class="stat-value">' + count
      + '</span><strong>' + esc(title) + '</strong><span class="clarity-help">' + esc(help) + '</span></button>').join('') + '</div>'
    + '<div class="clarity-detail"><section aria-labelledby="inventory-title"><h3 id="inventory-title">Context files</h3>'
    + '<p class="clarity-help">Choose a category to explore.</p><div class="category-list">'
    + categories.map(([kind, title, help]) => '<button class="category-row" type="button" data-action="overview-category" data-kind="' + kind
      + '"><span class="category-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ({Instructions: '<path d="M7 3h7l5 5v13H5V3h2zM14 3v6h5M8 13h8M8 17h6"/>', Skill: '<path d="m13 2-9 12h7l-1 8 10-12h-8z"/>', Knowledge: '<path d="M3 5h7v15H3zM14 5h7v15h-7zM6 9h1M17 9h1"/>'}[kind]) + '</svg></span><span><strong>' + title + '</strong><span class="clarity-help">' + help + '</span></span><b>' + o.categories[kind] + '</b><span aria-hidden="true">›</span></button>').join('')
    + '</div></section><section aria-labelledby="review-title"><h3 id="review-title">Needs attention</h3>'
    + '<p><strong>' + esc(plural(o.warnings, 'static finding')) + '</strong></p>'
    + (review ? '<ul class="clarity-findings">' + review + '</ul>' : '<p class="clarity-help">No warnings from the implemented checks. This is not a guarantee of correct setup.</p>')
    + '<button class="button" type="button" data-action="overview-review">Review findings and setup advice</button></section></div>'
    + '<footer class="clarity-foot"><p>Predictions from project files, not a recorded agent session.</p>'
    + '<button class="linkish" type="button" data-action="open-contracts">Create context tests</button></footer>';
}

function exploreOverview(filter = 'all', category = 'All') {
  clearFilters();
  ui.filter = filter;
  ui.category = category;
  $('category').value = category;
  ui.view = 'explorer';
  ui.explorerPane = 'files';
  ui.explorerFocus = null;
  render();
  $('spectrum-title').focus({preventScroll: true});
  $('spectrum').scrollIntoView({block: 'start'});
}

// Findings summary near the top: analyzer findings first, then status notes, which are not errors.
function renderAttention() {
  const links = paths => paths.slice(0, 3).map(p => contextLink(p)).join('') + (paths.length > 3 ? `<span class="more">and ${paths.length - 3} more</span>` : '');
  const items = [
    ...summary.findings.map(f => {
      const paths = [...new Set(f.items.flatMap(w => w.relatedPaths || (w.path ? [w.path] : [])))];
      return `<li>${flagIcon()}<span class="what">${esc(f.title)}${f.items.length > 1 ? ' (' + f.items.length + ')' : ''}</span>${links(paths)}</li>`;
    }),
    ...summary.notes.map(n => `<li>${glyphIcon(n.status)}<span class="what">`
      + (n.status === 'Skipped' ? `${plural(n.paths.length, 'file')} skipped by ${esc(ui.agent)}'s modeled rule` : `${plural(n.paths.length, 'file')} with an undetermined rule for ${esc(ui.agent)}`)
      + `</span>${links(n.paths)}</li>`)
  ];
  $('attention').innerHTML = '<h2 id="attention-title">Needs a look</h2>'
    + (items.length
      ? `<ul>${items.join('')}</ul><a class="more" href="#findings">All findings and notes</a>`
      : `<p class="quiet">Nothing from the static checks for ${esc(ui.agent)} in ${esc(scopeLabel(model.cwd))}.</p>`);
}

// ---------------------------------------------------------------------------------------------
// Files: explorer or spectrum

// The readout is one element: beside the spectrum on wide screens, under the tapped row on phones.
function parkInspector() {
  const box = $('inspector');
  if (box.parentElement !== $('bench')) $('bench').insertBefore(box, document.querySelector('.notes'));
}

function renderFiles() {
  const home = ui.view === 'overview';
  const contracts = ui.view === 'contracts';
  const explorer = ui.view === 'explorer';
  const bench = $('bench');
  $('clarity').hidden = !home;
  bench.hidden = home || contracts;
  $('contracts').hidden = !contracts;
  $('attention').hidden = home || explorer || contracts;
  bench.dataset.workspaceMode = ui.view;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === ui.view));
  if (!explorer) $('explorer-list').replaceChildren();
  if (home || contracts) {
    parkInspector();
    $('list').replaceChildren();
    $('agent-switch').classList.add('shown');
    return;
  }
  const empty = !model.artifacts.length;
  const nothing = !visible.length;
  if (nothing) ui.explorerPane = 'files';
  bench.dataset.explorerPane = ui.explorerPane;
  $('spectrum-title').innerHTML = explorer
    ? explorerIcon('bot') + 'How ' + esc(explorerAgent(ui.agent)) + ' uses your files'
    : 'Context spectrum';
  $('explorer-intro').hidden = !explorer;
  $('summary').hidden = explorer;
  $('search').placeholder = explorer ? 'Find a file' : 'Filter by path';
  $('empty-state').hidden = !empty;
  $('filter-bar').hidden = empty;
  $('legend').hidden = empty || explorer;
  $('key-note').hidden = empty || explorer;
  $('no-match').hidden = empty || !nothing;
  $('plot').hidden = nothing || explorer;
  $('hint').hidden = nothing || explorer;
  $('explorer-results').hidden = nothing || !explorer;
  $('agent-switch').classList.toggle('shown', explorer || nothing);
  if (!explorer && phone.matches) {
    $('overview').hidden = true;
    renderList();
    return;
  }
  parkInspector();
  $('list').replaceChildren();
  if (explorer) renderExplorerList();
  if (explorer || nothing) $('overview').hidden = true; else drawSpectrum();
}

const lineWidth = path => Math.max(3, Math.min(9, Math.round(3 + 6 * Math.sqrt((sizes.get(path) || 0) / maxBytes))));

// Directory label for a bracket: the whole path if it fits, else its last folder, else that shortened.
function bandLabel(dir, max) {
  if (dir.length <= max) return dir;
  const last = fileName(dir);
  return last.length <= max ? last : tailEllipsis(last, max);
}

function drawSpectrum() {
  const field = $('field');
  const width = field.clientWidth;
  const position = visible.findIndex(a => a.path === ui.selected);
  layout = spectrumWindow({count: visible.length, width, position, start: ui.windowStart, minPitch: MIN_PITCH, maxPitch: MAX_PITCH, centre: ui.centre});
  ui.windowStart = layout.start;
  ui.centre = false;
  const {pitch, capacity, start} = layout;
  const options = $('options');
  if (!capacity) {
    for (const id of ['lines', 'bands', 'labels']) $(id).innerHTML = '';
    options.innerHTML = '';
    options.removeAttribute('aria-activedescendant');
    $('overview').hidden = true;
    return;
  }
  const shown = visible.slice(start, start + capacity);
  const height = FLAG_LANE + ROW * AGENTS.length;
  const selectedRow = AGENTS.indexOf(ui.agent);
  const plotted = shown.length * pitch;
  field.classList.toggle('no-glide', !ui.glide);

  // Rows, then the probe (under the glyphs, so it never hides a reading), then glyphs and flags.
  let svg = '';
  AGENTS.forEach((agent, row) => {
    const y = FLAG_LANE + row * ROW;
    svg += `<rect class="g-row${row === selectedRow ? ' selected' : ''}" x="0" y="${y}" width="${plotted}" height="${ROW}"/>`
      + `<line class="g-rowline" x1="0" x2="${plotted}" y1="${y + ROW - 0.5}" y2="${y + ROW - 0.5}"/>`;
  });
  for (let j = 1; j < shown.length; j++) svg += `<line class="g-guide" x1="${j * pitch}" x2="${j * pitch}" y1="${FLAG_LANE}" y2="${height}"/>`;
  const probeAt = shown.findIndex(a => a.path === ui.selected);
  if (probeAt >= 0) {
    svg += `<g class="probe-group" style="transform: translateX(${probeAt * pitch + pitch / 2}px)">`
      + `<rect class="g-column" x="${-pitch / 2}" y="0" width="${pitch}" height="${height}"/>`
      + `<line class="g-probe" x1="0" x2="0" y1="${FLAG_LANE - 2}" y2="${height}"/>`
      + `<path class="g-probe-mark" d="M-6 ${FLAG_LANE - 8}h12l-6 7z"/>`
      + `<path class="g-probe-mark" d="M-6 ${height + 7}h12l-6 -7z"/>`
      + '</g>';
  }
  shown.forEach((a, j) => {
    const x = j * pitch + pitch / 2;
    const w = Math.min(lineWidth(a.path), Math.max(3, pitch * 0.45));
    AGENTS.forEach((agent, row) => {
      svg += glyph(a.links[agent].status, x, FLAG_LANE + row * ROW + 5, ROW - 10, w);
    });
    if (flagged.has(a.path)) svg += `<path class="g-flag" d="M${x - 1} 1h2v12h-2zM${x + 1} 1l7 3-7 3z"/>`;
  });
  // Files whose status changed with the agent switch: one brief ring, then nothing.
  if (ui.previousAgent && ui.previousAgent !== ui.agent && !reducedMotion()) {
    shown.forEach((a, j) => {
      if (a.links[ui.previousAgent].status !== a.links[ui.agent].status) {
        svg += `<rect class="g-changed pulse" x="${j * pitch + 2}" y="${FLAG_LANE + selectedRow * ROW + 2}" width="${pitch - 4}" height="${ROW - 4}" rx="3"/>`;
      }
    });
  }
  const lines = $('lines');
  lines.setAttribute('viewBox', `0 0 ${width} ${height + 8}`);
  lines.setAttribute('height', height + 8);
  lines.innerHTML = svg;

  // One accessible, clickable column per file. Only the files in the window are in the DOM.
  options.style.height = height + 'px';
  options.innerHTML = shown.map((a, j) => {
    const index = start + j;
    const readings = AGENTS.map(agent => agent + ': ' + a.links[agent].status).join('. ');
    return `<div class="option" role="option" id="opt-${index}" data-path="${esc(a.path)}" aria-selected="${a.path === ui.selected}"`
      + ` aria-posinset="${index + 1}" aria-setsize="${visible.length}"`
      + ` aria-label="${esc(a.path)}. ${esc(readings)}.${flagged.has(a.path) ? ' Named by a finding.' : ''}"`
      + ` style="left:${j * pitch}px;width:${pitch}px"></div>`;
  }).join('');
  if (probeAt >= 0) options.setAttribute('aria-activedescendant', 'opt-' + (start + probeAt));
  else options.removeAttribute('aria-activedescendant');

  // Directory brackets. Narrow ones keep the bracket but drop the label; the probed file's
  // directory is always named, in a callout if its bracket is too narrow.
  let bands = '';
  const probeDir = probeAt >= 0 ? dirName(ui.selected) : null;
  for (const run of directoryRuns(shown.map(a => a.path))) {
    const left = run.from * pitch + 2;
    const w = (run.to - run.from) * pitch - 4;
    const name = run.dir || 'project root';
    const current = run.dir === probeDir;
    if (current && name.length * CHAR + 8 > w) {
      const text = tailEllipsis(name, Math.floor((width - 12) / CHAR));
      const at = Math.max(0, Math.min(left, width - text.length * CHAR - 12));
      bands += `<div class="band" style="left:${left}px;width:${w}px"></div>`
        + `<div class="band current callout" style="left:${at}px">${esc(text)}</div>`;
    } else {
      const text = current ? name : bandLabel(name, Math.floor((w - 8) / CHAR));
      bands += `<div class="band${!current && w < 52 ? ' narrow' : ''}${current ? ' current' : ''}" style="left:${left}px;width:${w}px">${esc(text)}</div>`;
    }
  }
  $('bands').innerHTML = bands;

  // Vertical file names under the rows.
  let longest = 0;
  $('labels').innerHTML = shown.map((a, j) => {
    const name = middleEllipsis(artifactTitle(a), 24);
    longest = Math.max(longest, name.length);
    return `<span class="label${a.path === ui.selected ? ' current' : ''}" style="left:${j * pitch + pitch / 2 - 7}px">${esc(name)}</span>`;
  }).join('');
  $('labels').style.height = Math.min(160, longest * 7.2 + 16) + 'px';

  drawOverview();
}

// Above about 32 files the spectrum shows a window; the overview strip shows where it sits.
function drawOverview() {
  const box = $('overview');
  if (!layout.windowed) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const width = $('field').clientWidth;
  const n = visible.length;
  const step = width / n;
  const bar = Math.max(1, step - (step > 3 ? 1 : 0));
  let svg = '';
  visible.forEach((a, k) => {
    const x = k * step;
    svg += `<rect class="o-presence" x="${x}" y="31" width="${bar}" height="3"/>`;
    if (flagged.has(a.path)) svg += `<rect class="o-flag" x="${x}" y="0" width="${Math.max(2, bar)}" height="5"/>`;
    AGENTS.forEach((agent, row) => {
      const status = a.links[agent].status;
      const y = 8 + row * 8;
      if (status === 'Expected') svg += `<rect class="o-expected" x="${x}" y="${y}" width="${bar}" height="7"/>`;
      else if (status === 'Conditional' || status === 'On demand') svg += `<rect class="o-potential" x="${x}" y="${y + 3}" width="${bar}" height="4"/>`;
      else if (status === 'Unknown') svg += `<rect class="o-flag" x="${x}" y="${y}" width="${bar}" height="7"/>`;
    });
  });
  svg += `<rect class="o-viewfinder" x="${layout.start * step}" y="6" width="${layout.capacity * step}" height="26"/>`;
  const at = visible.findIndex(a => a.path === ui.selected);
  if (at >= 0) svg += `<rect class="o-probe" x="${at * step + step / 2 - 1}" y="2" width="2" height="32"/>`;
  $('overview-svg').setAttribute('viewBox', `0 0 ${width} 34`);
  $('overview-svg').innerHTML = svg;
  $('overview-range').textContent = `Files ${layout.start + 1} to ${Math.min(n, layout.start + layout.capacity)} of ${n} in the window`;
}

function explorerStatus({label, icon, tone}) {
  return `<span class="activation-status" data-tone="${tone}">${explorerIcon(icon)}${esc(label)}</span>`;
}

function renderExplorerList() {
  const list = $('explorer-list');
  const scroll = list.scrollTop;
  $('explorer-count').textContent = plural(visible.length, 'file');
  if (!visible.some(a => a.path === ui.explorerFocus)) ui.explorerFocus = ui.selected;
  list.innerHTML = visible.map((a, i) => {
    const id = 'explorer-file-' + i;
    const directory = explorerPaths.get(a.path);
    const activation = explorerActivation(a, ui.agent);
    const type = EXPLORER_FILE_TYPE[a.kind];
    return `<li><button class="explorer-file" type="button" data-path="${esc(a.path)}" tabindex="${a.path === ui.explorerFocus ? 0 : -1}"`
      + (a.path === ui.selected ? ' aria-current="true"' : '')
      + ` aria-labelledby="${id}-name${directory ? ' ' + id + '-dir' : ''}" aria-describedby="${id}-reason" title="${esc(a.path)}">`
      + `<span class="explorer-file-type" data-kind="${a.kind}">${explorerIcon(type.icon)}</span>`
      + `<span class="explorer-file-copy"><span class="explorer-name" id="${id}-name">${esc(artifactTitle(a))}</span>`
      + (directory ? `<span class="explorer-path" id="${id}-dir">${explorerIcon('folder')}<span>${esc(directory)}</span></span>` : '')
      + `<span class="explorer-evidence" id="${id}-reason">${explorerStatus(activation)}`
      + ` <span class="explorer-reason">${esc(tailEllipsis(activation.reason, 145))}</span></span></span>`
      + explorerIcon('chevron-right', 'explorer-chevron') + '</button></li>';
  }).join('');
  list.scrollTop = scroll;
  const current = list.querySelector('[aria-current="true"]');
  if (current && ui.explorerFocus === ui.selected && list.clientHeight && list.scrollHeight > list.clientHeight) {
    const frame = list.getBoundingClientRect();
    const row = current.getBoundingClientRect();
    if (row.top < frame.top) list.scrollTop += row.top - frame.top;
    else if (row.bottom > frame.bottom) list.scrollTop += row.bottom - frame.bottom;
  }
}

// Phones: the spectrum as a list grouped by top-level folder, with the readout under the tapped row.
function renderList() {
  const list = $('list');
  parkInspector();
  if (!visible.length) {
    list.innerHTML = '';
    return;
  }
  const selectedRow = AGENTS.indexOf(ui.agent);
  let html = `<div class="lane-head" aria-hidden="true"><span>File</span><span>${AGENTS.map((a, i) => `<span${i === selectedRow ? ' class="now"' : ''}>${esc(SHORT_AGENT[a])}</span>`).join('')}</span></div>`;
  phoneGroups(visible, {selected: ui.selected, expanded: ui.expanded, full: ui.fullGroups}).forEach((group, g) => {
    const name = group.key || 'project root';
    const loaded = group.items.filter(a => a.links[ui.agent].status === 'Expected').length;
    const id = 'group-' + g;
    html += `<button class="group-head" type="button" data-action="toggle-group" data-group="${esc(group.key)}" aria-expanded="${group.open}" aria-controls="${id}">`
      + `<span class="chev" aria-hidden="true">▾</span><span class="dir">${esc(name)}</span><span class="count">${loaded} of ${group.items.length} loaded</span></button>`
      + `<div id="${id}"${group.open ? '' : ' hidden'}>`;
    if (group.sliced) html += `<p class="slice-note">Files ${group.from + 1} to ${group.from + group.rows.length} of ${group.items.length} in ${esc(name)}</p>`;
    for (const a of group.rows) {
      const lanes = AGENTS.map((agent, i) => (i === selectedRow ? `<rect class="g-row selected" x="${i * 40}" y="0" width="40" height="34"/>` : '')
        + glyph(a.links[agent].status, i * 40 + 20, 4, 26, 7)).join('');
      const label = a.kind === 'Skill' ? artifactTitle(a) : group.key ? a.path.slice(group.key.length + 1) : a.path;
      const finding = flagged.has(a.path);
      html += `<button class="row" type="button" data-path="${esc(a.path)}" aria-expanded="${a.path === ui.selected}"`
        + ` aria-label="${esc(a.path)}. ${esc(AGENTS.map(agent => agent + ': ' + a.links[agent].status).join('. '))}${finding ? '. Named by a finding' : ''}">`
        + `<span><span class="n">${esc(label)}</span><span class="b">${esc(formatBytes(sizes.get(a.path) || 0))}${finding ? ' <span class="flag">Finding</span>' : ''}</span></span>`
        + `<svg viewBox="0 0 120 34" aria-hidden="true">${lanes}</svg></button>`;
      if (a.path === ui.selected) html += '<div class="readout-slot"></div>';
    }
    if (group.sliced) html += `<button class="button show-all" type="button" data-action="show-group" data-group="${esc(group.key)}">Show all ${group.items.length} files in ${esc(name)}</button>`;
    html += '</div>';
  });
  list.innerHTML = html;
  const slot = list.querySelector('.readout-slot');
  if (slot) slot.replaceWith($('inspector'));
}

// ---------------------------------------------------------------------------------------------
// Readout: the evidence for the probed file

function fitSentence(entry) {
  const limit = formatBytes(ui.limit);
  if (entry.fit === 'Fits') return `Fits within the assumed ${limit} limit.`;
  if (entry.fit === 'Beyond limit') return `Beyond the assumed ${limit} limit: none of its ${exactBytes(entry.bytes)} would be read.`;
  return `Partly within the assumed ${limit} limit: ${exactBytes(entry.within)} of ${exactBytes(entry.bytes)} read; the rest is cut.`
    + (entry.cutsCharacter ? ' The cut falls inside a multi-byte character, which Codex would decode as U+FFFD.' : '');
}

// Which bytes a size is: measured on disk (folder import, CLI snapshot) or the decoded text re-encoded.
function sizeFacts(a) {
  const text = utf8Length(a.text);
  if (a.rawBytes === null) return `<span class="size"><b>${esc(exactBytes(text))}</b> of decoded text</span>`;
  return `<span class="size"><b>${esc(exactBytes(a.rawBytes))}</b> on disk</span>`
    + (text !== a.rawBytes ? `<span class="size"><b>${esc(exactBytes(text))}</b> as decoded text</span>` : '');
}


const readerTabs = ['preview', 'raw'];
const isMarkdown = path => /\.(md|mdc|markdown)$/i.test(path);

function readerMarkup(markdown) {
  if (!markdown) return '<pre class="excerpt"><code id="reader-source"></code></pre>';
  const tabs = readerTabs.map(tab => `<button type="button" id="reader-tab-${tab}" role="tab" data-reader-tab="${tab}" aria-controls="reader-${tab}">${tab === 'preview' ? 'Preview' : 'Raw'}</button>`).join('');
  return '<div class="reader-content"><div class="reader-tabs" role="tablist" aria-label="File content">' + tabs + '</div>'
    + '<article class="markdown-reader" id="reader-preview" role="tabpanel" aria-labelledby="reader-tab-preview" tabindex="0" hidden></article>'
    + '<div id="reader-raw" role="tabpanel" aria-labelledby="reader-tab-raw" tabindex="0" hidden><pre class="excerpt reader-raw"><code id="reader-source"></code></pre></div></div>';
}

function setReaderTab(tab) {
  reader.tab = tab;
  for (const name of readerTabs) {
    const button = $('reader-tab-' + name);
    const active = name === tab;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    $('reader-' + name).hidden = !active;
  }
  const preview = $('reader-preview');
  if (tab === 'preview' && !preview.hasChildNodes()) {
    reader.preview ??= renderMarkdown(reader.text, {path: reader.path, hasFile: path => artifactByPath.has(path)})
      || '<p class="empty-note">This file is empty.</p>';
    preview.innerHTML = reader.preview;
  }
}

function renderInspector() {
  const box = $('inspector');
  if (ui.view === 'overview' || ui.view === 'contracts') {
    box.replaceChildren();
    return;
  }
  const explorer = ui.view === 'explorer';
  const a = artifactByPath.get(ui.selected);
  if (!a) {
    reader = null;
    if (explorer) {
      box.innerHTML = '<div class="reader-title"><h2 class="name" id="inspector-name" tabindex="-1">No file open</h2><p class="empty-note">'
        + (model.artifacts.length
          ? 'Clear the search or filters to find a file to read.'
          : report ? 'The scan found no supported context files to read.'
            : 'Open a folder or import a snapshot to see its context files here.')
        + '</p></div>';
      return;
    }
    box.innerHTML = '<h2 class="name" id="inspector-name" tabindex="-1">Readout</h2><p class="empty-note">'
      + (model.artifacts.length
        ? 'Select a file to see why each agent is predicted to load it or not.'
        : report ? 'The scan found no supported context files to read.'
          : 'Nothing to read yet. Open a folder that contains AGENTS.md, CLAUDE.md, rules or skills, or explore the synthetic demo.')
      + '</p>';
    return;
  }
  const dir = dirName(a.path);
  const position = visible.findIndex(x => x.path === a.path);
  const warnings = model.warnings.filter(w => w.path === a.path || (w.relatedPaths || []).includes(a.path));
  const codex = budgetFor('Codex', ui.limit).codex.entries.find(e => e.path === a.path);

  const alerts = warnings.length
    ? '<ul class="alerts">' + warnings.map(w => `<li><p><b>${esc(FINDING_TITLES[w.code] || w.code)}</b> <span class="code">${esc(w.code)}</span></p>`
      + `<p>${esc(w.message)}</p>`
      + (w.relatedPaths ? `<p class="finding-paths">${w.relatedPaths.filter(p => p !== a.path).map(p => contextLink(p)).join('')}</p>` : '')
      + '</li>').join('') + '</ul>'
    : '';

  const verdicts = [ui.agent, ...AGENTS.filter(x => x !== ui.agent)].map(agent => {
    const link = a.links[agent];
    const now = agent === ui.agent;
    const activation = explorer ? explorerActivation(a, agent) : null;
    return `<li class="verdict${now ? ' now' : ''}">${activation ? explorerIcon(activation.icon) : glyphIcon(link.status)}`
      + `<span class="agent-name">${esc(agent)}</span><span class="status" title="${esc(STATUS_HELP[link.status])}">${esc(activation?.label ?? link.status)}</span>`
      // The status meaning, unless the reason already is that meaning (Not auto-loaded).
      + (now && link.status !== 'Not auto-loaded' ? `<p class="status-help">${esc(STATUS_HELP[link.status])}</p>` : '')
      + `<p class="reason">${esc(link.reason)}</p>`
      + (agent === 'Codex' && codex ? `<p class="reason">${esc(fitSentence(codex))}</p>` : '')
      + `<p class="source">Rule source: <a href="${esc(link.source)}" target="_blank" rel="noopener noreferrer">${esc(host(link.source))}</a></p></li>`;
  });

  const outgoing = model.references.filter(r => r.from === a.path);
  const incoming = model.references.filter(r => r.to === a.path && r.status === 'Found');
  const reference = (r, out) => {
    const label = out ? '@' + r.raw : r.from;
    return `<li>${out ? 'Imports' : 'Imported by'} `
      + (r.status === 'Found' ? contextLink(out ? r.to : r.from, label) : `<span class="mono">${esc(label)}</span> (${esc(r.status)})`)
      + ` <span class="mono">line ${r.line}</span></li>`;
  };
  const references = (items, out) => items.slice(0, 20).map(r => reference(r, out)).join('')
    + (items.length > 20 ? `<li class="fine">Showing 20 of ${items.length}</li>` : '');

  const sameDocument = reader?.path === a.path && reader.text === a.text && reader.view === ui.view;
  const analysisOpen = sameDocument && box.querySelector('.reader-analysis')?.open;
  const otherAgentsOpen = sameDocument && box.querySelector('.other-agents')?.open;
  if (!sameDocument) {
    reader = {path: a.path, text: a.text, view: ui.view, tab: explorer ? 'preview' : 'raw', preview: null};
  }
  const markdown = isMarkdown(a.path);
  const type = EXPLORER_FILE_TYPE[a.kind];
  const description = explorer ? skillDescription(a) : '';
  const activation = explorer ? explorerActivation(a, ui.agent) : null;
  const back = explorer ? `<button type="button" class="explorer-back" data-action="explorer-files">${explorerIcon('chevron-left')}Files</button>` : '';
  const location = a.kind === 'Skill' && explorer ? a.path : dir ? dir + '/' : scopeLabel(dir);
  const title = '<div class="reader-title">' + back
    + `<p class="path">${esc(location)}</p><h2 class="name" id="inspector-name" tabindex="-1">${esc(artifactTitle(a))}</h2>`
    + `<p class="facts"><span>${explorer ? explorerIcon(type.icon) + esc(type.label) : esc(a.kind)}</span>${sizeFacts(a)}`
    + (!explorer && position >= 0 ? `<span>File <b>${position + 1}</b> of <b>${visible.length}</b> shown</span>` : '') + '</p>'
    + (description ? `<p class="reader-skill-description">${esc(description)}</p>` : '')
    + (activation ? `<div class="reader-activation"><p>${explorerStatus(activation)}<span class="activation-agent">${esc(explorerAgent(ui.agent))}</span></p>`
      + `<p class="reader-reason">${esc(tailEllipsis(activation.reason, 280))}</p></div>` : '') + (explorer ? contractPicker(a) : '') + '</div>';

  const analysis = alerts + `<ul class="verdicts" aria-label="Selected agent prediction">${verdicts[0]}</ul>`
    + (explorer ? `<details class="other-agents"${otherAgentsOpen ? ' open' : ''}><summary>Other agents</summary><ul class="verdicts">${verdicts.slice(1).join('')}</ul></details>`
      : `<ul class="verdicts" aria-label="Other agent predictions">${verdicts.slice(1).join('')}</ul>`)
    + `<p class="fine">Working directory ${esc(scopeLabel(model.cwd))} · Claude mode ${esc(CLAUDE_MODES[model.claudeMode])}</p>`
    + '<h3>Connections</h3>'
    + (outgoing.length || incoming.length
      ? `<ul class="connections">${references(outgoing, true)}${references(incoming, false)}</ul>`
      : '<p class="empty-note">No @path references to or from this file.</p>')
    + '<p class="fine">Standalone @path lines found by the limited parser. "Found" means the file is in this inventory, not that an agent loaded it.</p>';

  const content = readerMarkup(markdown);
  box.innerHTML = title + (explorer ? content + `<details class="reader-analysis"${analysisOpen ? ' open' : ''}><summary>Agent analysis &amp; connections</summary>${analysis}</details>`
    : analysis + '<h3>File content</h3>' + content);
  $('reader-source').textContent = a.text;
  if (markdown) setReaderTab(reader.tab);
}

function focusInspector() {
  const heading = $('inspector-name');
  if (heading) heading.focus({preventScroll: true});
  (ui.view === 'explorer' && heading ? heading : $('inspector')).scrollIntoView({block: 'nearest'});
}

// ---------------------------------------------------------------------------------------------
// Instruction chain and budget

function renderChain() {
  const agent = ui.agent;
  const empty = `<p class="empty-note">Nothing is predicted to load for ${esc(agent)} here. The Context Doctor below suggests a next step.</p>`;
  let html;
  if (agent === 'Codex') {
    $('chain-summary').innerHTML = `What <b>Codex</b> is predicted to read in <span class="mono">${esc(scopeLabel(model.cwd))}</span>, from the project root to the working directory: the order the pinned Codex source joins them.`;
    const stages = codexChain(model, budget.codex);
    html = stages.length
      ? '<div class="chain-track">' + stages.map(stage => `<div class="stage"><span class="stage-dir" title="${esc(stage.dir || 'project root')}">${esc(tailEllipsis(stage.dir || 'project root', 34))}</span>`
        + stage.files.map(codexChip).join('')
        + stage.skipped.map(path => `<button class="chip skipped${path === ui.selected ? ' current' : ''}" type="button" data-context-path="${esc(path)}" title="${esc(linkOf(path, 'Codex').reason)}">`
          + `<span class="n">${esc(fileName(path))}</span><span class="why">skipped</span></button>`).join('')
        + '</div>').join('') + '</div>'
      : empty;
  } else {
    $('chain-summary').innerHTML = `What <b>${esc(agent)}</b> is predicted to load in <span class="mono">${esc(scopeLabel(model.cwd))}</span>. Load order is not modeled`
      + (agent === 'Claude Code' ? '; indented files are @path imports found in the text.' : '.');
    const tree = importTree(model, agent, sizes);
    html = tree.length ? `<ol class="tree">${tree.map(node => `<li>${treeNode(node)}</li>`).join('')}</ol>` : empty;
  }
  // Files that could also load, so the chain never pretends to be the whole story.
  const conditional = model.artifacts.filter(a => a.links[agent].status === 'Conditional').length;
  const onDemand = model.artifacts.filter(a => a.links[agent].status === 'On demand').length;
  const more = [conditional ? plural(conditional, 'file') + ' in some situations' : '', onDemand ? plural(onDemand, 'skill') + ' on demand' : ''].filter(Boolean);
  if (more.length) html += `<p class="chain-more">Could also load: ${more.join(', ')}.</p>`;
  $('chain-track').innerHTML = html;
}

function codexChip(e) {
  const partial = e.fit === 'Partially fits';
  const cut = e.fit === 'Beyond limit';
  const detail = partial ? `${exactBytes(e.within)} of ${exactBytes(e.bytes)} read` : cut ? `${exactBytes(e.bytes)}, beyond the limit` : exactBytes(e.bytes);
  return `<button class="chip${e.path === ui.selected ? ' current' : ''}${partial ? ' partial' : ''}${cut ? ' cut' : ''}" type="button" data-context-path="${esc(e.path)}"`
    + (partial ? ` style="--fit:${Math.round(e.within / e.bytes * 100)}%"` : '') + '>'
    + `<span class="n">${esc(fileName(e.path))}</span><span class="b">${esc(detail)}</span></button>`;
}

function treeNode(node) {
  const chip = `<button class="chip${node.path === ui.selected ? ' current' : ''}" type="button" data-context-path="${esc(node.path)}">`
    + `<span class="n">${esc(node.path)}</span><span class="b">${esc(exactBytes(node.bytes))}</span></button>`;
  const children = node.imports.map(i => {
    const via = `<span class="via">@${esc(i.raw)}, line ${i.line}</span>`;
    if (i.kind === 'loaded') return `<li>${via}${treeNode(i.node)}</li>`;
    if (i.kind === 'missing') return `<li>${via}<span class="chip missing"><span class="n">${esc(i.path || i.raw)}</span><span class="why">${esc(i.status)}</span></span></li>`;
    const note = i.kind === 'not-loaded' ? 'in the inventory, but not predicted to load through this import' : 'loaded on its own or earlier in this chain';
    return `<li>${via}<span class="ref">${contextLink(i.path)} ${note}</span></li>`;
  }).join('');
  return chip + (children ? `<ol>${children}</ol>` : '');
}

function renderBudget() {
  const c = budget.codex;
  let html;
  if (c) {
    const r = budgetRuler(c);
    const share = limitShare(c);
    const label = `${exactBytes(c.requested)} in the chain against an assumed ${formatBytes(c.limit)} limit: ${exactBytes(c.within)} read, ${exactBytes(c.beyond)} cut off.`;
    html = '<div class="ruler">'
      + `<p class="ruler-caption">Against the assumed limit <span>linear scale, 0 to ${esc(formatBytes(r.scale))}</span></p>`
      + `<div class="ruler-track" role="img" aria-label="${esc(label)}">`
      + r.segments.map(s => `<span class="ruler-seg ${s.part}" style="left:${s.left}%;width:${s.width}%" title="${esc(s.path)}"></span>`).join('')
      + (r.scale ? `<span class="ruler-limit" style="left:${r.limitAt}%" title="Assumed limit"></span>` : '')
      + '</div>'
      + `<div class="ruler-scale"><span>0</span><span>${esc(formatBytes(r.scale))}</span></div>`;
    if (r.detail) {
      html += `<p class="ruler-caption">The chain alone <span>magnified, linear scale, 0 to ${esc(exactBytes(c.requested))}</span></p>`
        + `<div class="ruler-track" role="img" aria-label="${esc(c.entries.map(e => fileName(e.path) + ' ' + exactBytes(e.bytes)).join(', '))}">`
        + r.detail.map((s, i) => `<span class="ruler-seg${i % 2 ? ' alt' : ''}" style="left:${s.left}%;width:${s.width}%" title="${esc(s.path)}"></span>`).join('')
        + '</div>'
        + `<div class="ruler-scale"><span>0</span><span>${esc(exactBytes(c.requested))}</span></div>`;
    }
    html += '</div><p class="budget-line">'
      + `<span>In the chain <b>${esc(exactBytes(c.requested))}</b></span>`
      + `<span>Read within the limit <b>${esc(exactBytes(c.within))}</b></span>`
      + `<span${c.beyond ? ' class="over"' : ''}>Cut off <b>${esc(exactBytes(c.beyond))}</b></span>`
      + `<span>${esc(share.label)} <b>${esc(share.value)}</b></span></p>`
      + '<p class="hint">Codex reads project instructions up to this many bytes and cuts the rest (pinned source). Your Codex configuration may use a different limit. Sizes are raw file bytes where they were measured (folder import, CLI snapshot) and otherwise UTF-8 bytes of the decoded text (demo, older snapshots). Neither is a token count or a measured session.</p>';
  } else {
    html = `<p class="budget-line"><span>Predicted to load <b>${esc(exactBytes(budget.totals.Expected))}</b></span></p>`
      + `<p class="hint">No byte limit is modeled for ${esc(ui.agent)}. Sizes are raw file bytes where they were measured (folder import, CLI snapshot) and otherwise UTF-8 bytes of the decoded text (demo, older snapshots). Neither is a token count or a measured session.</p>`;
  }
  $('budget-content').innerHTML = html;

  const total = budget.total;
  $('budget-sizes-content').innerHTML = '<div class="size-rows">'
    + STATUSES.map(s => `<div class="size-row">${glyphIcon(s)}<span>${esc(s)}</span>`
      + `<span class="bar"><i style="width:${total ? budget.totals[s] / total * 100 : 0}%"></i></span><span class="b">${esc(formatBytes(budget.totals[s]))}</span></div>`).join('')
    + '</div>'
    + `<p class="fine">${esc(exactBytes(total))} in recognized files for ${esc(ui.agent)}, by predicted status. Search and filters do not change these totals. Full skill text is counted under its status, not its actual discovery payload.</p>`
    + `<h3>Largest files</h3><ul class="largest">`
    + (budget.ranked.slice(0, 8).map(r => `<li>${contextLink(r.path)}<span class="b">${esc(formatBytes(r.bytes))} · ${esc(r.status)}</span></li>`).join('') || '<li class="empty-note">No recognized files.</li>')
    + '</ul>';
}

// ---------------------------------------------------------------------------------------------
// Findings and Context Doctor

function renderFindings() {
  const n = model.warnings.length;
  $('findings-summary').textContent = n ? plural(n, 'finding') + ' from the static checks' : 'None from the static checks';
  $('warnings').innerHTML = model.warnings.map(w => {
    const paths = w.relatedPaths || (w.path ? [w.path] : []);
    return `<li>${flagIcon()}<div><p class="finding-title">${esc(FINDING_TITLES[w.code] || w.code)} <span class="code">${esc(w.code)}</span></p>`
      + `<p>${esc(w.message)}</p>`
      + (paths.length ? `<p class="finding-paths">${paths.map(p => contextLink(p)).join('')}</p>` : '')
      + '</div></li>';
  }).join('') || '<li class="empty-note">No findings from the limited static checks.</li>';

  $('status-notes').innerHTML = summary.notes.length
    ? `<h3 class="notes-head">Status notes for ${esc(ui.agent)}</h3>`
      + '<p class="notes-intro">Not errors. Skipped files are present but the modeled rule does not use them, often on purpose, for example when an override replaces a file. Unknown means the rule could not be determined; check the file.</p>'
      + summary.notes.map(note => `<details class="status-group"${note.paths.length <= 4 ? ' open' : ''}>`
        + `<summary>${glyphIcon(note.status)}<span>${esc(note.status)}</span><span class="count">${note.paths.length}</span></summary><ul>`
        + note.paths.map(p => `<li>${contextLink(p)}<p>${esc(linkOf(p).reason)}</p></li>`).join('')
        + '</ul></details>').join('')
    : '';
}

function renderDoctor() {
  const advice = setupAdvice(model, ui.agent);
  $('doctor').innerHTML = `<div class="section-head"><h2 id="doctor-title">Context Doctor</h2><p class="summary">Setup advice for ${esc(ui.agent)}. Advisory only.</p></div>`
    + `<p class="doctor-status">${esc(advice.status)}</p><p>${esc(advice.message)}</p>`
    + (advice.paths.length ? `<ul>${advice.paths.map(p => `<li>${contextLink(p)}</li>`).join('')}</ul>` : '')
    + `<p><a class="guidance" href="${esc(advice.source)}" target="_blank" rel="noopener noreferrer">Official ${esc(ui.agent)} guidance</a></p>`
    + '<details class="doctor-tips"><summary>Keep context useful</summary><div class="tips">'
    + '<p><b>Instructions.</b> Keep verified commands, recurring pitfalls and project conventions short and specific.</p>'
    + '<p><b>Docs, optional.</b> Keep detailed decisions in separate documents and link them when relevant instead of loading everything.</p>'
    + '<p><b>Skills, optional.</b> Add reusable workflows when a task repeats. Check where the chosen agent looks for them.</p>'
    + '</div></details>'
    + (advice.draft
      ? `<details class="doctor-draft"><summary>Preview the optional ${esc(advice.draft.target)} starter</summary>`
        + `<pre>${esc(advice.draft.text)}</pre>`
        + '<button class="button" id="download-starter" type="button">Download starter draft</button>'
        + '<p class="fine">Saved under a separate file name. Review the placeholders and existing files before renaming it. Nothing is written to your project.</p>'
        + '</details>'
      : '')
    + `<p class="fine">Working directory ${esc(scopeLabel(model.cwd))}${ui.agent === 'Claude Code' ? ' · Claude mode ' + esc(CLAUDE_MODES[model.claudeMode]) : ''}.`
    + ' The inventory may be incomplete; global settings, agent versions and actual session reads are not checked.</p>';
}

// Context tests: user-authored assertions, with the same pure resolver as the CLI.
const contractAgent = () => ui.agent === 'Codex' ? 'codex' : ui.agent === 'Claude Code' ? 'claude' : 'cursor';
const manifest = () => ({schema: 1, checks: ui.contracts});
const serializeContract = data => {
  const pretty = JSON.stringify(data, null, 2) + '\n';
  return utf8Length(pretty) <= MAX_CONTRACT_BYTES ? pretty : JSON.stringify(data);
};
let contractImportGeneration = 0;
function contractPicker(a) {
  const agent = contractAgent();
  const status = a.links[ui.agent].status;
  const fits = agent === 'codex' && /(^|\/)AGENTS(?:\.override)?\.md$/.test(a.path);
  const options = [['Expected', 'Expected to load'], ['On demand', 'Available on demand'], ...(fits ? [['Fits', 'Fits instruction byte budget']] : [])];
  const initial = status === 'On demand' ? 'On demand' : fits && status === 'Expected' ? 'Fits' : 'Expected';
  return '<div class="contract-picker"><label for="contract-expect">Test this file for ' + esc(explorerAgent(ui.agent)) + '</label>'
    + '<div><select id="contract-expect">' + options.map(([value, label]) => '<option value="' + value + '"' + (value === initial ? ' selected' : '') + '>' + label + '</option>').join('')
    + '</select><button class="button" type="button" data-action="add-contract">Add to tests</button></div>'
    + '<p class="fine">Scenario: ' + esc(scopeLabel(model.cwd)) + (agent === 'claude' ? ' · ' + esc(CLAUDE_MODES[model.claudeMode]) : '') + (fits ? ' · assumed limit ' + esc(formatBytes(ui.limit)) : '') + '</p>'
    + '<p id="contract-feedback" role="status"></p></div>';
}
function addContract() {
  const agent = contractAgent();
  const expect = $('contract-expect').value;
  const check = {agent, cwd: model.cwd || '.', path: ui.selected, expect};
  if (agent === 'claude') check.claudeMode = model.claudeMode;
  if (expect === 'Fits') check.budgetBytes = ui.limit;
  const feedback = $('contract-feedback');
  try {
    const normalized = validateContracts({schema: 1, checks: [check]})[0];
    const existing = ui.contracts.length ? validateContracts(manifest()) : [];
    if (existing.some(c => JSON.stringify(c) === JSON.stringify(normalized))) {
      feedback.textContent = 'Already in your tests.';
      return;
    }
    const next = {schema: 1, checks: [...ui.contracts, check]};
    validateContracts(next);
    if (utf8Length(serializeContract(next)) > MAX_CONTRACT_BYTES) throw Error('Contract exceeds 64 KiB.');
    ui.contracts.push(check);
    renderContracts();
    feedback.textContent = 'Added. Open Context tests to review or download.';
  } catch (e) { feedback.textContent = e.message; }
}
function renderContracts() {
  const count = ui.contracts.length;
  $('contract-count').textContent = count ? '(' + count + ')' : '';
  $('contract-download').disabled = !count;
  if (ui.view !== 'contracts') return;
  const box = $('contract-results');
  if (!count) {
    box.innerHTML = '<div class="contract-empty"><h3>No tests yet</h3><p>Open File explorer, select a file and choose Add to tests. Or import an existing contract.</p><button class="button" type="button" data-action="choose-contract-files">Explore files</button></div>';
    return;
  }
  let results;
  let error;
  try {
    results = evaluateContracts({files: ui.files, skipped: report?.skipped ?? 0, limits: report?.limits ?? {entryLimitReached: false}}, validateContracts(manifest()));
  } catch (e) { error = e.message; }
  const passed = results?.filter(r => r.pass).length;
  box.innerHTML = '<p class="contract-summary">' + (error ? 'Inconclusive — ' + esc(error) : '<strong>' + passed + ' passed · ' + (count - passed) + ' failed</strong> in this snapshot') + '</p>'
    + (!report ? '<p class="fine">Browser inventory preview only; scan completeness is not verified. Run the CLI for CI results.</p>' : '<p class="fine">Point-in-time preview. Rerun the CLI after changing project files.</p>')
    + '<ul class="contract-list">' + ui.contracts.map((c, i) => {
      const result = results?.[i];
      const tone = result ? result.pass ? 'pass' : 'fail' : 'unknown';
      const label = result ? result.pass ? 'Pass' : 'Fail' : 'Inconclusive';
      return '<li><div class="contract-row"><div><span class="contract-status ' + tone + '">' + label + '</span><strong>' + esc(c.path) + '</strong>'
        + '<p class="fine">' + esc(c.agent + ' · ' + c.cwd + (c.agent === 'claude' ? ' · ' + (c.claudeMode ?? 'fallback') : '') + (c.expect === 'Fits' ? ' · ' + (c.budgetBytes ?? DEFAULT_CODEX_BUDGET) + ' bytes' : '')) + '</p></div>'
        + '<button class="button" type="button" data-action="remove-contract" data-index="' + i + '" aria-label="Remove test ' + (i + 1) + '">Remove</button></div>'
        + '<p>Expected: <b>' + esc(c.expect) + '</b>' + (result ? ' · Modeled: <b>' + esc(result.actual) + '</b></p><p class="fine">' + esc(result.reason) : '') + '</p></li>';
    }).join('') + '</ul>';
}
$('contract-download').addEventListener('click', () => {
  if (ui.contracts.length) download(new Blob([serializeContract(manifest())], {type: 'application/json'}), 'contextcanvas.contracts.json');
});
$('contract-import').addEventListener('change', async event => {
  const input = event.target;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  const generation = ui.generation;
  const importGeneration = ++contractImportGeneration;
  try {
    if (file.size > MAX_CONTRACT_BYTES) throw Error('Contract exceeds 64 KiB.');
    const data = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer()));
    validateContracts(data);
    if (generation !== ui.generation || importGeneration !== contractImportGeneration) return;
    // Import replaces the draft only after successful validation.
    ui.contracts = data.checks;
    $('contract-message').textContent = 'Imported contract; replaced the previous draft.';
    renderContracts();
  } catch (e) {
    if (generation === ui.generation && importGeneration === contractImportGeneration) $('contract-message').textContent = 'Could not import contract: ' + e.message;
  }
});

// ---------------------------------------------------------------------------------------------
// Actions

function clearFilters() {
  ui.filter = 'all';
  ui.query = '';
  ui.category = 'All';
  $('search').value = '';
  $('category').value = 'All';
}

// File links in panels: show the file, clearing filters only if they hide it, then move focus to the readout.
function follow(path) {
  if (!artifactByPath.has(path)) return;
  if (ui.view === 'overview' || ui.view === 'contracts') ui.view = 'explorer';
  if (ui.view === 'explorer') {
    ui.explorerPane = 'reader';
    ui.explorerFocus = path;
  }
  if (!visible.some(a => a.path === path)) clearFilters();
  ui.selected = path;
  ui.centre = true;
  render();
  focusInspector();
}

function setAgent(agent, announce = false) {
  if (agent === ui.agent) return;
  ui.previousAgent = ui.agent;
  ui.agent = agent;
  render();
  if (announce) $('announce').textContent = `${agent} selected. ${loadedCount(agent)} of ${model.artifacts.length} files predicted to load.`;
}

function reset(name, files, note, start = {}) {
  reader = null;
  ui.contracts = [];
  $('contract-message').textContent = '';
  $('scenario').open = false;
  ui.files = files;
  ui.project = name;
  ui.note = note;
  $('scope').value = start.cwd || '';
  clearFilters();
  ui.windowStart = 0;
  ui.explorerPane = 'files';
  ui.explorerFocus = null;
  ui.expanded = new Set();
  ui.fullGroups = new Set();
  analyzeNow();
  ui.selected = start.path && artifactByPath.has(start.path) ? start.path : ordered[0]?.path ?? null;
  render();
}

function showError(e) {
  $('error').textContent = e ? String(e.message || e) : '';
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadDemo() {
  ui.generation++;
  showError('');
  reset(DEMO_NAME, DEMO, DEMO_NOTE, DEMO_START);
}

function loadReport({project, files, agent, scannedAt, skipped, limits}) {
  $('report-date').hidden = false;
  $('report-refresh').hidden = false;
  $('scan-details').hidden = false;
  const stamp = $('scan-time');
  stamp.dateTime = scannedAt;
  stamp.textContent = new Date(scannedAt).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZone: 'UTC', timeZoneName: 'short'
  });
  $('scan-limits').textContent = `Limits per scan: ${MAX_FILES} files, ${formatBytes(MAX_BYTES)} per file and ${limits.maxEntries.toLocaleString()} directory entries.`;
  if (skipped || limits.entryLimitReached) {
    $('scan-details-label').textContent = limits.entryLimitReached
      ? 'Partial scan · entry limit reached' : `Scan details · ${plural(skipped, 'entry skipped', 'entries skipped')}`;
  }
  const reasons = [
    [limits.size, 'over the file size limit'],
    [limits.count, 'beyond the file count limit'],
    [limits.permissions, 'with permission denied'],
    [limits.unreadable, 'unreadable or changed during the scan'],
    [limits.symlinks, 'symbolic links'],
    [limits.excluded, 'excluded by name, including any descendants'],
    [limits.unsupported, 'unsupported entries']
  ];
  if (limits.entryLimitReached) reasons.push([null, 'Some directory contents were left unvisited.']);
  const list = $('scan-skips');
  for (const [count, reason] of reasons) {
    if (count === 0) continue;
    const item = document.createElement('li');
    item.textContent = count === null ? reason : `${count.toLocaleString()} ${reason}`;
    list.append(item);
  }
  list.hidden = !list.childElementCount;
  if (AGENTS.includes(agent)) ui.agent = agent;
  reset(project, files, '');
}

// ---------------------------------------------------------------------------------------------
// Events

document.addEventListener('click', event => {
  if (event.target.closest('#download-starter')) {
    const draft = setupAdvice(model, ui.agent).draft;
    if (draft) download(new Blob([draft.text], {type: 'text/markdown;charset=utf-8'}), draft.filename);
    return;
  }
  const target = event.target.closest('[data-path], [data-context-path], [data-action], [data-view]');
  if (!target) return;
  const {action, view, contextPath, path, group} = target.dataset;
  if (view) {
    ui.view = view;
    if (view === 'explorer') ui.explorerPane = 'files';
    render();
    if (view === 'contracts') $('contracts-title').focus({preventScroll: true});
    return;
  }
  if (action === 'overview-filter') {
    exploreOverview(target.dataset.filter);
    return;
  }
  if (action === 'overview-category') {
    exploreOverview('all', target.dataset.kind);
    return;
  }
  if (action === 'overview-review') {
    ui.view = 'spectrum';
    render();
    $('findings-title').focus({preventScroll: true});
    $('findings').scrollIntoView({block: 'start'});
    return;
  }
  if (action === 'choose-contract-files') {
    exploreOverview();
    return;
  }
  if (action === 'open-contracts') {
    ui.view = 'contracts';
    render();
    $('contracts-title').focus({preventScroll: true});
    return;
  }
  if (action === 'add-contract') {
    addContract();
    return;
  }
  if (action === 'remove-contract') {
    ui.contracts.splice(Number(target.dataset.index), 1);
    renderContracts();
    $('contracts-title').focus({preventScroll: true});
    return;
  }
  if (action === 'demo') {
    loadDemo();
    return;
  }
  if (action === 'explorer-files') {
    ui.explorerPane = 'files';
    $('bench').dataset.explorerPane = 'files';
    const current = $('explorer-list').querySelector('[aria-current="true"]');
    (current ?? $('spectrum-title')).focus();
    return;
  }
  if (action === 'clear-filters') {
    clearFilters();
    render();
    $('search').focus();
    return;
  }
  if (action === 'toggle-group') {
    const open = target.getAttribute('aria-expanded') === 'true';
    if (open) ui.expanded.delete(group); else ui.expanded.add(group);
    target.setAttribute('aria-expanded', String(!open));
    $(target.getAttribute('aria-controls')).hidden = open;
    return;
  }
  if (action === 'show-group') {
    ui.fullGroups.add(group);
    keepingFocus(renderFiles);
    return;
  }
  if (contextPath !== undefined) {
    follow(contextPath);
    return;
  }
  if (target.classList.contains('option')) {
    probe(path, {glide: true});
    $('options').focus({preventScroll: true});
    return;
  }
  if (target.classList.contains('explorer-file')) {
    ui.explorerFocus = path;
    ui.explorerPane = 'reader';
    probe(path);
    if (compactExplorer.matches) focusInspector();
    else {
      $('inspector-name')?.scrollIntoView({block: 'nearest'});
      $('announce').textContent = artifactTitle(artifactByPath.get(path)) + ' opened in the reader.';
    }
    return;
  }
  probe(path);
  if (target.classList.contains('row')) focusInspector();
});

$('explorer-list').addEventListener('keydown', event => {
  const keys = ['ArrowUp', 'ArrowDown', 'Home', 'End'];
  const current = event.target.closest('.explorer-file');
  if (!current || !keys.includes(event.key)) return;
  event.preventDefault();
  const items = [...$('explorer-list').querySelectorAll('.explorer-file')];
  const at = items.indexOf(current);
  const moves = {ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: items.length - 1};
  const next = items[Math.max(0, Math.min(moves[event.key], items.length - 1))];
  current.tabIndex = -1;
  next.tabIndex = 0;
  ui.explorerFocus = next.dataset.path;
  next.focus();
});

$('inspector').addEventListener('click', event => {
  const tab = event.target.closest('[data-reader-tab]');
  if (tab) {
    setReaderTab(tab.dataset.readerTab);
    tab.focus({preventScroll: true});
    return;
  }
  const link = event.target.closest('[data-reader-path]');
  if (!link) return;
  event.preventDefault();
  const {readerPath, readerHeading} = link.dataset;
  if (readerPath !== ui.selected || !readerHeading) follow(readerPath);
  if (!readerHeading || !$('reader-preview')) return;
  setReaderTab('preview');
  const heading = $(readerHeading);
  if (heading) {
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: 'nearest'});
  }
});

$('inspector').addEventListener('keydown', event => {
  const tab = event.target.dataset.readerTab;
  if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 'preview' : event.key === 'End' ? 'raw'
    : tab === 'preview' ? 'raw' : 'preview';
  setReaderTab(next);
  $('reader-tab-' + next).focus({preventScroll: true});
});

$('options').addEventListener('keydown', event => {
  const at = visible.findIndex(a => a.path === ui.selected);
  const page = layout ? layout.capacity : 1;
  const moves = {ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: visible.length - 1, PageDown: at + page, PageUp: at - page};
  if (event.key in moves) {
    event.preventDefault();
    const next = visible[Math.max(0, Math.min(visible.length - 1, moves[event.key]))];
    if (next) probe(next.path);
    return;
  }
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    const i = AGENTS.indexOf(ui.agent) + (event.key === 'ArrowDown' ? 1 : -1);
    if (i >= 0 && i < AGENTS.length) setAgent(AGENTS[i], true);
    return;
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    focusInspector();
  }
});

document.addEventListener('change', event => {
  const t = event.target;
  if (t.name === 'agent' || t.name === 'agent-phone') setAgent(t.value);
  else if (t.name === 'filter') {
    ui.filter = t.value;
    render();
  }
});

$('search').addEventListener('input', () => {
  ui.query = $('search').value;
  render();
});
$('category').addEventListener('change', () => {
  ui.category = $('category').value;
  render();
});
for (const id of ['scope', 'claude-mode']) {
  $(id).addEventListener('change', () => {
    try {
      analyzeNow();
      showError('');
    } catch (e) {
      $('scope').value = model.cwd;
      showError(e);
      return;
    }
    render();
  });
}
$('budget-limit').addEventListener('change', () => {
  const n = $('budget-limit').valueAsNumber;
  if (!Number.isInteger(n) || n < 0 || n > 1024) {
    $('budget-limit').value = ui.limit / 1024;
    showError('Budget must be a whole number between 0 and 1024 KiB.');
    return;
  }
  ui.limit = n * 1024;
  showError('');
  budget = budgetFor(ui.agent, ui.limit);
  keepingFocus(() => {
    renderInspector();
    renderChain();
    renderBudget();
  });
});

$('demo').addEventListener('click', loadDemo);

// Browser folder import. Paths are relative to the chosen folder; unrecognized files are never read.
$('folder').addEventListener('change', async e => {
  const token = ++ui.generation;
  showError('');
  try {
    const input = [...e.target.files];
    if (!input.length) return;
    const next = [];
    let skipped = 0;
    for (const f of input) {
      const p = f.webkitRelativePath.split('/').slice(1).join('/');
      if (!kind(p)) continue;
      if (f.size > MAX_BYTES || next.length >= MAX_FILES) {
        skipped++;
        continue;
      }
      // Not File.text(): that drops a leading BOM. One decoder for folder and CLI keeps both identical.
      const raw = new Uint8Array(await f.arrayBuffer());
      next.push({path: p, bytes: raw.length, text: decodeUtf8(raw)});
    }
    if (token !== ui.generation) return;
    reset(input[0].webkitRelativePath.split('/')[0], next, `Browser folder scan • ${skipped} capped • hidden files may be omitted; CLI snapshot recommended`);
  } catch (err) {
    if (token === ui.generation) showError(err);
  } finally {
    e.target.value = '';
  }
});

// CLI snapshot import. The whole snapshot is rejected if any entry is invalid.
$('snapshot').addEventListener('change', async e => {
  const token = ++ui.generation;
  showError('');
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > MAX_BYTES * MAX_FILES + 1000000) throw Error('Snapshot too large');
    const v = JSON.parse(await f.text());
    // Everything in a snapshot is untrusted. The optional raw size must be plausible for the text;
    // snapshots without it (older scanner versions) stay valid and are measured as decoded text.
    const valid = x => x && typeof x === 'object' && kind(x.path) && typeof x.text === 'string' && utf8Length(x.text) <= MAX_BYTES
      && (x.bytes === undefined || rawSizeFits(x.text, x.bytes));
    if (v === null || typeof v !== 'object' || v.schema !== 1 || !Array.isArray(v.files) || v.files.length > MAX_FILES || !v.files.every(valid)) {
      throw Error('Invalid snapshot');
    }
    if (token === ui.generation) reset(String(v.project || 'Imported project'), v.files.map(({path, text, bytes}) => ({path, text, bytes})), `CLI snapshot • ${Number(v.skipped) || 0} skipped • local file contents loaded`);
  } catch (err) {
    if (token === ui.generation) showError(err);
  } finally {
    e.target.value = '';
  }
});

$('export').addEventListener('click', () => {
  download(new Blob([JSON.stringify(audit(model), null, 2)], {type: 'application/json'}), 'contextcanvas-audit.json');
});

// Overview strip: click or drag to move the window; the probe follows to the nearest file.
(() => {
  const svg = $('overview-svg');
  let dragging = false;
  const moveTo = clientX => {
    if (!layout || !visible.length) return;
    const box = svg.getBoundingClientRect();
    const k = Math.max(0, Math.min(visible.length - 1, Math.floor((clientX - box.left) / box.width * visible.length)));
    ui.windowStart = k - Math.floor(layout.capacity / 2);
    probe(visible[k].path);
  };
  svg.addEventListener('pointerdown', event => {
    dragging = true;
    svg.setPointerCapture(event.pointerId);
    moveTo(event.clientX);
  });
  svg.addEventListener('pointermove', event => {
    if (dragging) moveTo(event.clientX);
  });
  svg.addEventListener('pointerup', () => {
    dragging = false;
  });
})();

new ResizeObserver(() => {
  if (model && !phone.matches && ui.view === 'spectrum' && visible.length) drawSpectrum();
}).observe($('field'));
phone.addEventListener('change', () => {
  if (ui.view === 'spectrum') render();
});

buildControls();
if (report) loadReport(report);
else {
  for (const control of document.querySelectorAll('[data-browser-only]')) control.hidden = false;
  loadDemo();
}
