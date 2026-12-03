# Spec: restore DepoAudio's feedback loops, then fix what they catch

Labels: `ready-for-agent`. Source: `docs/backfill/inventory.md` (backfill step 5). Uses `GLOSSARY.md` terms and respects the backfilled entries in `DECISIONS.md`.

## Problem Statement

People who maintain DepoAudio, human or agent, rely on CI and `npm run ci:local` to tell them a change is safe. Today those checks miss things:

- CI's dependency audit fails on a critical advisory (`cross-spawn` through `eslint`), so every PR starts red for a reason unrelated to the change.
- The release scripts, the busiest code in the repo, are never linted, and lint warnings never fail.
- Dead Rust code left from the AI removal survives `clippy -D warnings`, because its module is public.
- The local gate skips checks CI runs (the Rust licence report, gitleaks), so "green locally" can still mean red in CI. This already happened once (#221 → #223).
- Risky behaviour has no test: a conversion cancelled at the last moment deletes its outputs and export records, and the Scan stall and per-file time limits run on timers nothing exercises.

One person-visible bug has already slipped through because of this: a queued MPG, VOB, TS, MTS, M2TS, WMV or ASF recording shows no **Preview** badge, although the format table says those formats are Preview.

## Solution

First make the checks trustworthy. Then use them to remove the proven dead code, fix the Preview badge, and pin the risky behaviour with tests. No refactor of the code's shape is in this spec. The deepening candidates in the inventory come later, once these loops are green.

## User Stories

1. As a maintainer, I want CI's dependency audit to pass on main, so that a red audit means a new problem and not an old one.
2. As a maintainer, I want the patched `cross-spawn` locked in, so that `npm ci` on a Windows build machine can't run an injected command.
3. As a maintainer, I want the release scripts linted with the same rules as the app, so that a typo in release code is caught before a release run.
4. As a maintainer, I want lint to fail on warnings, so that warnings don't pile up unseen.
5. As a maintainer, I want today's 3 lint warnings fixed or deliberately configured, so that the stricter lint starts green.
6. As a maintainer, I want the Rust compiler to report dead code in `types`, so that leftovers can't hide behind `pub`.
7. As a maintainer, I want the leftover AI-era types and fields removed, so that nobody reads "AI processing" errors and thinks the app still has AI.
8. As a maintainer, I want the frontend to stop totalling Scan fields Rust always sends empty, so that the Scan code says what Scan does.
9. As a maintainer, I want unused functions, components and the unused npm shell plugin removed, so that the code I read is code that runs.
10. As a maintainer, I want parked code that is kept on purpose to stay and be marked as such, so that the next cleanup doesn't delete it.
11. As a maintainer, I want `npm run ci:local` to run the Rust licence-report check CI runs, so that a stale report fails on my machine first.
12. As a maintainer, I want `ci:local` to fail rather than skip when gitleaks is missing (with an opt-out flag for offline use), so that "passed" means the secret scan ran.
13. As a maintainer, I want `ci:local` to say which CI-only checks it can't run (the macOS and Windows compiles, CodeQL), so that I know what's left to CI.
14. As a person converting a recording, I want a queued MPG, VOB, TS, MTS, M2TS, WMV or ASF file to show the **Preview** badge, so that I check the output before relying on it, as the format table says.
15. As a person converting a recording, I want an `.m4v` or `.3gp` file to be listed in the supported formats if the app accepts it, so that the table matches what the app opens.
16. As a maintainer, I want the queued file's status and the format table to come from one list of formats, so that they can't disagree again.
17. As a maintainer, I want a test that cancels a conversion as it finishes and checks that no output file or export record is left and nothing is filed in the **Case library**, so that the deletion path is proven.
18. As a maintainer, I want a test where a conversion finishes before the cancel and keeps its outputs, so that the race can't delete finished work.
19. As a maintainer, I want tests with fake timers for the Scan stall limit and the per-file cap, so that a change to those timers can't silently break Scan.
20. As a maintainer, I want the README layout and PARITY.md baseline to match the code (Merge in the sidebar, current modules), so that agents and newcomers aren't misled.

## Implementation Decisions

- **Order:** security fix, then the lint and compiler loops, then the local gate, then the dead-code removal they expose, then the behaviour fix and the new tests. Docs come last.
- **cross-spawn:** move to a patched release through the lockfile (an `overrides` entry only if `eslint` pins the vulnerable range). Regenerate the JavaScript notices afterwards, as CI requires.
- **Lint scope:** lint `src`, `scripts` and the root config files. Scripts run in Node, so they get Node globals in their own config block. `--max-warnings 0` goes on the `lint` script. The 3 `react-refresh/only-export-components` warnings are fixed by moving shared constants out of the component files, not by turning the rule off.
- **Dead-code visibility:** `types` stops being a public module (crate-visible instead), so rustc's dead-code lint covers it. Anything the lint then flags is removed only if search proves it unused.
- **Removals:** the proven items D1–D5 and D7 in the inventory. Kept: `sgmca::slice` (documented as parked; it gets a one-line reason on its `allow`). Not touched: the three registered-but-uncalled Tauri commands (suspected only; see Out of Scope).
- **Local gate:** `ci-local.sh` adds the licence-report step, running cargo-about at CI's pinned version and checksum. It treats a missing gitleaks as a failure unless an explicit skip variable is set, and at the end it lists the CI-only checks it didn't run.
- **One format list:** Rust's format catalogue is the single source of each format's status. Legacy video containers become their own catalogue entry with Preview status, so a queued file reports Preview. The frontend format table reads its status and extensions from the catalogue instead of a second hand-kept list. Wording stays per the glossary: Available, Preview, Planned, **Closed format**.
- **Characterization tests** describe today's behaviour. If one exposes a bug, the ticket records it and the fix is a separate ticket.

## Testing Decisions

- A good test checks behaviour a caller can see: files on disk, events emitted, what the screen shows. It does not check how the code is arranged.
- **Seams** (the highest that already exist):
  - The feedback-loop work is tested at the commands themselves: `npm audit`, `npm run lint`, `cargo clippy -D warnings`, `npm run ci:local`. Each must go red on a seeded fault and green without it.
  - Format status: at the Rust format catalogue (inline tests in `helpers.rs`, as the existing format tests do), and at the file row in a Vitest test that renders a queued `.mpg`.
  - Conversion cancel: at the conversion commit step, with a temp folder and a cancel token, like the existing `workdir` and `conversion` tests.
  - Scan timers: through the Convert screen with Vitest fake timers and a mocked `invoke`/`listen`, following the existing Convert tests in `src/__tests__/`.
- Prior art: `conversion::tests::alignment`, the `workdir` lock tests, and the Convert and file-row tests in `src/__tests__/`.

## Out of Scope

- The deepening refactors (release contract checker, audio feed module, Scan hook, conversion commit, Library hook). They are in the inventory and need their own grilling.
- The registered-but-uncalled Tauri commands (`sgmca_inspect_cmd`, `get_formats_list`, `library_import_file`). Removing one narrows the app's command surface but may break a planned use; the owner decides. `get_formats_list` may become the format list's reader instead.
- Duplicated rules between JS and Rust (stereo-only formats, MP3 bitrates, Merge limits) and the copied release-script helpers.
- JS type checking, Prettier beyond `src/`, actionlint, shellcheck, pre-commit hooks.
- Any change to the release workflows or the v1.2.0 gate.

## Further Notes

- Baseline for comparison: `docs/backfill/baseline.md`.
- Matching CI's toolchain (Node 22.23.1, Rust 1.98.0) matters for clippy: this container has Rust 1.97.
