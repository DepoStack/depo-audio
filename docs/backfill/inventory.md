# Cleanup inventory (step 5)

From `/improve-codebase-architecture` (scanned in a subagent, top findings re-checked by hand) plus a cleanup and security sweep, at `origin/main` bbfd846. Most severe first; security at the top. **Proven** means a search or test run shows it; **suspected** means the code suggests it but something (registration, intent) may keep it alive.

## Security

| # | Finding | Where | Evidence | Severity |
| --- | --- | --- | --- | --- |
| S1 | Known vulnerability in a dependency | `cross-spawn` 7.0.6, through the dev dependency `eslint` | `npm audit`: GHSA-ghv9-86vm-4v8m, command injection on Windows when spawning batch files. Dev and CI only, not shipped in the app. CI's audit step fails on it. | Critical (proven) |
| S2 | Tauri commands registered but never called | `commands.rs`: `sgmca_inspect_cmd`, `get_formats_list`, `library_import_file` | In `generate_handler!`, but no `invoke('<name>')` in `src/`. Each one widens what the web view can ask the backend to do. | Low (suspected: alive by registration) |
| — | Committed secrets | whole history and tree | gitleaks v8.30.1: 317 commits, no leaks. The 4 working-tree hits are in untracked `src-tauri/target/` build output. | None found |
| — | `.env` or key files in git | `git ls-files` | None tracked; `.env` and `.env.*` are gitignored. | None found |
| — | Rust advisories, licences, sources | cargo-deny | Pass. | None found |

## Feedback loops

| # | Finding | Where | Evidence | Severity |
| --- | --- | --- | --- | --- |
| F1 | Release scripts are never linted, and lint never fails on warnings | `package.json` `lint` is `eslint src`; `eslint.config.js` | About 7k lines in `scripts/*.mjs`, the most-changed code in the repo, sit outside lint. `no-unused-vars` is a warning, with no `--max-warnings 0`. Baseline: 3 warnings, exit 0. | High (proven) |
| F2 | Dead Rust code can't be seen by the compiler | `src-tauri/src/lib.rs` `pub mod types;` | A `pub` module turns off rustc's dead-code lint for its items, which is why the dead types in D1 pass `clippy -D warnings`. | Medium (proven) |
| F3 | The local gate differs from CI | `scripts/ci-local.sh` | It has no cargo-about licence-report check (CI job `rust-license-report`), so a stale report passes locally. It also has no macOS/Windows `cargo check`, and it skips gitleaks when it isn't installed (as in this container). | Medium (proven) |
| F4 | Timers in the Convert screen have no tests | `src/components/Convert/ConvertTab.jsx` (Scan stall at 150 s, per-file cap at 15 min) | `useFakeTimers` appears in no test. | High (proven) |
| F5 | The rest of the tooling is narrow | repo | Prettier covers `src/` only; no JS type checking; no actionlint or shellcheck for workflows and `scripts/*.sh`; no pre-commit hook. | Low (proven) |

## Correctness risks

| # | Finding | Where | Evidence | Severity |
| --- | --- | --- | --- | --- |
| R1 | Format status differs between the app's two format lists | `helpers.rs` `get_format_by_ext` and `get_formats`; `src/constants.js` `FORMAT_ROWS` | Rust groups MPG/VOB/TS/MTS/M2TS/WMV/ASF with MP4 as one `video` format with status `supported`. The JS table marks them **Preview**. So a queued `.mpg` shows no Preview badge in the file row, but the format table says Preview. Rust also accepts `.m4v` and `.3gp`, which the JS table doesn't list. | High (proven) |
| R2 | Cancelling a conversion at the last moment deletes files, untested | `commands.rs` `convert` commit section | A cancel that races the final encoder event deletes the outputs and their export records. `commands.rs` has 5 tests and none cover this. | High (proven) |

## Dead code and unused dependencies

All proven by search unless marked. Tauri registration, aliases (`config/vite-aliases.js`) and `#[cfg]` platform code were checked and count as live.

