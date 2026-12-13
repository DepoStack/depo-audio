# wondelai skills for this repo

`.claude/settings.json` registers the [wondelai/skills](https://github.com/wondelai/skills) plugin marketplace (MIT, version 1.8.0 when added) and turns on three of its plugins for anyone who opens this repo in Claude Code. Nothing is copied into the repo; Claude Code fetches the plugins.

| Plugin | Skills |
| --- | --- |
| `ux-design` | Refactoring UI, usability heuristics, web typography, microinteractions and others |
| `code-craftsmanship` | Clean code, refactoring patterns, software design philosophy, working with legacy code and others |
| `systems-architecture` | Clean architecture, Release It!, system design and others |

The marketing, sales, strategy and business plugins are left off. Turn one on by adding `"<plugin>@wondelai-skills": true` to `enabledPlugins`.

These are reference frameworks. When one disagrees with `DESIGN.md`, `GLOSSARY.md` or `DECISIONS.md`, the repo's own files win.
