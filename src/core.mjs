// Pure, deterministic project-context model. No filesystem or network access.
export const AGENTS = ['Codex', 'Claude Code', 'Cursor rules'];
export const SOURCES = {
  Codex: 'https://developers.openai.com/codex/guides/agents-md',
  'Claude Code': 'https://code.claude.com/docs/en/memory',
  'Cursor rules': 'https://cursor.com/docs/context/rules',
  skills: 'https://developers.openai.com/codex/skills',
  claudeSkills: 'https://code.claude.com/docs/en/skills'
};
// Prediction statuses in display order. All are static predictions, never runtime observations.
// 'On demand' is only used for skills an agent supports activating; 'Not auto-loaded' means no
// automatic loading relationship is modeled (the agent can still read the file when asked).
export const STATUSES = ['Expected', 'Conditional', 'On demand', 'Not auto-loaded', 'Skipped', 'Unknown'];
// Stable machine-readable finding codes. Assigned where findings are generated and exported in the
// audit; never derived from messages. Documented in docs/AUDIT.md; add new codes, never rename.
export const WARNING_CODES = [
  'import-target-missing',
  'import-outside-scope',
  'import-cycle',
  'skill-metadata-incomplete',
  'duplicate-instructions',
  'no-root-instructions'
];
export const MAX_BYTES = 262144;
export const MAX_FILES = 500;

// Byte measurement (T9). The browser folder import and the CLI decode file bytes with this one
// function, so both produce the same text. Like Codex's String::from_utf8_lossy (pinned source,
// docs/RULES.md), it keeps a leading byte order mark as U+FEFF and replaces invalid UTF-8 with U+FFFD.
export function decodeUtf8(bytes) {
  return new TextDecoder('utf-8', {ignoreBOM: true}).decode(bytes);
}

export const utf8Length = text => new TextEncoder().encode(text).length;

// Codex skips a project document when text.trim().is_empty() in Rust (pinned source, docs/RULES.md).
// Rust trims Unicode White_Space. Unlike JavaScript's trim() that keeps U+FEFF, so a file holding only a
// byte order mark is not empty to Codex, and it removes U+0085, which JavaScript keeps.
const RUST_WHITE_SPACE_ONLY = /^[\t\n\v\f\r \u0085\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]*$/;
export const codexBlank = text => RUST_WHITE_SPACE_ONLY.test(text);

// Raw size metadata (a snapshot's optional per-file "bytes") is untrusted. It is accepted only if the
// text could have been decoded from that many bytes: every character re-encodes to its own bytes,
// except U+FFFD, which stands for 1 to 3 invalid bytes (or 3 bytes when it was in the file).
export function rawSizeFits(text, bytes) {
  if (typeof text !== 'string' || !Number.isSafeInteger(bytes) || bytes < 0 || bytes > MAX_BYTES) return false;
  const encoded = utf8Length(text);
  const replaced = (text.match(/\uFFFD/g) || []).length;
  return bytes <= encoded && bytes >= encoded - 2 * replaced;
}

export function safePath(path) {
  return typeof path === 'string'
    && path.length > 0
    && path.length < 1000
    && !path.includes('\\')
    && !path.includes('\0')
    && !path.startsWith('/')
    && !path.split('/').some(p => !p || p === '.' || p === '..');
}

export function kind(path) {
  if (!safePath(path) || path.split('/').some(p => ['.git', 'node_modules', 'dist', 'build', '.venv', 'vendor'].includes(p))) return null;
  if (/(^|\/)AGENTS(?:\.override)?\.md$/.test(path)) return 'Instructions';
  if (/(^|\/)CLAUDE(?:\.local)?\.md$/.test(path)) return 'Instructions';
  if (/(^|\/)\.(agents|claude|cursor)\/skills\/[^/]+\/SKILL\.md$/.test(path)) return 'Skill';
  if (/(^|\/)\.claude\/rules\/.+\.md$/.test(path) || /(^|\/)\.cursor\/rules\/.+\.mdc$/.test(path)) return 'Rule';
  if (/^(docs\/.*\.md|README\.md|ARCHITECTURE\.md|PRODUCT\.md|TESTING\.md|CONTRIBUTING\.md)$/.test(path)) return 'Knowledge';
  return null;
}