| # | Finding | Where | Severity |
| --- | --- | --- | --- |
| D1 | `AudioBuffer` and its methods, `ConvertResult`, `TurnSegment`, `QualityScoreResult`: left from the AI removal; errors still say "AI processing" | `src-tauri/src/types.rs` | Medium |
| D2 | Retired fields `speechRatio`, `qualityScore`, `speakerCount`, `turns` are still totalled though Rust always sends them empty | `src/lib/analysis.js` | Low |
| D3 | `is_standard_format` (`#[allow(dead_code)]`) and its JS twin `STANDARD_EXTS`: used only by tests | `helpers.rs`, `src/constants.js` | Low |
| D4 | `fmtShift`: no caller | `src/lib/transcript.js` | Low |
| D5 | `Spinner`: imported only by a test | `src/components/common/Spinner.jsx` | Low |
| D6 | `sgmca::slice` (`#[allow(dead_code)]`), documented "Not yet offered in the app" | `src-tauri/src/sgmca.rs` | Low (suspected: kept on purpose) |
| D7 | npm `@tauri-apps/plugin-shell`: never imported (the Rust crate is used) | `package.json` | Low |

Every Cargo crate is used. The npm dev tools that no file imports (`@tauri-apps/cli`, `eslint`, `prettier`, `jsdom`, `esbuild`) run as CLIs or through config, so they count as used.

## Duplication

| # | Finding | Where | Severity |
| --- | --- | --- | --- |
| U1 | Two hand-kept format lists (the cause of R1), plus README and PARITY.md | `helpers.rs`, `src/constants.js` | Medium |
| U2 | Rules defined on both sides: stereo-only formats, MP3 bitrates, Merge source limits, the cancelled message | `constants.js` / `conversion.rs` / `helpers.rs` / `MergeTab.jsx` / `merge*.rs` / `useConversion.js` / `types.rs` | Medium |
| U3 | Release script helpers copied: GitHub request helpers, the gate-file path, a SHA-256 helper in 4 scripts | `scripts/prepare-release-publication.mjs`, `upload-draft-release-assets.mjs`, `release-contract-check.mjs`, `publish-release.yml` | Medium |

## Outdated docs and TODOs

| # | Finding | Where | Severity |
| --- | --- | --- | --- |
| O1 | The layout section says the sidebar is "Convert · Player · Library" (Merge is missing). It also omits `clock.rs`, `waveform.rs` and several hooks. | `README.md` | Low |
| O2 | Baseline line says "v0.8.0 lineage" while the rows describe v1.2.0 | `PARITY.md` | Low |
| O3 | Code status words `experimental`/`supported`/`unsupported` differ from the glossary's Preview/Available/Closed format (the UI maps them correctly) | `helpers.rs`, `constants.js`, `FileRow.jsx` | Low |
| — | Stale TODO/FIXME/XXX/HACK comments | none found in `src`, `src-tauri/src`, `scripts`, `docs`, `.github` | — |

## Deepening candidates (architecture)

Strength as the skill rates it. These are refactors. Per the run's rule, they come after the feedback loops are restored.

1. **The release contract checker** (`scripts/release-contract-check.mjs`, 1296 lines, changed in 26 of the last 50 commits). **Strong.** Its interface is the source text of about 30 other files (443 substring checks), so rewording a line in `helpers.rs` or a workflow breaks the release gate. The fix is for each fact to be checked once, by the module that owns it: Rust facts as Rust tests, script facts in each script's `--self-test`, workflow facts on parsed YAML. The checker would keep only the version and release-document invariants.
2. **The audio feed module** (`helpers.rs`, `AudioFeed` plus five `prepare_audio_feed_*` entry points). **Strong.** It is shallow: its interface leaks per-format accessors, and the "native FTR failed, split and retry" fallback is copied in Scan, Merge, waveform and Convert. One entry point would do the fallback inside and be tested once.
3. **Scan inside the Convert screen** (`ConvertTab.jsx`, about 200 of its 1270 lines). **Strong.** Moving it into a hook shaped like `useConversion` makes it testable with fake timers (F4).
4. **Committing a conversion** (`commands.rs` `convert`). **Worth exploring.** The policy should leave the command so the cancel race (R2) can be tested.
5. **One format catalogue** (Rust's `get_formats`, read by the frontend through the existing `get_formats_list` command). **Worth exploring.** It removes U1, R1 and part of S2.
6. **Library state in one hook** (`App.jsx`, `useConversion.js`). **Speculative.**

**Top recommendation:** the release contract checker, for churn. In the cleanup spec it comes after the security fix and the feedback loops.
