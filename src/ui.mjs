import {AGENTS, STATUSES, analyze, audit, kind, MAX_BYTES, MAX_FILES, setupAdvice, contextBudget, DEFAULT_CODEX_BUDGET} from './core.mjs';
import {DEMO} from './demo.mjs';

// Browser UI. Every value derived from user files goes through esc() or textContent.
// HTML templates are concatenated without extra whitespace so the rendered markup stays compact.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// UI state.
let files = DEMO;
let project = 'Studio sample';
let agent = AGENTS[0];
let selected = 'AGENTS.md';
let model;
let filter = '';
let category = 'All';
let scanNote = 'Synthetic sample • no files from your device';
let generation = 0;
let budgetLimit = DEFAULT_CODEX_BUDGET;

const icons = {Instructions: '§', Skill: '✦', Rule: '◇', Knowledge: '▤'};
// One plain-language meaning per status, shared by the legend, badges, inspector and Budget Explorer.
const STATUS_HELP = {
  'Expected': 'Predicted to load automatically for this agent and working directory.',
  'Conditional': 'May load only in some situations: another directory, matching files or settings.',
  'On demand': 'A skill this agent supports. It can be activated when relevant.',
  'Not auto-loaded': 'No automatic loading is modeled. The agent can still read it when asked.',
  'Skipped': 'Present but not used by the modeled rule: empty, or replaced by another file.',
  'Unknown': 'Could not be determined from the supported rules or file format.'
};
const badge = s => `<span class="tag ${s.toLowerCase().replaceAll(' ', '-')}" title="${esc(STATUS_HELP[s])}"><i></i>${esc(s)}</span>`;
const legend = () => '<p>Status guide · predictions from documented rules, not observations of a session</p><dl>'
  + STATUSES.map(s => `<div><dt>${badge(s)}</dt><dd>${esc(STATUS_HELP[s])}</dd></div>`).join('')
  + '</dl>';
const fileButton = path => `<button class="filelink" data-context-path="${esc(path)}">${esc(path)} ↗</button>`;

function referencePanel(a) {
  const outgoing = model.references.filter(r => r.from === a.path);
  const incoming = model.references.filter(r => r.to === a.path && r.status === 'Found');
  const rows = (items, direction) => items.slice(0, 20).map(r => {
    const target = direction === 'out' ? r.to : r.from;
    const label = direction === 'out' ? '@' + r.raw : r.from;
    return '<li>'
      + `<div class="ref-meta"><span>${direction === 'out' ? 'Outgoing' : 'Incoming'} · line ${r.line}</span><span>${esc(r.status)}</span></div>`
      + (r.status === 'Found'
        ? `<button class="filelink" data-context-path="${esc(target)}">${esc(label)} ↗</button>`
        : `<span class="ref-label">${esc(label)}</span>`)
      + '</li>';
  }).join('') + (items.length > 20 ? `<li class="ref-meta">Showing 20 of ${items.length}</li>` : '');
  return '<div class="divider"></div>'
    + '<h3>File relationships <small>STATIC</small></h3>'
    + '<p class="reason">Standalone @path references found by the limited parser. Found means present in the inventory, not loaded by an agent.</p>'
    + (outgoing.length || incoming.length
      ? `<ul class="ref-list">${rows(outgoing, 'out')}${rows(incoming, 'in')}</ul>`
      : '<p class="reason">No supported references found in this inventory.</p>');
}

function doctorPanel() {
  const advice = setupAdvice(model, agent);
  return '<div class="section-title"><h2>Context Doctor</h2><span>SETUP GUIDE · ADVISORY</span></div>'
    + '<div class="doctor-advice">'
    + `<strong>${esc(advice.status)}</strong><p>${esc(advice.message)}</p>`
    + (advice.paths.length ? `<div class="finding-paths">${advice.paths.map(fileButton).join('')}</div>` : '')
    + `<a href="${esc(advice.source)}" target="_blank" rel="noopener noreferrer">Read official agent guidance ↗</a>`
    + '</div>'
    + '<div class="doctor-grid">'
    + '<div><b>01 · Instructions</b><p>Keep verified commands, recurring pitfalls and project conventions short and specific.</p></div>'
    + '<div><b>02 · Docs (optional)</b><p>Keep detailed decisions in separate documents; link them when relevant instead of injecting everything.</p></div>'
    + '<div><b>03 · Skills (optional)</b><p>Add reusable workflows when a task repeats. Check the chosen agent\'s supported location.</p></div>'
    + '</div>'
    + (advice.draft
      ? '<details class="doctor-draft">'
        + `<summary>Preview optional ${esc(advice.draft.target)} starter</summary>`
        + `<pre>${esc(advice.draft.text)}</pre>`
        + '<button id="download-starter" class="quiet">↓ Download starter draft</button>'
        + '<p class="reason">Separate draft filename; review placeholders and existing files before renaming. Nothing is written to your project.</p>'
        + '</details>'
      : '')
    + `<p class="reason">Selected agent: ${esc(agent)} · Scope: ${esc(model.cwd || '. (root)')}${agent === 'Claude Code' ? ' · Mode: ' + esc(model.claudeMode) : ''}.`
    + ' Inventory may be incomplete; global settings, agent versions and actual session reads are not verified.</p>';
}

