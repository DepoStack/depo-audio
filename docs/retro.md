# Retro

This follows `.claude/skills/retro` and covers the repo's history up to today (2026-12-13), mostly the agent-driven
work since mid-November. Candidates are listed most severe first. Workflow changes are proposals that need the owner's
yes. Anything that would change the app, its build or the release tooling waits until 1.2.0 is out.

1. **Automated checks: CI's Rust and FFmpeg differ from the sessions', so agent branches went red on CI only.**
   - Rust: CI pins 1.98.0 only in `env.RUST_VERSION` (`.github/workflows/ci.yml:27`, `release.yml:29`). The repo has
     no `rust-toolchain.toml`, so a session runs whatever clippy it has. The new `clippy::chunks_exact_to_as_chunks`
     failed runs 44777913658 (#200), 45071748439 (#213) and 45072017622 (#214), and each of those PRs carries its own
     "use as_chunks for Rust 1.98 clippy" commit. #233 hit `manual_checked_ops` and `err_expect` the same way (runs
     45491287118, 45491890108).
   - FFmpeg: CI's clippy-and-tests job installs the distro FFmpeg (`ci.yml:213`), while a session reported FFmpeg 6.1.1
     (#208). Tests that expected exact sample counts failed only on CI: runs 44866302625, 45081060341, 45084187792 and
     45087022761 (SGMCA, 95040 or 95232 samples against an expected 96000), and 45490007563 and 45492870772 (#233,
     `merge.rs`). The fixes were commits such as "Check SGMCA duration against libopus decoding, not an exact 2 s"
     (#200) and "Make the synthetic sine fixture exact on FFmpeg 8" (#216).
   - In all, 14 runs on agent branches failed clippy, tests or the size budget between Nov 20 and Nov 24.
   - Cheapest fix, after 1.2.0: add `rust-toolchain.toml` with channel `1.98.0` and the clippy and rustfmt components,
     and have `release-contract-check.mjs` fail when it differs from `RUST_VERSION`. Proposal for the workflow: print
     `ffmpeg -version` before the Rust tests, and add the FFmpeg version to the `ci:local` evidence file. The test-side
     rule is in `CODING_STANDARDS.md` ("FFmpeg-backed tests").

2. **Information access: sessions often could not run the checks before pushing, so CI became the test loop.**
   - #276: "I couldn't run `cargo test`, clippy, Vitest, ESLint or Prettier here (no crates or node_modules)". #269:
     "installing dependencies needs a yes". #222: no `node_modules`. #215: cargo not run. #212: not enough disk. #209:
     could not run cargo-about, so the licence report went stale and the release failed (run 45336679429, fixed in
     #223).
   - `cargo test` skips FFmpeg-backed tests in silence unless `DEPOAUDIO_REQUIRE_FFMPEG_TESTS=1`, which only `ci.yml:244`
     sets. `scripts/ci-local.sh` requires FFmpeg but does not set it.
   - Cheapest fix: a setup script for the cloud environment that runs `npm ci` and `cargo fetch --locked` and provides
     FFmpeg, cargo-deny, cargo-about 0.9.2 and gitleaks, so `npm run ci:local` runs in every session. The owner sets
     this up once. Then set `DEPOAUDIO_REQUIRE_FFMPEG_TESTS=1` in the `cargo-test` step of `ci-local.sh`, and add a
     CLAUDE.md pointer: "Before pushing, run `npm run ci:local`; it lists what only CI checks."

3. **Coding standards: a bot review finding got no reply, and the bug is still in the code.**
   - On #199 Codex raised two P2 findings. The agent replied to the CodeQL thread on the same PR and not to these.
   - Import stays enabled during a conversion (`src/components/LocalDataSettings.jsx:310`, `disabled={!!busy}`), while
     Clear all is guarded (`:364`, `|| conversionActive`). After an import, closing Settings reloads the app
     (`src/components/SettingsPanel.jsx:391`), which drops the rest of the conversion queue.
   - `clearWebData` returns `{ removed: 0, failed: 0 }` when storage cannot be read (`src/lib/localData.js:76` to `:83`),
     so Clear all reports success without clearing transcripts or bookmarks.
   - The CodeQL threads on #208, #214 and #215 also have no reply. This session could not read their alert state
     (the code-scanning API answered 403), so whether they were fixed is unknown.
   - Cheapest fix: turn on "Require conversation resolution before merging" for `main` (a repo setting, owner). File
     both bugs as `needs-triage` issues and fix them after 1.2.0. The guard-parity rule is in `CODING_STANDARDS.md`.

4. **Automated checks: Dependabot pull requests cannot pass the gate, so none has merged since July.**
   - Since August, 85 Dependabot pull requests were closed unmerged and 3 are open. npm updates fail "Committed
     THIRD-PARTY-NOTICES.html is stale" (11 runs, for example the minimatch and react-core branches), and cargo updates
     fail the Rust licence report (5 runs), because Dependabot cannot regenerate either file.
   - In October the fixes for the browserslist and baseline-browser-mapping advisories (#176, #179, #189, #195) failed
     this way. Every Dependabot run from Oct 18 to Nov 3 failed `npm audit` on advisories already on main, and main
     itself had no CI run until #199 ("Get main green") added the weekly schedule on Nov 13.
   - Every update landed through a hand-made pull request instead (#209, #221, #255, #272, #273, #289).
   - Cheapest fix (proposal, owner's choice): set `open-pull-requests-limit: 0` for version updates in
     `.github/dependabot.yml`, which keeps security alerts, and file a monthly `ready-for-agent` "Update dependencies"
     ticket. The other option is a workflow that regenerates the notices and the licence report on Dependabot
     branches; it needs a write token and the owner's yes.

5. **Information access: a self-hosted runner that loses a tool fails like a code error.**
   - Dec 4, run 47445527926: the Windows compile stopped with "The directory name is invalid (os error 267)" from the
     runner's toolchain path.
   - Dec 8, #278: run 47952893190 passed with `gh: command not found` on `u-audio-linux` and left a draft behind.
   - Dec 12: `jarvis-audio` had no `rustc` after reconnecting (run 49001570688), and `u-audio-linux` had no `cargo` on
     the main push (run 49033474546).
   - Agents then wrote seven near-identical explanations by hand (#288, #289 and #292 to #296).
   - Proposal for the workflows: a first step in each job that checks the tools that job uses (`rustc` and `cargo` at
     `RUST_VERSION`, `node`, `gh`, `jq`, `ffmpeg`) and fails with "Runner NAME is missing TOOL. The runner needs fixing;
     this pull request is fine." The jobs stay on the self-hosted runners.

6. **Automated checks: a new RustSec advisory turns every open pull request red.**
   - "Enforce Rust advisory policy" failed 12 times on pull requests that did not touch `Cargo.lock`. Agents worked out
     the cause each time and explained it by hand (#200 chrono, #219 cookie, #276 serde_json).
   - The weekly scheduled run caught it on main (45270964439 on Nov 23, 47940575430 on Dec 7) and the fixes landed
     within a day (#221, #272), but pull requests opened in that window stayed red.
   - Proposal for `ci.yml`: move `cargo deny check advisories` into its own job named "Rust advisories (whole
     repository)", so a red result reads as main-wide, and have a failed scheduled run open or update a
     `needs-triage` issue. A daily schedule would shorten the window.

7. **Navigation: release steps ran out of order and twice.**
   - Inspection ran before the candidate commit was recorded (run 45348408435) and later against a deleted draft,
     which gave a 404 (run 47357020634, explained in #268).
   - A rebuild stopped on a leftover draft (run 45339885138), #251 had to note that the partial draft must be deleted
     first, and a rerun failed with "Draft release already contains asset" (run 48822032208).
   - Two sessions opened the same receipt pull request 22 seconds apart (#267 and #268).
   - The order lives in `docs/V1.2.0-RELEASE-CANDIDATE.md` (559 lines), and CLAUDE.md does not point to it.
   - Cheapest fix, after 1.2.0: a read-only `npm run release:status` that reads `docs/V1.2.0-RELEASE-GATE.json` and the
     draft and prints the next step; claim each release step on its tracking issue before starting; and a CLAUDE.md
     pointer to the release doc.

8. **Automated checks: line endings on hashed release inputs broke the Windows release twice.**
   - #155 added `eol=lf` for `scripts/javascript-license-overrides/**`. #205 then found the font licence texts missing
     the same rule (run 44803206395, "Committed COMPONENTS.json is stale" on Windows only).
   - Each rule was added only after a release build failed.
   - Proposed check, after 1.2.0: the notices self-test runs `git check-attr eol` on every text file the generator
     hashes and fails unless it says `lf`.

9. **Automated checks: dead code was found by an audit, not by a check.**
   - #294: `pub mod types` hid unused Rust code from the compiler. All modules are private now, so clippy covers it.
   - #293: unused exports (`fmtShift`, `Spinner`, `STANDARD_EXTS`), an unused npm package (`@tauri-apps/plugin-shell`)
     and a bare `allow(dead_code)` in `sgmca.rs` all passed lint.
   - Proposed checks, after 1.2.0: deny `clippy::allow_attributes_without_reason` in `Cargo.toml` `[lints]`, and add an
     unused-export and unused-dependency check (for example knip) to `npm run lint`. knip needs an install, so it needs
     the owner's yes.

10. **Navigation: tickets stay open after their work merges.**
    - #233 and #289 had no "Closes #" line, so #227 to #232 and #246 stayed open until closed by hand on Dec 8, two
      weeks after #233 merged.
    - Spec #257 is still open although all nine of its tickets (#258 to #266) are closed.
    - Cheapest fix: a `.github/pull_request_template.md` with a `Closes #` line, and a line in
      `docs/agents/issue-tracker.md`: close the spec when its last ticket closes.

11. **Navigation: a stale comment in the local gate.**
    - `scripts/ci-local.sh:4` to `:6` says the hosted workflow stays on GitHub-hosted runners. Every job has run on
      self-hosted runners since #271. Reword the comment, with no change to what the script runs.

Checked with no candidate: CLAUDE.md is 28 lines of workflow order and pointers, with no no-ops worth removing.
