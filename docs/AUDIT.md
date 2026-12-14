# Audit export format

**Export audit** downloads `contextcanvas-audit.json`, a metadata-only summary of the current static predictions. It is meant for review, diffing and scripts. It is not a snapshot, and **Import snapshot** refuses it.

Everything in it is a static prediction from documented rules. Nothing is a runtime observation, token count or cost.

## Schema 2 (current)

```json
{
  "schema": 2,
  "scope": "src/ui",
  "claudeMode": "fallback",
  "artifacts": [
    {
      "path": "AGENTS.md",
      "kind": "Instructions",
      "links": {
        "Codex": {"status": "Expected", "source": "https://…"},
        "Claude Code": {"status": "Expected", "source": "https://…"},
        "Cursor rules": {"status": "Not auto-loaded", "source": "https://…"}
      }
    }
  ],
  "warnings": [{"code": "import-target-missing", "path": "CLAUDE.md"}],
  "note": "Static predictions, not session telemetry. …"
}
```

| Field | Meaning |
|---|---|
| `scope` | Selected working directory, `.` for the project root. |
| `claudeMode` | Selected Claude Code AGENTS.md mode. |
| `links.*.status` | One of `Expected`, `Conditional`, `On demand`, `Not auto-loaded`, `Skipped`, `Unknown` (`STATUSES` in `src/core.mjs`). |
| `links.*.source` | Official documentation or pinned source behind the rule. |
| `warnings[].code` | Stable finding code (below). |
| `warnings[].path` | File the finding is about, or `null` for workspace-level findings. |

### Statuses

- **On demand:** a skill the selected agent supports activating. Discovery and activation are not observed.
- **Not auto-loaded:** no automatic loading relationship is modeled for that agent. It does not mean the agent cannot read the file; agents can still open it when asked or through their tools.

### Warning codes

Codes are assigned where findings are generated (`WARNING_CODES` in `src/core.mjs`), never derived from messages. Messages may be reworded; codes are not renamed. New codes may be added.

| Code | Finding |
|---|---|
| `import-target-missing` | A standalone `@path` import resolves to a project path that is not in the inventory. |
| `import-outside-scope` | A standalone `@path` import points outside the scanned project (absolute, home or other unsupported form). |
| `import-cycle` | Claude `@path` imports form a cycle within the modeled depth. |
| `skill-metadata-incomplete` | A skill lacks `name` or `description` (simple scalar check). |
| `duplicate-instructions` | Identical instruction text in several files. `path` is the first file; the others are not exported. |
| `no-root-instructions` | No root `AGENTS.md`, `AGENTS.override.md` or `CLAUDE.md` in the inventory. |

## Privacy

Exported fields are limited to paths, kinds, statuses, rule sources and warning codes.

Not exported:
- file contents;
- raw import strings;
- finding messages;
- status reasons;
- Doctor drafts;
- budget figures;
- the list of files that share identical text.

File and directory names can still be sensitive. Review the paths before sharing an audit.

## Changes from schema 1

- `schema` is `2`.
- Each warning has a `code` next to `path` (schema 1 exported only `path`).
- A new status value, `Not auto-loaded`, is used for files with no modeled automatic loading. In schema 1 those files were `On demand`, which now applies only to supported skills.
- The `note` text changed.

Consumers of schema 1 should treat `Not auto-loaded` as the former non-skill `On demand` value.

## Snapshot compatibility

The snapshot format written by `scan.mjs` and read by **Import snapshot** is unchanged and still `schema: 1`. Existing snapshots import as before. Audit files are output only.