const byteLabel = n => n < 1024 ? n.toLocaleString('en-US') + ' B' : (n / 1024).toFixed(2) + ' KiB';

function budgetPanel() {
  const b = contextBudget(model, agent, budgetLimit);
  const c = b.codex;
  $('budget-controls').hidden = !c;
  const groups = Object.entries(b.totals).map(([status, bytes]) => '<div class="budget-row">'
    + `<div>${badge(status)} <strong>${byteLabel(bytes)}</strong></div>`
    + `<div class="budget-track"><i style="width:${b.total ? 100 * bytes / b.total : 0}%"></i></div>`
    + '</div>').join('');
  const chain = c
    ? '<div class="budget-scenario"><h3>Codex project-doc scenario</h3>'
      + `<div class="budget-numbers"><strong>${byteLabel(c.requested)}</strong> requested / ${byteLabel(c.limit)} assumed limit</div>`
      + `<div class="budget-track"><i class="${c.beyond ? 'overflow' : ''}" style="width:${c.limit ? Math.min(100, c.within / c.limit * 100) : 0}%"></i></div>`
      + `<p class="reason">${c.beyond ? byteLabel(c.beyond) + ' beyond the assumed limit. Review these files before a session.' : 'No overflow in the modeled chain.'} This is not a report of what Codex loaded.</p>`
      + `<details ${c.beyond ? 'open' : ''}><summary>Root-to-directory instruction chain (${c.entries.length})</summary>`
      + (c.entries.length
        ? `<ul class="budget-list">${c.entries.map(r => `<li>${fileButton(r.path)}<span>${byteLabel(r.bytes)} · ${esc(r.fit)}${r.beyond ? ' · ' + byteLabel(r.beyond) + ' beyond' : ''}</span></li>`).join('')}</ul>`
        : '<p class="reason">No expected project instructions in the selected inventory.</p>')
      + '</details>'
      + `<a href="${esc('https://learn.chatgpt.com/docs/agent-configuration/agents-md')}" target="_blank" rel="noopener noreferrer">Documented project instruction limit ↗</a>`
      + '</div>'
    : '<p class="reason">No vendor limit modeled for this agent; size is shown for review only.</p>';
  return `<div class="budget-numbers"><strong>${byteLabel(b.total)}</strong> total recognized text · ${esc(agent)}</div>`
    + '<p class="reason">Inventory size by predicted activation, independent of search and category filters. Full skill text is counted under its modeled status, not its actual discovery payload.</p>'
    + groups
    + chain
    + `<details class="budget-ranked"><summary>Largest files (up to 8 of ${b.ranked.length})</summary>`
    + `<ul class="budget-list">${b.ranked.slice(0, 8).map(r => `<li>${fileButton(r.path)}<span>${byteLabel(r.bytes)} · ${esc(r.status)}</span></li>`).join('') || '<li>No recognized files.</li>'}</ul>`
    + '</details>'
    + `<p class="reason">Measured UTF-8 bytes of decoded text, not raw disk bytes, tokens, billing or session usage. Scope: ${esc(model.cwd || '. (root)')}.`
    + ' Incomplete inventory, global settings, trust, fallback names and runtime behavior can change results.</p>';
}

