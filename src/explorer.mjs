import {artifactTitle, dirName, fileName} from './view.mjs';

export const EXPLORER_STATUS = {
  'Expected': {label: 'Expected to load', icon: 'circle-check', tone: 'green'},
  'Conditional': {label: 'Depends on conditions', icon: 'git-branch', tone: 'amber'},
  'On demand': {label: 'Available on demand', icon: 'zap', tone: 'violet'},
  'Not auto-loaded': {label: 'Not automatically loaded', icon: 'circle-minus', tone: 'neutral'},
  'Skipped': {label: 'Skipped', icon: 'skip-forward', tone: 'amber'},
  'Unknown': {label: 'Uncertain', icon: 'circle-question-mark', tone: 'neutral'}
};

export const EXPLORER_FILE_TYPE = {
  Instructions: {label: 'Project instructions', icon: 'file-text'},
  Rule: {label: 'Project rule', icon: 'file-text'},
  Skill: {label: 'Skill', icon: 'graduation-cap'},
  Knowledge: {label: 'Reference document', icon: 'book-open'}
};

// These keys are messages emitted by the model. They only translate model evidence into UI copy.
const REASON_COPY = new Map([
  ['Repository instruction on the selected directory chain; byte budget and external settings not evaluated.', "Project instructions on Codex’s current directory chain."],
  ['Outside the selected working directory ancestry.', 'This file is outside Codex’s current directory chain.'],
  ['Project instruction in selected ancestry; subject to session settings.', 'Claude Code instructions for this working directory.'],
  ['May load when working inside this directory.', 'May load when working inside this folder.'],
  ['Nested guidance may load when working in its directory.', 'May load when working inside this folder.'],
  ['Selected Claude instruction mode supports AGENTS.md; plugin/version assumptions apply.', 'The selected Claude instruction mode includes AGENTS.md.'],
  ['Not directly loaded in selected mode; an explicit import can still make it available.', 'An explicit import can load it in this Claude mode.'],
  ['Project rule without paths front matter; documented to load at launch. Settings and version not evaluated.', 'This project rule is configured to load when Claude Code starts.'],
  ['Path-scoped rule; loads when matching files are read. Glob patterns are not evaluated.', 'May load when Claude Code reads a matching file.'],
  ['Nested .claude/rules discovery is not modeled.', 'Discovery of rules in nested projects is uncertain.'],
  ['The limited front matter parser could not determine whether this rule is path-scoped. Check its paths key; full YAML is not evaluated.', 'The rule’s metadata leaves its path scope unclear.'],
  ['Project skill; activation depends on scope and invocation.', 'This skill can be activated when it is relevant.'],
  ['Skill available for selection; actual loading is not observed.', 'This skill can be selected when needed.'],
  ['alwaysApply: true', 'This Cursor rule is set to apply automatically.'],
  ['Manual or unmodeled activation.', 'The model cannot determine how this rule activates.']
]);

function manualReason({path, kind}) {
  const name = fileName(path);
  if (name === 'CLAUDE.md' || name === 'CLAUDE.local.md') return 'Instructions intended for Claude Code.';
  if (kind === 'Rule') return path.endsWith('.mdc') ? 'Cursor-specific rule.' : 'Claude Code project rule.';
  if (kind === 'Knowledge') return 'Reference material the agent can read when asked.';
  if (name === 'AGENTS.override.md') return 'Override instructions intended for Codex.';
  if (kind === 'Skill') return 'This skill is outside the agent’s modeled skill folders.';
  return 'The agent can read these instructions when asked.';
}

function describeReason(artifact, {status, reason, importedFrom}) {
  if (importedFrom) return 'Imported by ' + importedFrom + '.';
  if (status === 'Not auto-loaded') return manualReason(artifact);
  if (reason === 'Skill metadata may be discovered; full instructions load when selected.') {
    return status === 'On demand' ? 'Skill instructions can be activated when relevant.' : 'Skill availability depends on the working directory.';
  }
  if (reason === 'Project instructions in the modeled editor rules surface; version and nested behavior vary.') {
    return status === 'Expected' ? 'Project instructions at the root of the workspace.' : 'Support for nested project instructions varies by Cursor version.';
  }
  if (reason.startsWith('File patterns: ')) {
    const patterns = reason.slice('File patterns: '.length);
    return status === 'Conditional' ? 'May load for files matching ' + patterns + '.' : 'Activation is unclear. File patterns include ' + patterns + '.';
  }
  if (reason.startsWith('Selected by relevance: ')) {
    const description = reason.slice('Selected by relevance: '.length);
    const prefix = status === 'Conditional' ? 'May be selected when relevant. ' : 'Activation is unclear. ';
    return prefix + 'Rule description: ' + description;
  }
  return REASON_COPY.get(reason) ?? reason;
}

export function explorerActivation(artifact, agent) {
  const link = artifact.links[agent];
  const display = EXPLORER_STATUS[link.status];
  if (link.status === 'Skipped') {
    if (link.reason === 'AGENTS.override.md exists here and takes precedence, even when it is empty.') {
      return {...display, label: 'Overridden', reason: 'AGENTS.override.md takes priority in this directory.'};
    }
    if (link.reason === 'Empty instruction file.') {
      return {...display, label: 'Empty file', reason: 'This file contains no instructions to load.'};
    }
    if (link.reason === 'Empty instruction file. Codex selects files by existence, so it still shadows AGENTS.md in this directory.') {
      return {...display, label: 'Empty file', reason: 'This empty override still takes priority over AGENTS.md in this directory.'};
    }
  }
  return {...display, reason: describeReason(artifact, link)};
}

// Keep directories visible for duplicate display names, including the root copy.
export function explorerDirectories(artifacts) {
  const names = new Map();
  for (const artifact of artifacts) {
    const name = artifactTitle(artifact).toLowerCase();
    names.set(name, (names.get(name) ?? 0) + 1);
  }
  const directories = new Map();
  for (const artifact of artifacts) {
    if (names.get(artifactTitle(artifact).toLowerCase()) < 2) continue;
    const directory = dirName(artifact.path);
    directories.set(artifact.path, (artifact.kind === 'Skill' ? dirName(directory) : directory) || 'Project root');
  }
  return directories;
}
