// Shared helpers for the three design-direction prototypes.
// Reads only window.SCENARIO (synthetic demo analyzed by the real core). No network, no dependencies.
(function () {
  const S = window.SCENARIO;
  const params = new URLSearchParams(location.search);

  // Same plain-language meanings as the product's status legend (src/ui.mjs STATUS_HELP).
  const STATUS_HELP = {
    'Expected': 'Predicted to load automatically for this agent and working directory.',
    'Conditional': 'May load only in some situations: another directory, matching files or settings.',
    'On demand': 'A skill this agent supports. It can be activated when relevant.',
    'Not auto-loaded': 'No automatic loading is modeled. The agent can still read it when asked.',
    'Skipped': 'Present but not used by the modeled rule: empty, or replaced by another file.',
    'Unknown': 'Could not be determined from the supported rules or file format.'
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const dir = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  const base = p => p.slice(p.lastIndexOf('/') + 1);
  const bytes = n => n < 1024 ? n + ' B' : (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KiB';
  const host = url => { try { return new URL(url).host.replace(/^www\./, ''); } catch { return url; } };

  const scope = key => S.scopes[key];
  const file = (key, path) => scope(key).files.find(f => f.path === path);
  const ancestry = key => key === '.' ? [''] : ['', ...key.split('/').map((_, i, a) => a.slice(0, i + 1).join('/'))];
  const refsFrom = (key, path) => scope(key).references.filter(r => r.from === path);
  const refsTo = (key, path) => scope(key).references.filter(r => r.to === path);
  const findingsFor = (key, path) => scope(key).warnings.filter(w => w.path === path || (w.relatedPaths || []).includes(path));

  // Notes worth attention: real findings (with codes) plus files the modeled rule skips (a status, not a finding).
  const notes = (key, agent) => [
    ...scope(key).warnings.map(w => ({type: 'finding', code: w.code, path: w.path, text: w.message})),
    ...scope(key).files.filter(f => f.links[agent].status === 'Skipped')
      .map(f => ({type: 'skipped', code: null, path: f.path, text: f.links[agent].reason}))
  ];

  // Metadata-only audit in the documented schema 2 shape (docs/AUDIT.md).
  const audit = key => ({
    schema: 2, scope: key, claudeMode: 'fallback',
    artifacts: scope(key).files.map(f => ({path: f.path, kind: f.kind,
      links: Object.fromEntries(S.agents.map(a => [a, {status: f.links[a].status, source: f.links[a].source}]))})),
    warnings: scope(key).warnings.map(w => ({code: w.code, path: w.path})),
    note: 'Static predictions, not session telemetry. Prototype export from the synthetic demo.'
  });
  const exportAudit = key => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(audit(key), null, 2)], {type: 'application/json'}));
    a.download = 'contextcanvas-audit.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  };

  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.CC = {S, params, STATUS_HELP, esc, dir, base, bytes, host, scope, file, ancestry, refsFrom, refsTo, findingsFor, notes, audit, exportAudit, reduceMotion};
})();
