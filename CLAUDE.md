# CLAUDE.md

## Agent skills

Matt Pocock's skills (MIT, pinned copy in `.claude/skills/`, see `docs/agents/mattpocock-skills.md`). Use them in the order below for every change.

### Workflow order

1. `/grill-with-docs`: interview before the change; settle terms in `GLOSSARY.md` and record decisions.
2. `/to-spec`: turn the agreed plan into a spec issue.
3. `/to-tickets`: break the spec into blocking-linked issues.
4. `/implement`: build each ticket with `tdd` at the agreed seams.
5. `/code-review`: review the diff before every pull request (Claude Code's built-in skill).
6. `/retro`: after the session, suggest fixes to this repo's agent setup.

For a bug, start with `diagnosing-bugs` in place of steps 1 to 3. For work too big for one session, run `/wayfinder` before `/to-spec`. Use `/handoff` when another agent will pick the work up.

Review applies [CODING_STANDARDS.md](CODING_STANDARDS.md).

### Issue tracker

GitHub Issues on this repo, via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. Decisions go in `DECISIONS.md`, not `docs/adr/`. See `docs/agents/domain.md`.
### Design

Read `DESIGN.md` before any UI work. It is DepoAudio's own design system. The colors and type sizes it describes are in `design/tokens.json`.

### wondelai skills

`.claude/settings.json` turns on the `ux-design`, `code-craftsmanship` and `systems-architecture` plugins from the wondelai marketplace. See `docs/agents/wondelai-skills.md`. The repo's own docs win where they disagree.

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read these installed skill files directly (use these paths even if a same-named global skill exists):
- Core filter, UI, copy, or code comments: `antislop`: `.claude/skills/antislop/SKILL.md`
- Copy & text: `antislop-copywriting`: `.claude/skills/antislop-copywriting/SKILL.md`
- People: `antislop-human`: `.claude/skills/antislop-human/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.claude/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.claude/skills/antislop-code/SKILL.md`
Before starting UI, web, copy, or code comment work, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice. For a task with no UI, copy, interface, or comment surface, do not load or apply antislop and do not ask the mode question.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->
