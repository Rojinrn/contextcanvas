// ContextCanvas B.2 "Context Instrument, refined": design prototype.
//
// Reads a synthetic inventory produced by tools/build-inventories.mjs (real core output) and draws:
//   - the context spectrum: every file (column) for every agent (row), read by a probe;
//   - the instruction chain with its byte ruler (the budget explorer);
//   - the readout, findings and Context Doctor.
// No dependencies and no network access. Prototype only; production code lives in src/.

(function () {
  'use strict';

  // ---------------------------------------------------------------------------------------------
  // Constants and small helpers

  const MIN_PITCH = 24;          // narrowest column, in CSS pixels (also the pointer target width)
  const MAX_PITCH = 64;          // widest column when few files are shown
  const ROW = 46;                // height of one agent row
  const FLAG_LANE = 14;          // space above the rows for finding flags
  const COLLAPSE_OVER = 60;      // phone list: collapse folder groups when the view is longer
  const GROUP_SLICE = 40;        // phone list: rows shown in an open group before "Show all"
  const STATUS_HELP = {
    'Expected': 'Predicted to load automatically for this agent and working directory.',
    'Conditional': 'May load only in some situations: another directory, matching files or settings.',
    'On demand': 'A skill this agent supports. It can be activated when relevant.',
    'Not auto-loaded': 'No automatic loading is modeled. The agent can still read it when asked.',
    'Skipped': 'Present but not used by the modeled rule: empty, or replaced by another file.',
    'Unknown': 'Could not be determined from the supported rules or file format.'
  };
  const SHORT_AGENT = {'Codex': 'Codex', 'Claude Code': 'Claude', 'Cursor rules': 'Cursor'};
  const CODE_TITLES = {
    'import-target-missing': 'Import points to a missing file',
    'import-outside-scope': 'Import outside the scanned folder',
    'import-cycle': 'Import cycle',
    'skill-metadata-incomplete': 'Skill metadata incomplete',
    'duplicate-instructions': 'Identical instruction files',
    'no-root-instructions': 'No root instructions'
  };

  const $ = id => document.getElementById(id);
  // The readout is one element that moves: beside the spectrum on wide screens, inline on phones.
  const readoutEl = document.getElementById('readout');
  const bench = document.querySelector('.bench');
  const parkReadout = () => { if (readoutEl.parentElement !== bench) bench.insertBefore(readoutEl, document.querySelector('.notes')); };
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
  const dirOf = path => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const baseOf = path => path.split('/').pop();
  const scopeLabel = key => key === '.' ? 'project root' : key;
  const host = url => { try { return new URL(url).host; } catch { return url; } };
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 719px)');

  function formatBytes(n, exact = false) {
    if (exact || n < 1024) return n.toLocaleString('en') + ' B';
    return (n % 1024 === 0 ? n / 1024 : (n / 1024).toFixed(1)) + ' KiB';
  }

  function middleEllipsis(text, max) {
    if (text.length <= max) return text;
    const keep = max - 1;
    return text.slice(0, Math.ceil(keep / 2)) + '…' + text.slice(text.length - Math.floor(keep / 2));
  }

  // Directory label for a band: the whole path if it fits, else its last folder, else that shortened.
  function bandLabel(dir, max) {
    if (dir.length <= max) return dir;
    const last = baseOf(dir);
    return last.length <= max ? last : tailEllipsis(last, max);
  }

  function tailEllipsis(text, max) {
    if (max < 2) return '';
    return text.length <= max ? text : '…' + text.slice(text.length - max + 1);
  }

  // ---------------------------------------------------------------------------------------------
  // State

  const params = new URLSearchParams(location.search);
  const state = {
    inventory: params.get('inv') || 'demo',
    agent: null,
    scope: null,
    file: null,          // index into data.files
    filter: params.get('filter') || 'all',
    query: params.get('q') || '',
    limit: Number(params.get('limit')) || 32768,
    windowStart: 0,
    previousAgent: null,
    expanded: new Set(),  // phone list: folder groups the person opened
    fullGroups: new Set(), // phone list: groups showing every row
    glide: false
  };
  let data = null;
  let order = [];         // file indices grouped by directory
  let view = [];          // order after filter and query
  let layout = null;      // current spectrum geometry

  // ---------------------------------------------------------------------------------------------
  // Reading the inventory

  const scopeData = () => data.scopes[state.scope];
  const agentIndex = agent => data.agents.indexOf(agent);
  const statusOf = (file, agent) => data.statuses[scopeData().links[file][agentIndex(agent) * 3]];
  const reasonOf = (file, agent) => data.reasons[scopeData().links[file][agentIndex(agent) * 3 + 1]];
  const sourceOf = (file, agent) => data.sources[scopeData().links[file][agentIndex(agent) * 3 + 2]];
  const warningsFor = file => scopeData().warnings.filter(w => w.file === file || w.related.includes(file));
  const hasFinding = file => scopeData().warnings.some(w => w.file === file || w.related.includes(file));
  const isPotential = status => status === 'Conditional' || status === 'On demand';
  const codexBudget = () => scopeData().codex.find(b => b.limit === state.limit) || scopeData().codex[0];

  function buildOrder() {
    order = data.files.map((f, i) => i).sort((a, b) => {
      const da = dirOf(data.files[a].path);
      const db = dirOf(data.files[b].path);
      if (da !== db) return da === '' ? -1 : db === '' ? 1 : da.localeCompare(db);
      return baseOf(data.files[a].path).localeCompare(baseOf(data.files[b].path));
    });
  }

  const FILTERS = [
    {id: 'all', label: () => 'All files', test: () => true},
    {id: 'loaded', label: () => 'Loaded by ' + SHORT_AGENT[state.agent], test: i => statusOf(i, state.agent) === 'Expected'},
    {id: 'differ', label: () => 'Agents differ', test: i => new Set(data.agents.map(a => statusOf(i, a))).size > 1},
    {id: 'findings', label: () => 'Findings', test: i => hasFinding(i)}
  ];

  function buildView() {
    const filter = FILTERS.find(f => f.id === state.filter) || FILTERS[0];
    const query = state.query.trim().toLowerCase();
    view = order.filter(i => filter.test(i) && (!query || data.files[i].path.toLowerCase().includes(query)));
    if (!view.includes(state.file)) state.file = view.length ? view[0] : null;
  }

  // ---------------------------------------------------------------------------------------------
  // Glyphs: one shape per status, so colour is never the only signal.

  function glyph(status, x, top, height, width) {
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

  const glyphIcon = status => `<svg viewBox="0 0 12 26" aria-hidden="true">${glyph(status, 6, 1, 24, 8)}</svg>`;
  const flagIcon = () => '<svg class="flag-icon" viewBox="0 0 14 14" aria-hidden="true"><path class="g-flag" d="M2 1h2v12H2zM4 1l9 3.5L4 8z"/></svg>';

  function lineWidth(bytes) {
    const max = Math.max(...data.files.map(f => f.bytes), 1);
    return Math.max(3, Math.min(9, Math.round(3 + 6 * Math.sqrt(bytes / max))));
  }

  // ---------------------------------------------------------------------------------------------
  // Spectrum (desktop and tablet)

  function measure() {
    const width = $('field').clientWidth;
    const fitsAll = view.length * MIN_PITCH <= width;
    const capacity = fitsAll ? view.length : Math.max(1, Math.floor(width / MIN_PITCH));
    const pitch = view.length ? (fitsAll ? Math.min(MAX_PITCH, width / view.length) : width / capacity) : 0;
    return {width, capacity, pitch, windowed: !fitsAll};
  }

  function keepProbeInWindow() {
    const position = view.indexOf(state.file);
    if (position < 0) { state.windowStart = 0; return; }
    const cap = layout.capacity;
    if (position < state.windowStart) state.windowStart = position;
    if (position >= state.windowStart + cap) state.windowStart = position - cap + 1;
    state.windowStart = Math.max(0, Math.min(state.windowStart, Math.max(0, view.length - cap)));
  }

  function renderSpectrum() {
    layout = measure();
    keepProbeInWindow();
    const {pitch, capacity} = layout;
    const start = state.windowStart;
    const shown = view.slice(start, start + capacity);
    const height = FLAG_LANE + ROW * 3;
    const selected = agentIndex(state.agent);
    const field = $('field');
    field.classList.toggle('no-glide', !state.glide);

    if (!view.length) {
      $('lines').setAttribute('height', 0);
      $('options').innerHTML = '';
      $('options').removeAttribute('aria-activedescendant');
      $('bands').innerHTML = '';
      $('labels').innerHTML = `<p class="empty-note" style="padding:12px 0">${emptyViewMessage()}</p>`;
      $('labels').style.height = 'auto';
      $('overview').hidden = true;
      return;
    }

    // Rows, then the probe (under the glyphs, so it never hides a reading), then glyphs and flags.
    let svg = '';
    const plotted = shown.length * pitch;
    data.agents.forEach((agent, a) => {
      const y = FLAG_LANE + a * ROW;
      svg += `<rect class="g-row${a === selected ? ' selected' : ''}" x="0" y="${y}" width="${plotted}" height="${ROW}"/>`;
      svg += `<line class="g-rowline" x1="0" x2="${plotted}" y1="${y + ROW - 0.5}" y2="${y + ROW - 0.5}"/>`;
    });
    // Faint column guides, so a file can be followed down through all three rows.
    for (let j = 1; j < shown.length; j++) {
      svg += `<line class="g-guide" x1="${j * pitch}" x2="${j * pitch}" y1="${FLAG_LANE}" y2="${height}"/>`;
    }
    const probeAt = shown.indexOf(state.file);
    if (probeAt >= 0) {
      const x = probeAt * pitch + pitch / 2;
      svg += `<g class="probe-group" style="transform: translateX(${x}px)">`
        + `<rect class="g-column" x="${-pitch / 2}" y="0" width="${pitch}" height="${height}"/>`
        + `<line class="g-probe" x1="0" x2="0" y1="${FLAG_LANE - 2}" y2="${height}"/>`
        + `<path class="g-probe-mark" d="M-6 ${FLAG_LANE - 8}h12l-6 7z"/>`
        + `<path class="g-probe-mark" d="M-6 ${height + 7}h12l-6 -7z"/>`
        + '</g>';
    }
    shown.forEach((file, j) => {
      const x = j * pitch + pitch / 2;
      const width = Math.min(lineWidth(data.files[file].bytes), Math.max(3, pitch * 0.45));
      data.agents.forEach((agent, a) => {
        const top = FLAG_LANE + a * ROW + 5;
        svg += glyph(statusOf(file, agent), x, top, ROW - 10, width);
      });
      if (hasFinding(file)) svg += `<path class="g-flag" d="M${x - 1} 1h2v12h-2zM${x + 1} 1l7 3-7 3z"/>`;
    });

    // Files whose status changed with the agent switch: one brief ring, then nothing.
    if (state.previousAgent && state.previousAgent !== state.agent && !reduceMotion()) {
      shown.forEach((file, j) => {
        if (statusOf(file, state.previousAgent) !== statusOf(file, state.agent)) {
          const x = j * pitch + pitch / 2;
          svg += `<rect class="g-changed pulse" x="${x - pitch / 2 + 2}" y="${FLAG_LANE + selected * ROW + 2}" width="${pitch - 4}" height="${ROW - 4}" rx="3"/>`;
        }
      });
    }

    const lines = $('lines');
    lines.setAttribute('viewBox', `0 0 ${layout.width} ${height + 8}`);
    lines.setAttribute('height', height + 8);
    lines.innerHTML = svg;

    // Options: one accessible, clickable column per file. Only the shown window is in the DOM.
    $('options').style.height = height + 'px';
    $('options').innerHTML = shown.map((file, j) => {
      const f = data.files[file];
      const readings = data.agents.map(a => a + ': ' + statusOf(file, a)).join('. ');
      return `<div class="option" role="option" id="opt-${file}" data-file="${file}"`
        + ` aria-selected="${file === state.file}" aria-posinset="${start + j + 1}" aria-setsize="${view.length}"`
        + ` aria-label="${esc(f.path)}. ${esc(readings)}.${hasFinding(file) ? ' Has a finding.' : ''}"`
        + ` style="left:${j * pitch}px;width:${pitch}px"></div>`;
    }).join('');
    if (state.file !== null) $('options').setAttribute('aria-activedescendant', 'opt-' + state.file);

    // Directory bands above the rows.
    // Narrow bands keep their bracket but drop the label; the probed file's directory is always named.
    let bands = '';
    const probeDir = state.file === null ? null : dirOf(data.files[state.file].path);
    for (let j = 0; j < shown.length;) {
      const dir = dirOf(data.files[shown[j]].path);
      let k = j;
      while (k < shown.length && dirOf(data.files[shown[k]].path) === dir) k++;
      const width = (k - j) * pitch - 4;
      const current = dir === probeDir && shown.includes(state.file);
      const text = current ? (dir || 'project root') : bandLabel(dir || 'project root', Math.floor((width - 8) / 7));
      const narrow = !current && width < 52;
      const callout = current && text.length * 7 + 8 > width;
      const style = callout
        ? `left:${Math.max(0, Math.min(j * pitch + 2, layout.width - text.length * 7 - 12))}px;width:auto`
        : `left:${j * pitch + 2}px;width:${width}px`;
      if (callout) bands += `<div class="band" style="left:${j * pitch + 2}px;width:${width}px"></div>`;
      bands += `<div class="band${narrow ? ' narrow' : ''}${current ? ' current' : ''}${callout ? ' callout' : ''}" style="${style}">${esc(text)}</div>`;
      j = k;
    }
    $('bands').innerHTML = bands;

    // Vertical file labels under the rows.
    let longest = 0;
    $('labels').innerHTML = shown.map((file, j) => {
      const name = middleEllipsis(baseOf(data.files[file].path), 24);
      longest = Math.max(longest, name.length);
      const x = j * pitch + pitch / 2 - 7;
      return `<span class="label${file === state.file ? ' current' : ''}" style="left:${x}px">${esc(name)}</span>`;
    }).join('');
    $('labels').style.height = Math.min(160, longest * 7.2 + 16) + 'px';

    renderOverview();
  }

  function emptyViewMessage() {
    if (!data.files.length) return 'No context files were recognized in this folder. ContextCanvas looks for AGENTS.md, CLAUDE.md, rules, skills and docs.';
    return 'No files match this view. <button class="filelink" type="button" data-action="clear-filter">Show all files</button>';
  }

  function renderOverview() {
    const box = $('overview');
    if (!layout.windowed) { box.hidden = true; return; }
    box.hidden = false;
    const width = $('field').clientWidth;
    const n = view.length;
    const step = width / n;
    const bar = Math.max(1, step - (step > 3 ? 1 : 0));
    let svg = '';
    view.forEach((file, k) => {
      const x = k * step;
      svg += `<rect class="o-presence" x="${x}" y="31" width="${bar}" height="3"/>`;
      if (hasFinding(file)) svg += `<rect class="o-flag" x="${x}" y="0" width="${Math.max(2, bar)}" height="5"/>`;
      data.agents.forEach((agent, a) => {
        const status = statusOf(file, agent);
        const y = 8 + a * 8;
        if (status === 'Expected') svg += `<rect class="o-expected" x="${x}" y="${y}" width="${bar}" height="7"/>`;
        else if (isPotential(status)) svg += `<rect class="o-potential" x="${x}" y="${y + 3}" width="${bar}" height="4"/>`;
        else if (status === 'Unknown') svg += `<rect class="o-flag" x="${x}" y="${y}" width="${bar}" height="7"/>`;
      });
    });
    const left = state.windowStart * step;
    svg += `<rect class="o-viewfinder" x="${left}" y="6" width="${layout.capacity * step}" height="26"/>`;
    const at = view.indexOf(state.file);
    if (at >= 0) svg += `<rect class="o-probe" x="${at * step + step / 2 - 1}" y="2" width="2" height="32"/>`;
    const svgEl = $('overview-svg');
    svgEl.setAttribute('viewBox', `0 0 ${width} 34`);
    svgEl.innerHTML = svg;
    const last = Math.min(view.length, state.windowStart + layout.capacity);
    $('overview-range').textContent = `Files ${state.windowStart + 1} to ${last} of ${view.length} in the window`;
  }

  // ---------------------------------------------------------------------------------------------
  // Phone: the spectrum turned into a list grouped by directory

  function renderList() {
    const list = $('list');
    parkReadout();
    if (!phone.matches) { list.innerHTML = ''; return; }
    if (!view.length) { list.innerHTML = `<p class="empty-note">${emptyViewMessage()}</p>`; return; }
    const selected = agentIndex(state.agent);
    const collapse = view.length > COLLAPSE_OVER;
    let html = `<div class="lane-head" aria-hidden="true"><span>File</span><span>${data.agents.map((a, i) => `<span style="${i === selected ? 'color:var(--ink)' : ''}">${SHORT_AGENT[a]}</span>`).join('')}</span></div>`;
    // Phones group by top-level folder so a large inventory stays a short list of groups.
    const top = file => {
      const path = data.files[file].path;
      return path.includes('/') ? path.slice(0, path.indexOf('/')) : '';
    };
    for (let j = 0; j < view.length;) {
      const dir = top(view[j]);
      let k = j;
      while (k < view.length && top(view[k]) === dir) k++;
      const files = view.slice(j, k);
      const open = !collapse || state.expanded.has(dir) || files.includes(state.file);
      const loaded = files.filter(f => statusOf(f, state.agent) === 'Expected').length;
      const id = 'group-' + j;
      html += `<button class="group-head" type="button" data-dir="${esc(dir)}" aria-expanded="${open}" aria-controls="${id}">`
        + `<span class="chev" aria-hidden="true">▾</span><span class="dir">${esc(dir || 'project root')}</span>`
        + `<span class="count">${loaded} of ${files.length} loaded</span></button>`;
      html += `<div id="${id}"${open ? '' : ' hidden'}>`;
      // Long groups show a slice around the selected file, with a way to see them all.
      let rows = files;
      if (files.length > GROUP_SLICE && !state.fullGroups.has(dir)) {
        const at = Math.max(0, files.indexOf(state.file));
        const from = Math.max(0, Math.min(files.length - GROUP_SLICE, at - Math.floor(GROUP_SLICE / 4)));
        rows = files.slice(from, from + GROUP_SLICE);
        html += `<p class="slice-note">Files ${from + 1} to ${from + rows.length} of ${files.length} in ${esc(dir || 'project root')}</p>`;
      }
      for (const file of rows) {
        const f = data.files[file];
        const lanes = data.agents.map((agent, a) => {
          const x = a * 40 + 20;
          return (a === selected ? `<rect class="g-row selected" x="${a * 40}" y="0" width="40" height="34"/>` : '')
            + glyph(statusOf(file, agent), x, 4, 26, 7);
        }).join('');
        html += `<button class="row" type="button" data-file="${file}" aria-expanded="${file === state.file}"`
          + ` aria-label="${esc(f.path)}. ${esc(data.agents.map(a => a + ': ' + statusOf(file, a)).join('. '))}">`
          + `<span><span class="n">${esc(dir ? f.path.slice(dir.length + 1) : f.path)}</span><span class="b">${formatBytes(f.bytes)}${hasFinding(file) ? ' <span class="flag">Finding</span>' : ''}</span></span>`
          + `<svg viewBox="0 0 120 34" aria-hidden="true">${lanes}</svg></button>`;
        if (file === state.file) html += '<div class="readout-slot"></div>';
      }
      if (rows.length < files.length) {
        html += `<button class="button show-all" type="button" data-action="show-group" data-dir="${esc(dir)}">Show all ${files.length} files in ${esc(dir || 'project root')}</button>`;
      }
      html += '</div>';
      j = k;
    }
    list.innerHTML = html;
    const slot = list.querySelector('.readout-slot');
    if (slot) slot.replaceWith(readoutEl);
  }

  function placeReadout() {
    // On wider screens the readout lives in the bench grid; on phones renderList moves it inline.
    if (!phone.matches) parkReadout();
  }

  // ---------------------------------------------------------------------------------------------
  // Readout: the evidence for the probed file

  function renderReadout() {
    const box = readoutEl;
    if (state.file === null) {
      box.innerHTML = `<h2 id="readout-name">Readout</h2><p class="empty-note">${data.files.length ? 'Select a file in the spectrum to see why each agent is predicted to load it or not.' : 'Nothing to read yet. Open a folder that contains AGENTS.md, CLAUDE.md, rules or skills, or try the synthetic demo.'}</p>`;
      return;
    }
    const file = state.file;
    const f = data.files[file];
    const dir = dirOf(f.path);
    const alerts = warningsFor(file);
    const agents = [state.agent, ...data.agents.filter(a => a !== state.agent)];
    const entry = codexBudget().entries.find(e => e[0] === file);

    const verdicts = agents.map(agent => {
      const status = statusOf(file, agent);
      let budget = '';
      if (agent === 'Codex' && entry) {
        const [, bytes, within] = entry;
        budget = within === bytes ? `<p class="reason">Fits within the assumed ${formatBytes(state.limit)} limit.</p>`
          : within === 0 ? `<p class="reason">Beyond the assumed ${formatBytes(state.limit)} limit: none of its ${formatBytes(bytes, true)} would be read.</p>`
            : `<p class="reason">Partly within the assumed ${formatBytes(state.limit)} limit: ${formatBytes(within, true)} of ${formatBytes(bytes, true)}; the rest is cut.</p>`;
      }
      return `<li class="verdict${agent === state.agent ? ' now' : ''}">${glyphIcon(status)}`
        + `<span class="agent-name">${esc(agent)}</span><span class="status" title="${esc(STATUS_HELP[status])}">${esc(status)}</span>`
        + `<p class="reason">${esc(reasonOf(file, agent))}</p>${budget}`
        + `<p class="source">Rule source: <a href="${esc(sourceOf(file, agent))}" target="_blank" rel="noreferrer">${esc(host(sourceOf(file, agent)))}</a></p></li>`;
    }).join('');

    const refs = scopeData().references;
    const out = refs.filter(r => r.from === file);
    const into = refs.filter(r => r.to === file);
    let connections = '';
    if (out.length || into.length) {
      connections = '<h3>Connections</h3><ul class="connections">'
        + out.map(r => `<li>Imports ${r.to >= 0 ? fileButton(r.to) : `<span class="mono">${esc(r.raw)}</span>, not in this folder`} <span class="mono">(line ${r.line})</span></li>`).join('')
        + into.map(r => `<li>Imported by ${fileButton(r.from)}</li>`).join('')
        + '</ul>';
    }

    box.innerHTML = `<p class="path">${esc(dir ? dir + '/' : 'project root')}</p>`
      + `<h2 class="name" id="readout-name">${esc(baseOf(f.path))}</h2>`
      + `<p class="facts"><span>${esc(f.kind)}</span><span><b>${formatBytes(f.bytes, true)}</b></span><span>File <b>${view.indexOf(file) + 1}</b> of <b>${view.length}</b> shown</span></p>`
      + (alerts.length ? '<ul class="alerts">' + alerts.map(w => `<li><span class="code">${esc(w.code)}</span><p>${esc(w.message)}</p></li>`).join('') + '</ul>' : '')
      + `<ul class="verdicts" aria-label="Predictions for each agent">${verdicts}</ul>`
      + connections
      + '<h3>Text</h3>'
      + `<pre class="excerpt">${esc(f.excerpt || '(empty file)')}</pre>`
      + (f.excerptCut ? `<p class="excerpt-note">Showing the first 900 characters of ${formatBytes(f.bytes, true)}.</p>` : '');
  }

  const fileButton = file => `<button class="filelink" type="button" data-file="${file}">${esc(data.files[file].path)}</button>`;

  // ---------------------------------------------------------------------------------------------
  // Instruction chain and byte ruler

  function inAncestry(dir) {
    const scope = state.scope === '.' ? '' : state.scope;
    return !dir || scope === dir || scope.startsWith(dir + '/');
  }

  function chainItems() {
    const agent = state.agent;
    const depth = path => path.split('/').length;
    if (agent === 'Codex') {
      const budget = codexBudget();
      const items = budget.entries.map(([file, bytes, within]) => ({file, bytes, within, kind: 'load'}));
      const bypassed = data.files.map((f, i) => i).filter(i => statusOf(i, 'Codex') === 'Skipped' && inAncestry(dirOf(data.files[i].path)));
      return {items, bypassed};
    }
    const loaded = data.files.map((f, i) => i).filter(i => statusOf(i, agent) === 'Expected');
    const refs = scopeData().references;
    const byPath = (a, b) => depth(data.files[a].path) - depth(data.files[b].path) || data.files[a].path.localeCompare(data.files[b].path);
    const kindRank = i => data.files[i].kind === 'Instructions' ? 0 : data.files[i].kind === 'Rule' ? 1 : 2;
    // Roots: files loaded on their own account, not only because another file imports them.
    // The core marks import-only loading in the reason ("Imported from …").
    const roots = loaded.filter(i => !reasonOf(i, agent).startsWith('Imported from')).sort((a, b) => kindRank(a) - kindRank(b) || byPath(a, b));
    const items = [];
    const seen = new Set();
    const visit = (file, via) => {
      if (seen.has(file)) return;
      seen.add(file);
      items.push({file, bytes: data.files[file].bytes, within: data.files[file].bytes, kind: 'load', why: via === undefined ? null : 'imported by ' + data.files[via].path});
      refs.filter(r => r.from === file && r.to >= 0 && loaded.includes(r.to)).sort((a, b) => a.line - b.line).forEach(r => visit(r.to, file));
    };
    roots.forEach(file => visit(file));
    // Files only reachable through a cycle have no root; add them in path order.
    loaded.filter(i => !seen.has(i)).sort(byPath).forEach(file => {
      const via = refs.find(r => r.to === file && loaded.includes(r.from));
      visit(file, via ? via.from : undefined);
    });
    const missing = agent === 'Claude Code' ? refs.filter(r => r.to < 0 && loaded.includes(r.from)) : [];
    return {items, bypassed: [], missing};
  }

  function renderChain() {
    const box = $('chain');
    const agent = state.agent;
    const {items, bypassed, missing = []} = chainItems();
    let html = `<div class="section-head"><h2 id="chain-title">Instruction chain</h2>`
      + `<p class="summary">What <b>${esc(agent)}</b> is predicted to load in <span class="mono">${esc(scopeLabel(state.scope))}</span>, in reading order</p></div>`;

    if (!items.length && !bypassed.length) {
      html += `<p class="empty-note">Nothing is predicted to load for ${esc(agent)} here. See the Context Doctor for a next step.</p>`;
      box.innerHTML = html;
      return;
    }

    // Stages. For Codex each stage is a directory on the walk from the root; skipped files hang below.
    const stages = [];
    const stageFor = dir => {
      let stage = stages.find(s => s.dir === dir);
      if (!stage) { stage = {dir, chips: [], bypassed: []}; stages.push(stage); }
      return stage;
    };
    if (agent === 'Codex') {
      items.forEach(item => stageFor(dirOf(data.files[item.file].path)).chips.push(item));
      bypassed.forEach(file => stageFor(dirOf(data.files[file].path)).bypassed.push(file));
      stages.sort((a, b) => (a.dir ? a.dir.split('/').length : 0) - (b.dir ? b.dir.split('/').length : 0));
    } else {
      items.forEach(item => stages.push({dir: dirOf(data.files[item.file].path), chips: [item], bypassed: []}));
    }

    html += '<div class="chain-track">';
    for (const stage of stages) {
      html += `<div class="stage"><span class="stage-dir" title="${esc(stage.dir || 'project root')}">${esc(tailEllipsis(stage.dir || 'project root', 34))}</span>`;
      for (const item of stage.chips) {
        const f = data.files[item.file];
        const partial = item.within < item.bytes;
        const fit = Math.round(item.within / item.bytes * 100);
        html += `<button class="chip${item.file === state.file ? ' current' : ''}${partial ? ' partial' : ''}" type="button" data-file="${item.file}"`
          + (partial ? ` style="--fit:${fit}%"` : '') + `>`
          + `<span class="n">${esc(baseOf(f.path))}</span>`
          + `<span class="b">${partial ? `${formatBytes(item.within, true)} of ${formatBytes(item.bytes, true)} read` : formatBytes(item.bytes, true)}</span>`
          + (item.why ? `<span class="why">${esc(item.why)}</span>` : '')
          + '</button>';
      }
      for (const file of stage.bypassed) {
        html += `<button class="chip bypassed" type="button" data-file="${file}"><span class="n">${esc(baseOf(data.files[file].path))}</span><span class="why">skipped</span></button>`;
      }
      html += '</div>';
    }
    for (const ref of missing) {
      html += `<div class="stage"><span class="stage-dir">imported by ${esc(baseOf(data.files[ref.from].path))}</span>`
        + `<button class="chip missing" type="button" data-file="${ref.from}"><span class="n">${esc(ref.raw)}</span><span class="why">not in this folder</span></button></div>`;
    }
    html += '</div>';

    // Others that could load, so the chain never pretends to be the whole story.
    const potential = data.files.map((f, i) => i).filter(i => isPotential(statusOf(i, agent)));
    const skills = potential.filter(i => statusOf(i, agent) === 'On demand').length;
    if (potential.length) {
      html += `<p class="chain-more">Could also load: ${potential.length - skills} ${potential.length - skills === 1 ? 'file' : 'files'} in some situations${skills ? `, ${skills} ${skills === 1 ? 'skill' : 'skills'} on demand` : ''}.</p>`;
    }

    html += renderRuler(items);
    box.innerHTML = html;
  }

  function renderRuler(items) {
    const agent = state.agent;
    const total = items.reduce((sum, item) => sum + item.bytes, 0);
    let track = '';
    let scale = '';
    let line = '';
    if (agent === 'Codex') {
      const budget = codexBudget();
      const broken = budget.limit >= budget.requested * 1.6;
      // Broken scale: the chain uses 62% of the width and the limit sits after a break.
      const span = broken ? budget.requested / 0.62 : Math.max(budget.requested, budget.limit);
      let at = 0;
      for (const item of items) {
        const left = at / span * 100;
        track += `<span class="ruler-seg" style="left:${left}%;width:${item.within / span * 100}%"></span>`;
        if (item.within < item.bytes) {
          track += `<span class="ruler-seg beyond" style="left:${(at + item.within) / span * 100}%;width:${(item.bytes - item.within) / span * 100}%"></span>`;
        }
        at += item.bytes;
      }
      if (broken) {
        track += '<span class="ruler-break" style="left:calc(78% - 9px)" aria-hidden="true">≈</span><span class="ruler-limit" style="left:calc(100% - 2px)"></span>';
        scale = `<span>0</span><span>${formatBytes(budget.requested, true)} in the chain</span><span>${formatBytes(budget.limit)} assumed limit</span>`;
      } else {
        track += `<span class="ruler-limit" style="left:${budget.limit / span * 100}%"></span>`;
        scale = `<span>0</span><span>${formatBytes(budget.limit)} assumed limit</span><span>${formatBytes(Math.max(budget.requested, budget.limit), true)}</span>`;
      }
      const options = data.limits.map(limit => `<option value="${limit}"${limit === state.limit ? ' selected' : ''}>${formatBytes(limit)}${limit === 32768 ? ' (Codex default)' : ''}</option>`).join('');
      line = `<div class="budget-line">`
        + `<span>In the chain <b>${formatBytes(budget.requested, true)}</b></span>`
        + `<span>Read within the limit <b>${formatBytes(budget.within, true)}</b></span>`
        + `<span class="${budget.beyond ? 'over' : ''}">Cut off <b>${formatBytes(budget.beyond, true)}</b></span>`
        + `<span class="field-inline"><label for="limit">Assumed limit</label><select id="limit">${options}</select></span></div>`
        + `<p class="hint">Codex reads project instructions until this many bytes and cuts the rest. Try a smaller limit to see where the cut would fall. Your Codex configuration may use a different limit.</p>`;
    } else {
      let at = 0;
      for (const item of items) {
        track += `<span class="ruler-seg" style="left:${at / Math.max(total, 1) * 100}%;width:${item.bytes / Math.max(total, 1) * 100}%"></span>`;
        at += item.bytes;
      }
      scale = `<span>0</span><span>${formatBytes(total, true)} predicted to load</span>`;
      line = `<p class="hint">No byte limit is modeled for ${esc(agent)}. Sizes are file bytes, not tokens.</p>`;
    }
    return `<div class="ruler" role="img" aria-label="Byte ruler: ${esc(formatBytes(total, true))} in the chain">`
      + `<div class="ruler-track">${track}</div><div class="ruler-scale">${scale}</div></div>${line}`;
  }

  // ---------------------------------------------------------------------------------------------
  // Findings and Context Doctor

  function renderFindings() {
    const warnings = scopeData().warnings;
    const groups = new Map();
    for (const w of warnings) {
      if (!groups.has(w.code)) groups.set(w.code, []);
      groups.get(w.code).push(w);
    }
    const notes = ['Skipped', 'Unknown'].map(status => ({
      status,
      files: order.filter(i => statusOf(i, state.agent) === status)
    })).filter(n => n.files.length);

    let html = `<div class="section-head"><h2 id="findings-title">Findings</h2><p class="summary">${warnings.length ? `<b>${warnings.length}</b> in this folder` : 'None in this folder'}</p></div>`;
    for (const [code, list] of groups) {
      html += `<details class="finding-group" open><summary>${flagIcon()}<span>${esc(CODE_TITLES[code] || code)}</span> <span class="code">${esc(code)}</span><span class="count">${list.length}</span></summary><ul>`;
      html += list.map(w => `<li>${w.file >= 0 ? fileButton(w.file) : '<b>Project</b>'}<p>${esc(w.message)}</p></li>`).join('');
      html += '</ul></details>';
    }
    for (const note of notes) {
      html += `<details class="finding-group"${note.files.length <= 4 ? ' open' : ''}><summary>${glyphIcon(note.status).replace('<svg', '<svg class="flag-icon" style="width:10px;height:18px"')}<span>${esc(note.status)} for ${esc(state.agent)}</span><span class="count">${note.files.length}</span></summary><ul>`;
      html += note.files.map(file => `<li>${fileButton(file)}<p>${esc(reasonOf(file, state.agent))}</p></li>`).join('');
      html += '</ul></details>';
    }
    if (!warnings.length && !notes.length) html += '<p class="empty-note">Nothing needs a look for this agent and working directory.</p>';
    $('findings').innerHTML = html;
  }

  function renderDoctor() {
    const advice = scopeData().doctor[state.agent];
    $('doctor').innerHTML = `<div class="section-head"><h2 id="doctor-title">Context Doctor</h2><p class="summary">${esc(state.agent)}</p></div>`
      + `<p class="doctor-status">${esc(advice.status)}</p><p>${esc(advice.message)}</p>`
      + (advice.files.length ? '<ul>' + advice.files.map(file => `<li>${fileButton(file)}</li>`).join('') + '</ul>' : '');
  }

  // ---------------------------------------------------------------------------------------------
  // Controls, summary and key

  function renderControls() {
    $('inventory').value = state.inventory;
    $('scope').innerHTML = Object.keys(data.scopes).map(key => `<option value="${esc(key)}"${key === state.scope ? ' selected' : ''}>${esc(scopeLabel(key))}</option>`).join('');

    const counts = Object.fromEntries(FILTERS.map(f => [f.id, order.filter(i => f.test(i)).length]));
    $('filters').innerHTML = '<legend>Show</legend>' + FILTERS.map(f => `<label><input type="radio" name="filter" value="${f.id}"${f.id === state.filter ? ' checked' : ''}>${esc(f.label())} <span class="count">${counts[f.id]}</span></label>`).join('');
    $('query').value = state.query;

    const loaded = agent => order.filter(i => statusOf(i, agent) === 'Expected').length;
    $('agents').innerHTML = '<legend>Agent</legend>' + data.agents.map(agent => `<label class="agent"><input type="radio" name="agent-row" value="${esc(agent)}"${agent === state.agent ? ' checked' : ''}><span class="ring" aria-hidden="true"></span><span class="name">${esc(agent)}</span><span class="load" aria-label="${loaded(agent)} of ${order.length} predicted to load">${loaded(agent)}/${order.length}</span></label>`).join('');
    $('agent-switch').innerHTML = '<legend class="visually-hidden">Agent</legend>' + data.agents.map(agent => `<label><input type="radio" name="agent-phone" value="${esc(agent)}"${agent === state.agent ? ' checked' : ''}>${esc(SHORT_AGENT[agent])}</label>`).join('');

    const n = order.length;
    const expected = loaded(state.agent);
    const bytes = order.filter(i => statusOf(i, state.agent) === 'Expected').reduce((sum, i) => sum + data.files[i].bytes, 0);
    $('summary').innerHTML = n
      ? `<b>${esc(state.agent)}</b> is predicted to load <b>${expected} of ${n}</b> files (${formatBytes(bytes, true)}) in <span class="mono">${esc(scopeLabel(state.scope))}</span>`
      : 'No context files recognized';
    $('premise').innerHTML = '<strong>Prediction, not observation.</strong> Readings apply documented loading rules to these files. Nothing here was recorded from an agent session.';

    $('key').innerHTML = data.statuses.map(status => `<div><dt>${glyphIcon(status)}</dt><dd title="${esc(STATUS_HELP[status])}">${esc(status)}</dd></div>`).join('')
      + `<div><dt>${flagIcon()}</dt><dd>Finding</dd></div>`;
  }

  // ---------------------------------------------------------------------------------------------
  // Render everything, and keep the URL in step

  function render() {
    const started = performance.now();
    buildView();
    const empty = !data.files.length;
    $('spectrum').classList.toggle('is-empty', empty);
    $('empty-state').hidden = !empty;
    renderControls();
    placeReadout();
    renderReadout();
    if (!phone.matches) renderSpectrum();
    renderList();
    renderChain();
    renderFindings();
    renderDoctor();
    syncUrl();
    state.previousAgent = null;
    state.glide = false;
    window.__b2 = {renderMs: performance.now() - started, view: view.length, capacity: layout ? layout.capacity : null};
    if (window.__b2first === undefined) window.__b2first = performance.now();
  }

  // A probe move only needs the spectrum, readout and chain highlight.
  function renderProbe() {
    const started = performance.now();
    renderReadout();
    if (phone.matches) renderList(); else renderSpectrum();
    renderChain();
    syncUrl();
    state.glide = false;
    window.__b2 = {renderMs: performance.now() - started, view: view.length, capacity: layout ? layout.capacity : null};
  }

  function syncUrl() {
    const p = new URLSearchParams(location.search);
    p.set('inv', state.inventory);
    p.set('agent', state.agent);
    p.set('scope', state.scope);
    if (state.file !== null) p.set('file', data.files[state.file].path); else p.delete('file');
    if (state.filter !== 'all') p.set('filter', state.filter); else p.delete('filter');
    if (state.query) p.set('q', state.query); else p.delete('q');
    if (state.limit !== 32768) p.set('limit', state.limit); else p.delete('limit');
    history.replaceState(null, '', '?' + p.toString());
  }

  // ---------------------------------------------------------------------------------------------
  // Actions

  function probe(file, {glide = false, focusReadout = false} = {}) {
    if (file === null || file === undefined || !view.includes(file)) {
      // A file outside the current filter: show everything so the probe can reach it.
      if (file !== null && file !== undefined) { state.filter = 'all'; state.query = ''; state.file = file; render(); }
      return;
    }
    state.file = file;
    state.glide = glide && !reduceMotion();
    renderProbe();
    if (focusReadout) {
      if (phone.matches) renderList();
      readoutEl.focus({preventScroll: true});
      readoutEl.scrollIntoView({block: 'nearest'});
    }
  }

  function setAgent(agent, announce = false) {
    if (agent === state.agent) return;
    state.previousAgent = state.agent;
    state.agent = agent;
    if (state.filter === 'loaded') state.filter = 'loaded';
    render();
    if (announce) {
      const loaded = order.filter(i => statusOf(i, agent) === 'Expected').length;
      $('announce').textContent = `${agent} selected. ${loaded} of ${order.length} files predicted to load.`;
    }
  }

  function exportAudit() {
    const s = scopeData();
    const auditJson = {
      schema: 2,
      scope: state.scope,
      claudeMode: 'fallback',
      artifacts: data.files.map((f, i) => ({
        path: f.path,
        kind: f.kind,
        links: Object.fromEntries(data.agents.map(a => [a, {status: statusOf(i, a), source: sourceOf(i, a)}]))
      })),
      warnings: s.warnings.map(w => ({code: w.code, path: w.file >= 0 ? data.files[w.file].path : null})),
      note: 'Static predictions, not session telemetry. Exports only paths, kinds, statuses, rule sources and warning codes. Prototype export from synthetic data.'
    };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(auditJson, null, 2)], {type: 'application/json'}));
    link.download = 'contextcanvas-audit.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }

  // ---------------------------------------------------------------------------------------------
  // Events

  document.addEventListener('click', event => {
    const target = event.target.closest('[data-file], [data-action], .group-head');
    if (!target) return;
    if (target.matches('.group-head')) {
      const dir = target.dataset.dir;
      const open = target.getAttribute('aria-expanded') === 'true';
      if (open) state.expanded.delete(dir); else state.expanded.add(dir);
      target.setAttribute('aria-expanded', String(!open));
      document.getElementById(target.getAttribute('aria-controls')).hidden = open;
      return;
    }
    if (target.dataset.action === 'show-group') {
      state.fullGroups.add(target.dataset.dir);
      renderList();
      return;
    }
    if (target.dataset.action === 'load-demo') {
      loadInventory('demo', true);
      return;
    }
    if (target.dataset.action === 'clear-filter') {
      state.filter = 'all';
      state.query = '';
      render();
      return;
    }
    const file = Number(target.dataset.file);
    if (target.matches('.row')) {
      probe(file, {focusReadout: true});
      return;
    }
    if (target.matches('.option')) {
      probe(file, {glide: true});
      $('options').focus({preventScroll: true});
      return;
    }
    probe(file, {glide: true, focusReadout: phone.matches});
  });

  $('options').addEventListener('keydown', event => {
    const at = view.indexOf(state.file);
    const cap = layout ? layout.capacity : 1;
    const moves = {ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: view.length - 1, PageDown: at + cap, PageUp: at - cap};
    if (event.key in moves) {
      event.preventDefault();
      const next = Math.max(0, Math.min(view.length - 1, moves[event.key]));
      if (event.key === 'PageDown') state.windowStart += cap;
      if (event.key === 'PageUp') state.windowStart -= cap;
      if (view[next] !== undefined) probe(view[next]);
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const i = agentIndex(state.agent) + (event.key === 'ArrowDown' ? 1 : -1);
      if (i >= 0 && i < data.agents.length) setAgent(data.agents[i], true);
      $('options').focus({preventScroll: true});
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      readoutEl.focus();
    }
  });

  document.addEventListener('change', event => {
    const t = event.target;
    if (t.name === 'agent-row' || t.name === 'agent-phone') setAgent(t.value);
    else if (t.name === 'filter') { state.filter = t.value; render(); }
    else if (t.id === 'scope') { state.scope = t.value; render(); }
    else if (t.id === 'inventory') loadInventory(t.value, true);
    else if (t.id === 'limit') {
      state.limit = Number(t.value);
      renderChain();
      renderReadout();
      syncUrl();
      $('limit').focus();
    }
  });

  let queryTimer = 0;
  $('query').addEventListener('input', event => {
    clearTimeout(queryTimer);
    queryTimer = setTimeout(() => {
      state.query = event.target.value;
      render();
      $('query').focus();
    }, 120);
  });

  $('export').addEventListener('click', exportAudit);

  // Overview: click or drag to move the window; the probe follows to the nearest file.
  (function overviewPointer() {
    const svg = $('overview-svg');
    let dragging = false;
    const moveTo = clientX => {
      const box = svg.getBoundingClientRect();
      const k = Math.max(0, Math.min(view.length - 1, Math.floor((clientX - box.left) / box.width * view.length)));
      state.windowStart = Math.max(0, Math.min(view.length - layout.capacity, k - Math.floor(layout.capacity / 2)));
      state.file = view[k];
      renderProbe();
    };
    svg.addEventListener('pointerdown', event => { dragging = true; svg.setPointerCapture(event.pointerId); moveTo(event.clientX); });
    svg.addEventListener('pointermove', event => { if (dragging) moveTo(event.clientX); });
    svg.addEventListener('pointerup', () => { dragging = false; });
  })();

  new ResizeObserver(() => { if (data && !phone.matches) renderSpectrum(); }).observe($('field'));
  phone.addEventListener('change', () => render());

  // ---------------------------------------------------------------------------------------------
  // Loading an inventory

  function loadInventory(id, reset) {
    const ready = () => {
      data = window.CC_INVENTORIES[id];
      state.inventory = id;
      const d = data.defaults;
      const requested = reset ? {} : {agent: params.get('agent'), scope: params.get('scope'), file: params.get('file')};
      state.agent = data.agents.includes(requested.agent) ? requested.agent : d.agent;
      const scope = requested.scope && data.scopes[requested.scope] ? requested.scope : (d.scope || '.');
      state.scope = data.scopes[scope] ? scope : '.';
      const path = requested.file || d.file;
      const index = data.files.findIndex(f => f.path === path);
      state.file = index >= 0 ? index : (data.files.length ? 0 : null);
      if (reset) { state.filter = 'all'; state.query = ''; state.limit = 32768; }
      if (!data.limits.includes(state.limit)) state.limit = 32768;
      state.windowStart = 0;
      state.expanded = new Set();
      state.fullGroups = new Set();
      buildOrder();
      render();
    };
    if (window.CC_INVENTORIES && window.CC_INVENTORIES[id]) { ready(); return; }
    const script = document.createElement('script');
    script.src = 'data/inventory-' + id + '.js';
    script.onload = ready;
    document.head.appendChild(script);
  }

  if (params.get('frame') === 'hero') document.body.classList.add('hero');
  loadInventory(['demo', '100', '500', 'empty'].includes(state.inventory) ? state.inventory : 'demo', false);
})();