const parent = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
const inScope = (dir, cwd) => !dir || cwd === dir || cwd.startsWith(dir + '/');
const base = p => p.split('/').at(-1);

// Deliberately limited scalar front matter, not a general YAML parser.
export function metadata(text) {
  const match = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const fields = {};
  if (!match) return fields;
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^(name|description|alwaysApply|globs|paths|disable-model-invocation):\s*(.*?)\s*$/);
    if (m) fields[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return fields;
}

function resolveRelative(from, target) {
  if (target.startsWith('/') || target.startsWith('~') || target.includes('\\') || target.includes(':')) return null;
  const parts = parent(from).split('/').filter(Boolean);
  for (const p of target.split('/')) {
    if (p === '.' || !p) continue;
    if (p === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(p);
  }
  const result = parts.join('/');
  return safePath(result) ? result : null;
}

export function imports(artifact) {
  // Treat standalone @path lines as possible imports, including imported Markdown.
  // Only standalone @path lines; fenced examples and inline code ignored.
  const found = [];
  let fenced = false;
  let lineNumber = 0;
  for (const line of artifact.text.split(/\r?\n/)) {
    lineNumber++;
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const m = line.match(/^\s*@([^\s]+)\s*$/);
    if (m) found.push({raw: m[1], target: resolveRelative(artifact.path, m[1]), line: lineNumber});
  }
  return found;
}

const state = (status, reason, source) => ({status, reason, source});

// Is a Claude rule path-scoped? Only a plain, unquoted top-level `paths:` key is trusted.
// Anything that could hide a paths key from this limited parser (quoted, escaped, explicit `?`
// or indented keys, flow mappings, merge keys, non-mapping front matter, malformed or unclosed
// delimiters) is 'unknown', never unscoped. This is a whitelist, not a YAML parser.
function claudeRuleScope(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines[0].trimEnd() !== '---') return 'unscoped';
  if (lines[0] !== '---') return 'unknown';
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  if (end < 0 || lines[end] !== '---') return 'unknown';
  const block = lines.slice(1, end);
  if (block.some(line => /^paths\s*:/.test(line))) return 'scoped';
  const possiblePathsKey = line => /(^|[\s{,'"])['"]?paths['"]?\s*:/.test(line)
    || /^\s*<<\s*:/.test(line)              // merge key
    || /^\s*\?(\s|$)/.test(line)             // explicit key
    || /^\s*"[^"]*\\[^"]*"\s*:/.test(line);  // escaped double-quoted key
  // Top-level (unindented) lines must be blank, comments or plain `key:` entries.
  const plainTopLevel = line => !line.trim() || line.startsWith('#') || /^\s/.test(line) || /^[A-Za-z0-9_][A-Za-z0-9_.-]*\s*:(\s|$)/.test(line);
  if (block.some(line => possiblePathsKey(line) || !plainTopLevel(line))) return 'unknown';
  return 'unscoped';
}

// Static activation prediction for one artifact and one agent.
function native(a, agent, cwd, all, claudeMode) {
  const p = a.path;
  const b = base(p);
  const m = metadata(a.text);
  const dir = parent(p);
  const claudeDir = dir.endsWith('/.claude') || dir === '.claude' ? parent(dir) : dir;
  const scope = inScope(dir, cwd);
  const no = () => state('Not auto-loaded', 'No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.', SOURCES[agent]);

  if (agent === 'Codex') {
    if (/^AGENTS(?:\.override)?\.md$/.test(b)) {
      if (!scope) return state('Conditional', 'Outside the selected working directory ancestry.', SOURCES.Codex);
      // Codex picks one file per directory by existence (override first) and reads its content afterwards,
      // so an existing empty override still shadows AGENTS.md. See docs/RULES.md (pinned Codex source).
      if (codexBlank(a.text)) {
        return state(
          'Skipped',
          b === 'AGENTS.override.md' ? 'Empty instruction file. Codex selects files by existence, so it still shadows AGENTS.md in this directory.' : 'Empty instruction file.',
          SOURCES.Codex
        );
      }
      if (b === 'AGENTS.md' && all.some(x => x.path === (dir ? dir + '/' : '') + 'AGENTS.override.md')) {
        return state('Skipped', 'AGENTS.override.md exists here and takes precedence, even when it is empty.', SOURCES.Codex);
      }
      return state('Expected', 'Repository instruction on the selected directory chain; byte budget and external settings not evaluated.', SOURCES.Codex);
    }
    if (p.includes('.agents/skills/')) {
      return state(
        inScope(p.split('.agents/skills/')[0].replace(/\/$/, ''), cwd) ? 'On demand' : 'Conditional',
        'Skill metadata may be discovered; full instructions load when selected.',
        SOURCES.skills
      );
    }
  }

  if (agent === 'Claude Code') {
    if (/^CLAUDE(?:\.local)?\.md$/.test(b)) {
      return state(
        inScope(claudeDir, cwd) ? 'Expected' : 'Conditional',
        inScope(claudeDir, cwd) ? 'Project instruction in selected ancestry; subject to session settings.' : 'May load when working inside this directory.',
        SOURCES[agent]
      );
    }
    if (b === 'AGENTS.md') {
      const hasClaude = all.some(x => /^CLAUDE(?:\.local)?\.md$/.test(base(x.path))
        && inScope(parent(x.path).endsWith('/.claude') || parent(x.path) === '.claude' ? parent(parent(x.path)) : parent(x.path), cwd));
      if (!inScope(claudeDir, cwd)) return state('Conditional', 'Nested guidance may load when working in its directory.', SOURCES[agent]);
      if (claudeMode === 'both' || (claudeMode === 'fallback' && !hasClaude)) {
        return state('Expected', 'Selected Claude instruction mode supports AGENTS.md; plugin/version assumptions apply.', SOURCES[agent]);
      }
      return state('Conditional', 'Not directly loaded in selected mode; an explicit import can still make it available.', SOURCES[agent]);
    }
    if (p.includes('.claude/skills/')) return state('On demand', 'Project skill; activation depends on scope and invocation.', SOURCES.claudeSkills);
    if (p.includes('.claude/rules/')) {
      // Project rules without paths front matter load at launch; path-scoped rules load when matching files are read.
      if (!p.startsWith('.claude/rules/')) return state('Conditional', 'Nested .claude/rules discovery is not modeled.', SOURCES[agent]);
      const ruleScope = claudeRuleScope(a.text);
      if (ruleScope === 'unscoped') {
        return state('Expected', 'Project rule without paths front matter; documented to load at launch. Settings and version not evaluated.', SOURCES[agent]);
      }
      if (ruleScope === 'scoped') {
        return state('Conditional', 'Path-scoped rule; loads when matching files are read. Glob patterns are not evaluated.', SOURCES[agent]);
      }
      return state('Unknown', 'The limited front matter parser could not determine whether this rule is path-scoped. Check its paths key; full YAML is not evaluated.', SOURCES[agent]);
    }
  }

  if (agent === 'Cursor rules') {
    if (b === 'AGENTS.md') {
      return state(p === 'AGENTS.md' ? 'Expected' : 'Conditional', 'Project instructions in the modeled editor rules surface; version and nested behavior vary.', SOURCES[agent]);
    }
    if (p.includes('.cursor/rules/')) {
      return state(
        m.alwaysApply === 'true' ? 'Expected' : m.alwaysApply === 'false' ? 'Conditional' : 'Unknown',
        m.alwaysApply === 'true' ? 'alwaysApply: true'
          : m.globs ? 'File patterns: ' + m.globs
            : m.description ? 'Selected by relevance: ' + m.description
              : 'Manual or unmodeled activation.',
        SOURCES[agent]
      );
    }
    if (p.includes('.cursor/skills/')) return state('On demand', 'Skill available for selection; actual loading is not observed.', 'https://cursor.com/docs/context/skills');
  }

  return no();
}

// Compare complete nonempty instruction documents, not semantic similarity.
export function duplicateInstructions(artifacts) {
  const groups = new Map();
  for (const a of artifacts) {
    if (a.kind !== 'Instructions') continue;
    // Import-only wrappers (e.g. CLAUDE.md containing just @AGENTS.md) point to guidance rather than copy it.
    const nonblank = a.text.split(/\r?\n/).filter(line => line.trim()).length;
    if (nonblank && nonblank === imports(a).length) continue;
    const text = a.text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    if (!text.trim()) continue;
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text).push(a.path);
  }
  return [...groups.values()].filter(paths => paths.length > 1).map(paths => paths.sort());
}

export function analyze(files, {cwd = '', claudeMode = 'fallback'} = {}) {
  if (cwd && !safePath(cwd)) throw Error('Invalid working directory');
  if (!['fallback', 'both', 'claude'].includes(claudeMode)) throw Error('Invalid Claude mode');

  // Inventory: recognized, valid, size-capped and de-duplicated files.
  const seen = new Set();
  const artifacts = [];
  for (const f of files) {
    if (!f || !kind(f.path) || typeof f.text !== 'string' || utf8Length(f.text) > MAX_BYTES || seen.has(f.path)) continue;
    seen.add(f.path);
    // rawBytes: the file's measured size on disk, or null when unknown (demo, legacy snapshots) or implausible.
    const rawBytes = f.bytes !== undefined && rawSizeFits(f.text, f.bytes) ? f.bytes : null;
    artifacts.push({path: f.path, text: f.text, kind: kind(f.path), rawBytes});
    if (artifacts.length >= MAX_FILES) break;
  }
  artifacts.sort((a, b) => a.path.localeCompare(b.path));
  const byPath = new Map(artifacts.map(a => [a.path, a]));

  for (const a of artifacts) {
    a.links = Object.fromEntries(AGENTS.map(agent => [agent, native(a, agent, cwd, artifacts, claudeMode)]));
    a.imports = imports(a);
  }

  const references = artifacts.flatMap(a => a.imports.map(i => ({
    from: a.path,
    to: i.target,
    raw: i.raw,
    line: i.line,
    status: i.target && byPath.has(i.target) ? 'Found' : i.target ? 'Not in inventory' : 'Outside supported scope'
  })));

  const warnings = [];
  for (const a of artifacts) {
    for (const i of a.imports) {
      if (!i.target) warnings.push({code: 'import-outside-scope', path: a.path, message: 'Unresolved or outside scanned scope: @' + i.raw});
      else if (!byPath.has(i.target)) warnings.push({code: 'import-target-missing', path: a.path, message: 'Unresolved or outside scanned scope: @' + i.raw});
    }
    if (a.kind === 'Skill') {
      const m = metadata(a.text);
      if (!m.name || !m.description) warnings.push({code: 'skill-metadata-incomplete', path: a.path, message: 'Skill metadata missing name or description (simple scalar check).'});
    }
  }
  for (const paths of duplicateInstructions(artifacts)) {
    warnings.push({
      code: 'duplicate-instructions',
      path: paths[0],
      relatedPaths: paths,
      message: 'Identical instruction text in ' + paths.length + ' files. Review whether separate copies are intentional; consider shared guidance if appropriate. This does not establish duplicate runtime loading.'
    });
  }

  // Model only standalone imports from Claude's expected instructions, up to 4 hops.
  const visit = (a, chain, depth) => {
    if (depth >= 4) return;
    for (const i of a.imports) {
      const next = byPath.get(i.target);
      if (!next) continue;
      if (chain.includes(next.path)) {
        warnings.push({code: 'import-cycle', path: a.path, message: 'Import cycle: ' + [...chain, next.path].join(' → ')});
        continue;
      }
      if (next.links['Claude Code'].status !== 'Expected') {
        // importedFrom lets the UI show the import relationship without parsing the reason text.
        next.links['Claude Code'] = {
          ...state('Expected', 'Imported from ' + a.path + ' (static @path evidence).', SOURCES['Claude Code']),
          importedFrom: a.path
        };
      }
      visit(next, [...chain, next.path], depth + 1);
    }
  };
  const roots = artifacts.filter(a => a.links['Claude Code'].status === 'Expected' && a.kind === 'Instructions');
  for (const a of roots) visit(a, [a.path], 0);

  if (!artifacts.some(a => a.path === 'AGENTS.md' || a.path === 'CLAUDE.md' || a.path === 'AGENTS.override.md')) {
    warnings.push({code: 'no-root-instructions', path: null, message: 'No recognized root instructions found in selected files.'});
  }
  return {
    artifacts,
    references,
    warnings: [...new Map(warnings.map(w => [w.path + '|' + w.message, w])).values()],
    cwd,
    claudeMode
  };
}

// Advisory only: inventory and modeled states, never a completeness or runtime score.
export function setupAdvice(model, agent) {
  if (!AGENTS.includes(agent)) throw Error('Unsupported agent');
  const rootPaths = agent === 'Codex' ? ['AGENTS.md', 'AGENTS.override.md']
    : agent === 'Claude Code' ? ['AGENTS.md', '.claude/AGENTS.md', 'CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md', '.claude/CLAUDE.local.md']
      : ['AGENTS.md'];
  const candidates = model.artifacts.filter(a => rootPaths.includes(a.path));
  // Claude loads unscoped root project rules at launch, so they count as existing guidance too.
  const projectRules = agent === 'Claude Code' ? model.artifacts.filter(a => a.kind === 'Rule' && a.path.startsWith('.claude/rules/')) : [];
  const usable = [...candidates, ...projectRules].filter(a => a.text.trim() && a.links[agent].status === 'Expected');
  const scoped = model.artifacts.filter(a => !rootPaths.includes(a.path) && (
    agent === 'Codex' ? a.kind === 'Instructions' && /^AGENTS(?:\.override)?\.md$/.test(base(a.path))
      : agent === 'Claude Code' ? (a.kind === 'Instructions' && /^(?:AGENTS|CLAUDE(?:\.local)?)\.md$/.test(base(a.path))) || (a.kind === 'Rule' && /(^|\/)\.claude\/rules\//.test(a.path))
        : (a.kind === 'Instructions' && base(a.path) === 'AGENTS.md') || (a.kind === 'Rule' && /(^|\/)\.cursor\/rules\//.test(a.path))
  ));
  const source = SOURCES[agent];

  if (usable.length) {
    return {
      status: 'Existing guidance',
      message: 'The selected static model predicts at least one nonempty ' + (usable.some(a => a.kind === 'Rule') ? 'root instruction or project rule' : 'root instruction')
        + '. Review it before adding another file; more context is not automatically better.',
      paths: usable.map(a => a.path),
      source,
      draft: null
    };
  }
  if (candidates.length || scoped.length) {
    return {
      status: 'Review existing setup',
      message: 'Recognized guidance exists, but no nonempty root candidate is predicted to load. Check its content, selected scope and agent settings before creating or replacing anything. Scoped guidance may already be sufficient.',
      paths: [...candidates, ...scoped].map(a => a.path),
      source,
      draft: null
    };
  }
  const target = agent === 'Claude Code' && model.claudeMode === 'claude' ? 'CLAUDE.md' : 'AGENTS.md';
  return {
    status: 'Optional starting point',
    message: 'No relevant root or scoped instruction was recognized in this inventory. If repeated project-specific guidance would help, consider a short ' + target + ' at the project root. Confirm it is not already present outside the scan and reuse existing guidance where appropriate.',
    paths: [],
    source,
    draft: {
      target,
      filename: 'contextcanvas-' + target.replace(/\.md$/, '.starter.md'),
      text: '# Project guidance (draft — review before use)\n\n'
        + '## Build and verification\n- [Add the actual build/test commands you have verified.]\n\n'
        + '## Project conventions\n- [Add specific conventions or pitfalls not obvious from the code.]\n\n'
        + '## Boundaries\n- [Add project-specific safety and review requirements; never include secrets.]\n\n'
        + 'Remove unused placeholders; keep only useful instructions.\n'
    }
  };
}

// Sizes: raw file bytes where they were measured (folder import, CLI snapshot), otherwise UTF-8 bytes
// of the decoded text. Codex counts raw bytes. Neither is a token count or a measured session.
export const DEFAULT_CODEX_BUDGET = 32 * 1024;

// Whether cutting the text's UTF-8 encoding after `at` bytes splits a character. Null when the raw
// bytes are not known to equal the re-encoded text (invalid UTF-8 was replaced).
function cutsCharacter(text, rawBytes, at) {
  if (rawBytes !== null && text.includes('\uFFFD')) return null;
  const encoded = new TextEncoder().encode(text);
  return at > 0 && at < encoded.length && (encoded[at] & 0xC0) === 0x80;
}

export function contextBudget(model, agent, limit = DEFAULT_CODEX_BUDGET) {
  if (!AGENTS.includes(agent)) throw Error('Unsupported agent');
  if (!Number.isSafeInteger(limit) || limit < 0) throw Error('Invalid byte budget');
  const totals = Object.fromEntries(STATUSES.map(status => [status, 0]));
  const rows = model.artifacts.map(a => {
    const textBytes = utf8Length(a.text);
    const rawBytes = a.rawBytes ?? null;
    return {path: a.path, kind: a.kind, status: a.links[agent].status, bytes: rawBytes ?? textBytes, measured: rawBytes === null ? 'text' : 'raw', rawBytes, textBytes};
  });
  for (const row of rows) totals[row.status] += row.bytes;
  const ranked = rows.slice().sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));

  // Codex only: root-to-directory chain against the assumed project instruction limit.
  let codex = null;
  if (agent === 'Codex') {
    const chain = rows
      .filter(r => r.status === 'Expected' && r.kind === 'Instructions' && /^AGENTS(?:\.override)?\.md$/.test(base(r.path)))
      .sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
    let remaining = limit;
    const entries = chain.map(r => {
      const within = Math.min(r.bytes, remaining);
      remaining -= within;
      const fit = within === r.bytes ? 'Fits' : within === 0 ? 'Beyond limit' : 'Partially fits';
      const text = model.artifacts.find(a => a.path === r.path).text;
      return {...r, within, beyond: r.bytes - within, fit, cutsCharacter: fit === 'Partially fits' ? cutsCharacter(text, r.rawBytes, within) : false};
    });
    const requested = entries.reduce((sum, r) => sum + r.bytes, 0);
    codex = {limit, requested, within: limit - remaining, beyond: requested - (limit - remaining), entries};
  }
  return {agent, totals, total: rows.reduce((sum, r) => sum + r.bytes, 0), ranked, codex};
}

// Metadata-only export: no file contents and no free-text reasons.
export function audit(model) {
  return {
    // Schema 2 (T6/T10): 'Not auto-loaded' status and warning codes. See docs/AUDIT.md.
    schema: 2,
    scope: model.cwd || '.',
    claudeMode: model.claudeMode,
    artifacts: model.artifacts.map(({path, kind, links}) => ({
      path,
      kind,
      links: Object.fromEntries(Object.entries(links).map(([k, v]) => [k, {status: v.status, source: v.source}]))
    })),
    warnings: model.warnings.map(({code, path}) => ({code, path})),
    note: 'Static predictions, not session telemetry. Exports only paths, kinds, statuses, rule sources and warning codes.'
  };
}
