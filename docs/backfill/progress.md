# Backfill progress

Run of the mattpocock/skills backfill workflow on `chore/backfill` (from `origin/main` bbfd846). Stops after step 7 (first run).
Skills: the repo's pinned copies in `.claude/skills/` (upstream `abeeaf9`, added in #219).

| Step | Status | Notes |
| --- | --- | --- |
| 0. Baseline | done | `docs/backfill/baseline.md`: all green except `npm audit` (critical `cross-spawn` via eslint) |
| 1. setup-matt-pocock-skills | done (skipped) | Already configured in #219 |
| 2. Survey | done | Conclusions below |
| 3. grill-with-docs | done | `GLOSSARY.md` +30 terms in 6 groups; `DECISIONS.md` +8 entries marked "backfilled" |
| 4. writing-for-agents | done | `CLAUDE.md` gained commands, layout, conventions and pointers; skills block kept |
| 5. improve-codebase-architecture + cleanup inventory | done | `docs/backfill/inventory.md`: 1 critical (cross-spawn), 0 secrets; 6 deepening candidates |
| 6. to-spec | done (publishing parked) | `docs/backfill/spec.md` |
| 7. to-tickets | done (publishing parked) | 9 tickets in `docs/backfill/tickets/`, breakdown approved by the owner |
| 8–10 | not in this run | Stop after step 7. Exception the owner approved: ticket 01 (cross-spawn) done, so CI's audit step can pass |

## Parked

- **Publishing the spec and tickets to GitHub Issues.** This session can't reach the repo's API: the repo moved to `DepoStack/depo-audio`, and the session can only attach `mayes/depo-audio`. The owner chose to push `chore/backfill` (no PR) and have a session started with `DepoStack/depo-audio` publish them. The steps are in `docs/backfill/tickets/README.md`.

## Assumptions

- **Repo:** `depo-audio` (owner's choice).
- **Step 1 skipped:** #219 already configured the tracker (GitHub Issues), triage labels (defaults) and domain docs (single-context). The owner chose to keep GitHub Issues for this run.
- **Decisions go in `DECISIONS.md`, not `docs/adr/`:** `docs/agents/domain.md` says "Do not create `docs/adr/`". The standing answer "docs location: docs/" is honoured for the backfill files (`docs/backfill/`); backfilled decisions become `DECISIONS.md` entries marked "backfilled".
- **Skill source:** the repo's pinned `.claude/skills/` copies, not a fresh upstream clone, so behaviour matches what other sessions use.
- **Grilling answered from the code (step 3):** no interview. Each glossary term is the word the UI or README already uses. Each `_Avoid_` list holds the synonyms found nearby or the word another term already owns ("scan" belongs to **Scan**, so the court-software search is **Court software detection**).
- **Existing glossary entries kept as the owner wrote them.** One mismatch is left for the owner: the glossary says **Improve**, while the UI headings say "Audio processing" and "Signal repair". I added **Signal repair** as a part of Improve rather than renaming either.
- **Backfilled decisions:** only choices that pass the repo's bar (hard to reverse, surprising, a real trade-off). The "Why" in each entry comes from code comments and docs, not from the owner. Left out: the plain-JS frontend (no evidence it was a deliberate trade-off) and version-specific release settings (the gate JSON holds those).
- **Step 6 seams chosen from the code, not checked with the owner:** the highest existing seams (the check commands themselves, the Rust format catalogue's inline tests, the file-row Vitest test, the conversion commit with a temp folder, the Convert screen with fake timers).
- **Spec order:** security, then feedback loops, then the dead code they expose, then the behaviour fix and tests, then docs. The deepening refactors are out of scope.
- **Every ticket is blocked by 01**, because CI's audit step fails on every PR until it lands.
- **Push exception:** the owner approved pushing `chore/backfill` without a PR, so the files survive this container.
- **Step 5 grilling loop skipped:** the skill asks the owner to pick a candidate and grill it. Per the run's rules, the pick follows the ranking instead (security first, then feedback loops, then refactors), and no interface is designed in this run. The HTML report went to the scratchpad (`architecture-review-*.html`), not the repo.
- **gitleaks:** not installed in the container, so it was built from source at CI's pinned v8.30.1 for this run.
- **CLAUDE.md:** kept as the one agent file (no `AGENTS.md`, per the setup skill's rule). It caches only what a lookup can't give: staging the sidecars, regeneration steps, the timing and privacy rules, the version-named release docs. Script lists stay in `package.json`.

## Survey conclusions (step 2)

- **Types:** none for JS (plain `.js`/`.jsx`, no tsc or `checkJs`). Rust is strict (`clippy -D warnings`).
- **Lint:** weak. `eslint src` only, so `scripts/*.mjs` (release machinery, the busiest files) and `config/` are never linted. Warnings never fail (no `--max-warnings 0`).
- **Formatting:** Prettier covers `src/**/*.{js,jsx,css}` only. `cargo fmt` covers Rust.
- **Tests:** about 515 Vitest tests in 43 files, about 464 Rust unit tests, and self-tests for the release scripts. No end-to-end tests: the only packaged-app checks are smoke scripts in the dispatch-only release workflow.
- **CI:** `ci.yml` runs on every PR, on main and weekly. `codeql.yml` too. Release workflows are dispatch-only.
- **Local vs CI drift:** `scripts/ci-local.sh` lacks the cargo-about licence-report check (#225) and the macOS/Windows `cargo check`.
- **Hooks:** no pre-commit hooks.
- **Hot spots:** release machinery (`scripts/release-contract-check.mjs`, `release.yml`, CHANGELOG, README, PARITY), `ConvertTab.jsx`, `App.jsx`, `conversion.rs`, `commands.rs`.
- **Docs:** CLAUDE.md has no commands or layout. README's layout block omits Merge. PARITY.md's baseline line points at v0.8.0. GLOSSARY.md has 7 terms and DECISIONS.md has 1 entry.
