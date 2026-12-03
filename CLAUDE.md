# CLAUDE.md

DepoAudio: a Tauri 2 desktop app that converts, plays and merges court recordings on the device. Rust backend in `src-tauri/`, React 19 + Vite + Tailwind v4 frontend in `src/`, FFmpeg as a sidecar.

Read `GLOSSARY.md` before naming anything, and `DECISIONS.md` before changing an area it covers. Entries marked "backfilled" record choices already in the code; changing one is a new decision for the owner.

## Commands

- `npm run ci:local`: the local gate, mirroring `.github/workflows/ci.yml` in order; it stops at the first failure. Run it before a PR.
- Fast loop: `npm test`, `npm run lint`, `npm run format:check`; for Rust, `cargo clippy --all-targets -- -D warnings` and `cargo test` in `src-tauri/`.
- Rust builds and tests need the Tauri system libraries and `ffmpeg`/`ffprobe` staged at `src-tauri/binaries/<name>-<host triple>`. `ci:local` stages and removes them; stage them yourself for a bare `cargo test`.
- After changing `design/tokens.json`, run `npm run tokens` and commit the regenerated `src/styles/tokens.css`. CI fails if they drift.
- After changing npm dependencies, run `npm run notices:generate`. After changing `Cargo.lock`, regenerate the Rust licence report with the pinned cargo-about (see the `rust-license-report` job in `ci.yml`).
- CI pins Node and Rust versions in the `env` of `ci.yml`. Match them when a local result differs from CI.

## Layout

- `src/components/{Convert,Player,Library,Merge}/`: one folder per sidebar screen. `ui/` holds the shadcn/Radix primitives, `common/` the shared parts.
- `src/lib/`, `src/hooks/`: player, transcript, waveform, queue and preference logic.
- `src-tauri/src/`: `conversion.rs` and `ffmpeg.rs` (the conversion pipeline), one reader per court format (`dcr.rs`, `trm.rs`, `sgmca.rs`, `dm.rs`, `bmf.rs`), `manifest.rs` (export record), `merge*.rs`, `analysis.rs` (Scan), `workdir.rs`, `commands.rs` (Tauri commands).
- `scripts/`: release, notice and contract checkers, FFmpeg builds and smoke fixtures. Most have a `--self-test` mode that `npm run release:check` runs.
- `docs/`: format notes, runbooks, the current version's release candidate doc and gate JSON, `agents/` (skill config).

## Conventions

- Tests: Vitest files in `src/__tests__/`; Rust tests inline in a `mod tests` at the bottom of each module. Test behaviour through the module's public interface.
- Conversions must not move audio in time: a new FFmpeg filter goes into `TIMING_SAFE_FILTERS` (`conversion.rs`) only with a test that measures it.
- Keep case material private: never log paths, transcript or marker text, and write temporary audio only through `workdir.rs`.
- User-facing words follow `GLOSSARY.md`. Formats and features carry a status of Available, Preview or Planned, never "beta".
- Release docs are named from `package.json`'s version (`docs/V<version>-RELEASE-*`); `scripts/release-contract-check.mjs` checks them, so bump the version and rename them together.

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

### Issue tracker

GitHub Issues on `DepoStack/depo-audio` (formerly `mayes/depo-audio`), via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. Decisions go in `DECISIONS.md`, not `docs/adr/`. See `docs/agents/domain.md`.