function inspectorPanel(a) {
  if (!a) return '<p class="empty">Select an artifact.</p>';
  const link = a.links[agent];
  return `<div class="eyebrow">ARTIFACT / ${esc(a.kind.toUpperCase())}</div>`
    + `<h2 tabindex="-1">${esc(a.path.split('/').at(-1))}</h2>`
    + `<p class="path">${esc(a.path)}</p>`
    + '<div class="divider"></div>'
    + `<h3>Why ${esc(agent)}?</h3>`
    + `<p class="ref-meta">Scope: ${esc(model.cwd || '. (root)')}${agent === 'Claude Code' ? ' · Mode: ' + esc(model.claudeMode) : ''}</p>`
    + badge(link.status)
    + `<p class="status-help">${esc(STATUS_HELP[link.status])}</p>`
    + `<p class="reason">${esc(link.reason)}</p>`
    + `<a href="${esc(link.source)}" target="_blank" rel="noopener noreferrer">View rule source ↗</a>`
    + '<div class="divider"></div>'
    + '<h3>Across agents</h3>'
    + AGENTS.map(x => `<div class="compare"><span>${esc(x)}</span>${badge(a.links[x].status)}</div>`).join('')
    + referencePanel(a)
    + '<div class="divider"></div>'
    + '<h3>File preview <small>READ ONLY</small></h3>'
    + `<pre>${esc(a.text)}</pre>`;
}

function render() {
  model = analyze(files, {cwd: $('scope').value.trim(), claudeMode: $('claude-mode').value});
  $('project').textContent = project;
  $('scan-note').textContent = scanNote;

  $('agents').innerHTML = AGENTS.map(a => `<button class="agent ${agent === a ? 'active' : ''}" data-agent="${esc(a)}" aria-pressed="${agent === a}">`
    + `<span class="agent-icon">${a === 'Codex' ? '⌘' : a === 'Claude Code' ? '✳' : '◈'}</span>`
    + `<span>${esc(a)}<small>${model.artifacts.filter(f => f.links[a].status === 'Expected').length} expected</small></span>`
    + '</button>').join('');
  $('total').textContent = model.artifacts.length;
  $('expected').textContent = model.artifacts.filter(a => a.links[agent].status === 'Expected').length;
  $('issues').textContent = model.warnings.length;

  // Search and category filters affect the map and matrix only.
  const visible = model.artifacts.filter(a => (category === 'All' || a.kind === category) && a.path.toLowerCase().includes(filter.toLowerCase()));
  if (!visible.some(a => a.path === selected)) selected = visible[0]?.path;
  $('map-title').textContent = agent;
  $('map').innerHTML = STATUSES.map(s => {
    const items = visible.filter(a => a.links[agent].status === s);
    if (!items.length) return '';
    return `<section class="group"><div class="group-head">${badge(s)}<span>${items.length}</span></div>`
      + '<div class="nodes">'
      + items.map(a => `<button class="node ${selected === a.path ? 'selected' : ''}" data-path="${esc(a.path)}" aria-pressed="${selected === a.path}">`
        + `<span class="glyph">${icons[a.kind]}</span>`
        + `<span><b>${esc(a.path.split('/').at(-1))}</b><small>${esc(a.path)}</small></span>`
        + '</button>').join('')
      + '</div></section>';
  }).join('') || '<p class="empty">No matching artifacts.</p>';
  $('matrix').innerHTML = visible.map(a => `<tr><td><button class="filelink" data-path="${esc(a.path)}">${esc(a.path)}</button></td>`
    + AGENTS.map(x => `<td>${badge(a.links[x].status)}</td>`).join('')
    + '</tr>').join('');

  $('doctor').innerHTML = doctorPanel();
  $('budget-content').innerHTML = budgetPanel();
  $('warnings').innerHTML = model.warnings.map(w => '<li>'
    + `<strong>${esc(w.relatedPaths ? 'Identical instructions' : w.path || 'Workspace')}</strong>`
    + `<span>${esc(w.message)}</span>`
    + (w.relatedPaths ? `<div class="finding-paths">${w.relatedPaths.map(fileButton).join('')}</div>` : '')
    + '</li>').join('') || '<li>No issues in the limited static checks.</li>';
  $('inspector').innerHTML = inspectorPanel(model.artifacts.find(x => x.path === selected));
}

function reset(name, next, note) {
  files = next;
  project = name;
  scanNote = note;
  selected = 'AGENTS.md';
  $('scope').value = '';
  $('search').value = '';
  filter = '';
  category = 'All';
  $('category').value = 'All';
  render();
}

