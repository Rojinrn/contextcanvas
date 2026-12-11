// Synthetic demo scenario, generated from src/demo.mjs by the real analysis core. Do not edit by hand.
window.SCENARIO = {
 "generatedFrom": "src/demo.mjs (synthetic) analyzed by src/core.mjs",
 "agents": [
  "Codex",
  "Claude Code",
  "Cursor rules"
 ],
 "statuses": [
  "Expected",
  "Conditional",
  "On demand",
  "Not auto-loaded",
  "Skipped",
  "Unknown"
 ],
 "codexLimit": 32768,
 "texts": {
  "AGENTS.md": "# Shared engineering guide\n\n- Run tests before committing.\n- Keep changes small.\n- Read docs/product.md for product decisions.",
  "CLAUDE.md": "# Claude workspace\n@AGENTS.md\n@docs/architecture.md\n@docs/missing.md\n\nUse plan mode for risky changes.",
  ".cursor/rules/quality.mdc": "---\nalwaysApply: true\n---\nRun the test suite before opening a PR.",
  ".cursor/rules/ui.mdc": "---\nalwaysApply: false\nglobs: src/ui/**\n---\nUse accessible labels.",
  ".agents/skills/release/SKILL.md": "---\nname: release\ndescription: Prepare a release checklist.\n---\nReview the diff, run tests, report risks.",
  ".claude/skills/review/SKILL.md": "---\nname: review\ndescription: Review a pull request.\n---\nPrioritize correctness and security.",
  "docs/architecture.md": "# Architecture\n\nA local-first application with a pure context model and a browser UI.",
  "docs/product.md": "# Product\n\nMake AI project setup understandable for humans.",
  "src/ui/AGENTS.md": "# UI scope\n\nUse keyboard-accessible controls and test focus behavior.",
  "src/ui/AGENTS.override.md": "# Temporary UI guidance\n\nPrefer semantic HTML for the prototype.",
  "README.md": "# Example workspace\n\nSynthetic demo, not a real RONO project."
 },
 "scopes": {
  ".": {
   "files": [
    {
     "path": ".agents/skills/release/SKILL.md",
     "kind": "Skill",
     "bytes": 105,
     "links": {
      "Codex": {
       "status": "On demand",
       "reason": "Skill metadata may be discovered; full instructions load when selected.",
       "source": "https://developers.openai.com/codex/skills"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".claude/skills/review/SKILL.md",
     "kind": "Skill",
     "bytes": 93,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "On demand",
       "reason": "Project skill; activation depends on scope and invocation.",
       "source": "https://code.claude.com/docs/en/skills"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".cursor/rules/quality.mdc",
     "kind": "Rule",
     "bytes": 65,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Expected",
       "reason": "alwaysApply: true",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".cursor/rules/ui.mdc",
     "kind": "Rule",
     "bytes": 66,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Conditional",
       "reason": "File patterns: src/ui/**",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "AGENTS.md",
     "kind": "Instructions",
     "bytes": 126,
     "links": {
      "Codex": {
       "status": "Expected",
       "reason": "Repository instruction on the selected directory chain; byte budget and external settings not evaluated.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Imported from CLAUDE.md (static @path evidence).",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Expected",
       "reason": "Project instructions in the modeled editor rules surface; version and nested behavior vary.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "CLAUDE.md",
     "kind": "Instructions",
     "bytes": 102,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Project instruction in selected ancestry; subject to session settings.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "docs/architecture.md",
     "kind": "Knowledge",
     "bytes": 85,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Imported from CLAUDE.md (static @path evidence).",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "docs/product.md",
     "kind": "Knowledge",
     "bytes": 59,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "README.md",
     "kind": "Knowledge",
     "bytes": 61,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "src/ui/AGENTS.md",
     "kind": "Instructions",
     "bytes": 69,
     "links": {
      "Codex": {
       "status": "Conditional",
       "reason": "Outside the selected working directory ancestry.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Conditional",
       "reason": "Nested guidance may load when working in its directory.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Conditional",
       "reason": "Project instructions in the modeled editor rules surface; version and nested behavior vary.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "src/ui/AGENTS.override.md",
     "kind": "Instructions",
     "bytes": 64,
     "links": {
      "Codex": {
       "status": "Conditional",
       "reason": "Outside the selected working directory ancestry.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    }
   ],
   "references": [
    {
     "from": "CLAUDE.md",
     "to": "AGENTS.md",
     "raw": "AGENTS.md",
     "line": 2,
     "status": "Found"
    },
    {
     "from": "CLAUDE.md",
     "to": "docs/architecture.md",
     "raw": "docs/architecture.md",
     "line": 3,
     "status": "Found"
    },
    {
     "from": "CLAUDE.md",
     "to": "docs/missing.md",
     "raw": "docs/missing.md",
     "line": 4,
     "status": "Not in inventory"
    }
   ],
   "warnings": [
    {
     "code": "import-target-missing",
     "path": "CLAUDE.md",
     "message": "Unresolved or outside scanned scope: @docs/missing.md"
    }
   ],
   "doctor": {
    "Codex": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md"
     ]
    },
    "Claude Code": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md",
      "CLAUDE.md"
     ]
    },
    "Cursor rules": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md"
     ]
    }
   },
   "budget": {
    "Codex": {
     "totals": {
      "Expected": 126,
      "Conditional": 133,
      "On demand": 105,
      "Not auto-loaded": 531,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": {
      "limit": 32768,
      "requested": 126,
      "within": 126,
      "beyond": 0,
      "entries": [
       {
        "path": "AGENTS.md",
        "kind": "Instructions",
        "status": "Expected",
        "bytes": 126,
        "within": 126,
        "beyond": 0,
        "fit": "Fits"
       }
      ]
     }
    },
    "Claude Code": {
     "totals": {
      "Expected": 313,
      "Conditional": 69,
      "On demand": 93,
      "Not auto-loaded": 420,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": null
    },
    "Cursor rules": {
     "totals": {
      "Expected": 191,
      "Conditional": 135,
      "On demand": 0,
      "Not auto-loaded": 569,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": null
    }
   }
  },
  "src": {
   "files": [
    {
     "path": ".agents/skills/release/SKILL.md",
     "kind": "Skill",
     "bytes": 105,
     "links": {
      "Codex": {
       "status": "On demand",
       "reason": "Skill metadata may be discovered; full instructions load when selected.",
       "source": "https://developers.openai.com/codex/skills"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".claude/skills/review/SKILL.md",
     "kind": "Skill",
     "bytes": 93,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "On demand",
       "reason": "Project skill; activation depends on scope and invocation.",
       "source": "https://code.claude.com/docs/en/skills"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".cursor/rules/quality.mdc",
     "kind": "Rule",
     "bytes": 65,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Expected",
       "reason": "alwaysApply: true",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".cursor/rules/ui.mdc",
     "kind": "Rule",
     "bytes": 66,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Conditional",
       "reason": "File patterns: src/ui/**",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "AGENTS.md",
     "kind": "Instructions",
     "bytes": 126,
     "links": {
      "Codex": {
       "status": "Expected",
       "reason": "Repository instruction on the selected directory chain; byte budget and external settings not evaluated.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Imported from CLAUDE.md (static @path evidence).",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Expected",
       "reason": "Project instructions in the modeled editor rules surface; version and nested behavior vary.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "CLAUDE.md",
     "kind": "Instructions",
     "bytes": 102,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Project instruction in selected ancestry; subject to session settings.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "docs/architecture.md",
     "kind": "Knowledge",
     "bytes": 85,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Imported from CLAUDE.md (static @path evidence).",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "docs/product.md",
     "kind": "Knowledge",
     "bytes": 59,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "README.md",
     "kind": "Knowledge",
     "bytes": 61,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "src/ui/AGENTS.md",
     "kind": "Instructions",
     "bytes": 69,
     "links": {
      "Codex": {
       "status": "Conditional",
       "reason": "Outside the selected working directory ancestry.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Conditional",
       "reason": "Nested guidance may load when working in its directory.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Conditional",
       "reason": "Project instructions in the modeled editor rules surface; version and nested behavior vary.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "src/ui/AGENTS.override.md",
     "kind": "Instructions",
     "bytes": 64,
     "links": {
      "Codex": {
       "status": "Conditional",
       "reason": "Outside the selected working directory ancestry.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    }
   ],
   "references": [
    {
     "from": "CLAUDE.md",
     "to": "AGENTS.md",
     "raw": "AGENTS.md",
     "line": 2,
     "status": "Found"
    },
    {
     "from": "CLAUDE.md",
     "to": "docs/architecture.md",
     "raw": "docs/architecture.md",
     "line": 3,
     "status": "Found"
    },
    {
     "from": "CLAUDE.md",
     "to": "docs/missing.md",
     "raw": "docs/missing.md",
     "line": 4,
     "status": "Not in inventory"
    }
   ],
   "warnings": [
    {
     "code": "import-target-missing",
     "path": "CLAUDE.md",
     "message": "Unresolved or outside scanned scope: @docs/missing.md"
    }
   ],
   "doctor": {
    "Codex": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md"
     ]
    },
    "Claude Code": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md",
      "CLAUDE.md"
     ]
    },
    "Cursor rules": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md"
     ]
    }
   },
   "budget": {
    "Codex": {
     "totals": {
      "Expected": 126,
      "Conditional": 133,
      "On demand": 105,
      "Not auto-loaded": 531,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": {
      "limit": 32768,
      "requested": 126,
      "within": 126,
      "beyond": 0,
      "entries": [
       {
        "path": "AGENTS.md",
        "kind": "Instructions",
        "status": "Expected",
        "bytes": 126,
        "within": 126,
        "beyond": 0,
        "fit": "Fits"
       }
      ]
     }
    },
    "Claude Code": {
     "totals": {
      "Expected": 313,
      "Conditional": 69,
      "On demand": 93,
      "Not auto-loaded": 420,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": null
    },
    "Cursor rules": {
     "totals": {
      "Expected": 191,
      "Conditional": 135,
      "On demand": 0,
      "Not auto-loaded": 569,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": null
    }
   }
  },
  "src/ui": {
   "files": [
    {
     "path": ".agents/skills/release/SKILL.md",
     "kind": "Skill",
     "bytes": 105,
     "links": {
      "Codex": {
       "status": "On demand",
       "reason": "Skill metadata may be discovered; full instructions load when selected.",
       "source": "https://developers.openai.com/codex/skills"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".claude/skills/review/SKILL.md",
     "kind": "Skill",
     "bytes": 93,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "On demand",
       "reason": "Project skill; activation depends on scope and invocation.",
       "source": "https://code.claude.com/docs/en/skills"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".cursor/rules/quality.mdc",
     "kind": "Rule",
     "bytes": 65,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Expected",
       "reason": "alwaysApply: true",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": ".cursor/rules/ui.mdc",
     "kind": "Rule",
     "bytes": 66,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Conditional",
       "reason": "File patterns: src/ui/**",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "AGENTS.md",
     "kind": "Instructions",
     "bytes": 126,
     "links": {
      "Codex": {
       "status": "Expected",
       "reason": "Repository instruction on the selected directory chain; byte budget and external settings not evaluated.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Imported from CLAUDE.md (static @path evidence).",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Expected",
       "reason": "Project instructions in the modeled editor rules surface; version and nested behavior vary.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "CLAUDE.md",
     "kind": "Instructions",
     "bytes": 102,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Project instruction in selected ancestry; subject to session settings.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "docs/architecture.md",
     "kind": "Knowledge",
     "bytes": 85,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Expected",
       "reason": "Imported from CLAUDE.md (static @path evidence).",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "docs/product.md",
     "kind": "Knowledge",
     "bytes": 59,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "README.md",
     "kind": "Knowledge",
     "bytes": 61,
     "links": {
      "Codex": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "src/ui/AGENTS.md",
     "kind": "Instructions",
     "bytes": 69,
     "links": {
      "Codex": {
       "status": "Skipped",
       "reason": "AGENTS.override.md exists here and takes precedence, even when it is empty.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Conditional",
       "reason": "Not directly loaded in selected mode; an explicit import can still make it available.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Conditional",
       "reason": "Project instructions in the modeled editor rules surface; version and nested behavior vary.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    },
    {
     "path": "src/ui/AGENTS.override.md",
     "kind": "Instructions",
     "bytes": 64,
     "links": {
      "Codex": {
       "status": "Expected",
       "reason": "Repository instruction on the selected directory chain; byte budget and external settings not evaluated.",
       "source": "https://developers.openai.com/codex/guides/agents-md"
      },
      "Claude Code": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://code.claude.com/docs/en/memory"
      },
      "Cursor rules": {
       "status": "Not auto-loaded",
       "reason": "No automatic loading relationship is modeled for this agent. The agent can still read this file when asked or when its tools open it.",
       "source": "https://cursor.com/docs/context/rules"
      }
     }
    }
   ],
   "references": [
    {
     "from": "CLAUDE.md",
     "to": "AGENTS.md",
     "raw": "AGENTS.md",
     "line": 2,
     "status": "Found"
    },
    {
     "from": "CLAUDE.md",
     "to": "docs/architecture.md",
     "raw": "docs/architecture.md",
     "line": 3,
     "status": "Found"
    },
    {
     "from": "CLAUDE.md",
     "to": "docs/missing.md",
     "raw": "docs/missing.md",
     "line": 4,
     "status": "Not in inventory"
    }
   ],
   "warnings": [
    {
     "code": "import-target-missing",
     "path": "CLAUDE.md",
     "message": "Unresolved or outside scanned scope: @docs/missing.md"
    }
   ],
   "doctor": {
    "Codex": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md"
     ]
    },
    "Claude Code": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md",
      "CLAUDE.md"
     ]
    },
    "Cursor rules": {
     "status": "Existing guidance",
     "message": "The selected static model predicts at least one nonempty root instruction. Review it before adding another file; more context is not automatically better.",
     "paths": [
      "AGENTS.md"
     ]
    }
   },
   "budget": {
    "Codex": {
     "totals": {
      "Expected": 190,
      "Conditional": 0,
      "On demand": 105,
      "Not auto-loaded": 531,
      "Skipped": 69,
      "Unknown": 0
     },
     "total": 895,
     "codex": {
      "limit": 32768,
      "requested": 190,
      "within": 190,
      "beyond": 0,
      "entries": [
       {
        "path": "AGENTS.md",
        "kind": "Instructions",
        "status": "Expected",
        "bytes": 126,
        "within": 126,
        "beyond": 0,
        "fit": "Fits"
       },
       {
        "path": "src/ui/AGENTS.override.md",
        "kind": "Instructions",
        "status": "Expected",
        "bytes": 64,
        "within": 64,
        "beyond": 0,
        "fit": "Fits"
       }
      ]
     }
    },
    "Claude Code": {
     "totals": {
      "Expected": 313,
      "Conditional": 69,
      "On demand": 93,
      "Not auto-loaded": 420,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": null
    },
    "Cursor rules": {
     "totals": {
      "Expected": 191,
      "Conditional": 135,
      "On demand": 0,
      "Not auto-loaded": 569,
      "Skipped": 0,
      "Unknown": 0
     },
     "total": 895,
     "codex": null
    }
   }
  }
 }
};