function error(e) {
  $('error').textContent = String(e.message || e);
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// render() replaces these controls; return focus to the re-rendered equivalent so keyboard users keep their place.
$('agents').addEventListener('click', e => {
  const b = e.target.closest('[data-agent]');
  if (!b) return;
  agent = b.dataset.agent;
  render();
  $('agents').querySelector(`[data-agent="${CSS.escape(agent)}"]`)?.focus();
});
for (const id of ['map', 'matrix']) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('[data-path]');
    if (!b) return;
    selected = b.dataset.path;
    render();
    $(id).querySelector(`[data-path="${CSS.escape(selected)}"]`)?.focus();
  });
}
// File links in panels clear filters so the target is always visible, then move focus to the inspector.
for (const id of ['inspector', 'warnings', 'doctor', 'budget']) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('[data-context-path]');
    if (!b) return;
    selected = b.dataset.contextPath;
    filter = '';
    category = 'All';
    $('search').value = '';
    $('category').value = 'All';
    render();
    $('inspector').querySelector('h2')?.focus();
  });
}

$('budget-limit').addEventListener('change', () => {
  const n = $('budget-limit').valueAsNumber;
  if (!Number.isInteger(n) || n < 0 || n > 1024) {
    $('budget-limit').value = budgetLimit / 1024;
    error('Budget must be a whole number between 0 and 1024 KiB.');
    return;
  }
  budgetLimit = n * 1024;
  error('');
  $('budget-content').innerHTML = budgetPanel();
});
$('search').addEventListener('input', e => {
  filter = e.target.value;
  render();
});
$('category').addEventListener('change', e => {
  category = e.target.value;
  render();
});
$('scope').addEventListener('change', () => {
  try {
    render();
    error('');
  } catch (e) {
    $('scope').value = model.cwd;
    error(e);
  }
});
$('claude-mode').addEventListener('change', () => {
  try {
    render();
  } catch (e) {
    error(e);
  }
});

$('demo').onclick = () => {
  generation++;
  error('');
  reset('Studio sample', DEMO, 'Synthetic sample • no files from your device');
};

// Browser folder import. Paths are relative to the chosen folder; unrecognized files are never read.
$('folder').onchange = async e => {
  const token = ++generation;
  error('');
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
      next.push({path: p, text: await f.text()});
    }
    if (token !== generation) return;
    reset(input[0].webkitRelativePath.split('/')[0], next, `Browser folder scan • ${skipped} capped • hidden files may be omitted; CLI snapshot recommended`);
  } catch (e) {
    if (token === generation) error(e);
  } finally {
    e.target.value = '';
  }
};

// CLI snapshot import. The whole snapshot is rejected if any entry is invalid.
$('snapshot').onchange = async e => {
  const token = ++generation;
  error('');
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > MAX_BYTES * MAX_FILES + 1000000) throw Error('Snapshot too large');
    const v = JSON.parse(await f.text());
    if (v.schema !== 1 || !Array.isArray(v.files) || v.files.length > MAX_FILES
      || !v.files.every(x => x && kind(x.path) && typeof x.text === 'string' && new TextEncoder().encode(x.text).length <= MAX_BYTES)) {
      throw Error('Invalid snapshot');
    }
    if (token === generation) reset(String(v.project || 'Imported project'), v.files, `CLI snapshot • ${Number(v.skipped) || 0} skipped • local file contents loaded`);
  } catch (e) {
    if (token === generation) error(e);
  } finally {
    e.target.value = '';
  }
};

$('doctor').addEventListener('click', e => {
  if (!e.target.closest('#download-starter')) return;
  const draft = setupAdvice(model, agent).draft;
  if (!draft) return;
  download(new Blob([draft.text], {type: 'text/markdown;charset=utf-8'}), draft.filename);
});
$('export').onclick = () => {
  download(new Blob([JSON.stringify(audit(model), null, 2)], {type: 'application/json'}), 'contextcanvas-audit.json');
};
for (const b of document.querySelectorAll('[data-view]')) {
  b.onclick = () => {
    const matrix = b.dataset.view === 'matrix';
    $('matrix-wrap').hidden = !matrix;
    $('map-wrap').hidden = matrix;
    for (const x of document.querySelectorAll('[data-view]')) x.setAttribute('aria-pressed', String(x === b));
  };
}

$('legend').innerHTML = legend();
render();
