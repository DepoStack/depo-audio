# Baseline (step 0)

Taken on `chore/backfill` at `origin/main` bbfd846, 2026-12-03T05:54Z, before any backfill change.
Environment: Linux x86_64, Node v22.23.4 (CI pins 22.23.1), rustc 1.97.0 (CI pins 1.98.0), system FFmpeg 6.1.1-3ubuntu5 staged as the sidecars.
Each check ran on its own (not `npm run ci:local`, which stops at the first failure).

## Summary

| Check | Result | Notes |
| --- | --- | --- |
| npm ci | PASS | 16 s |
| npm audit (high) | FAIL(1) | 0 s |
| lint | PASS | 5 s |
| format:check | PASS | 2 s |
| tokens in sync | PASS | 0 s |
| release:check | PASS | 2 s |
| test (vitest) | PASS | 22 s |
| build (vite) | PASS | 1 s |
| size:check | PASS | 0 s |
| cargo fmt --check | PASS | 2 s |
| cargo clippy -D warnings | PASS | 85 s |
| cargo test | PASS | 177 s |
| cargo-deny | PASS | 7 s |
| gitleaks | FAIL(127) | 0 s |
| gitleaks v8.30.1, full history (installed for this run) | PASS | 317 commits, no leaks |
| gitleaks v8.30.1, working tree | 4 findings, all untracked | False positives in `src-tauri/target/debug/deps/*.rmeta` (build output); nothing tracked |

**Failing:** `npm audit --audit-level=high` reports a **critical** advisory in `cross-spawn` 7.0.6, pulled in through the dev dependency `eslint` (GHSA-ghv9-86vm-4v8m, command injection on Windows when spawning batch files). `npm audit fix` can fix it. CI's frontend job runs the same audit, so every PR and the weekly run on main will fail this step until it is fixed.

**Warnings that don't fail:** `npm run lint` shows 3 `react-refresh/only-export-components` warnings (`src/components/Merge/MergeTab.jsx` and one other). cargo-deny warns about duplicate `windows-*` crate versions and an unused licence allowance (`CDLA-Permissive-2.0` in `deny.toml`).

**gitleaks** isn't installed in this container (exit 127 in the raw run). It was installed from source at the pinned version and run separately, as above.

## Raw output (last 25 lines of each check)

### npm ci: PASS (16s)
`npm ci`
```

added 304 packages, and audited 311 packages in 16s

58 packages are looking for funding
  run `npm fund` for details

1 critical severity vulnerability

To address all issues, run:
  npm audit fix

Run `npm audit` for details.
npm notice
npm notice New major version of npm available! 10.9.9 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice
```

### npm audit (high): FAIL(1) (0s)
`npm audit --audit-level=high`
```
# npm audit report

cross-spawn  7.0.0 - 7.0.6
Severity: critical
cross-spawn: Command injection on Windows when spawning batch files - https://github.com/advisories/GHSA-ghv9-86vm-4v8m
fix available via `npm audit fix`
node_modules/cross-spawn

1 critical severity vulnerability

To address all issues, run:
  npm audit fix
```

### lint: PASS (5s)
`npm run lint`
```

> depo-audio@1.2.0 lint
> eslint src


/home/user/depo-audio-backfill/src/__tests__/merge-tab.test.jsx
  119:41  warning  'args' is defined but never used. Allowed unused args must match /^_/u  no-unused-vars

/home/user/depo-audio-backfill/src/components/Merge/MergeTab.jsx
  30:17  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components
  39:17  warning  Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components

✖ 3 problems (0 errors, 3 warnings)
```

### format:check: PASS (2s)
`npm run format:check`
```

> depo-audio@1.2.0 format:check
> prettier --check "src/**/*.{js,jsx,css}" "!src/styles/tokens.css"

Checking formatting...
All matched files use Prettier code style!
```

### tokens in sync: PASS (0s)
`bash -c npm run tokens && git diff --exit-code src/styles/tokens.css`
```

> depo-audio@1.2.0 tokens
> node scripts/build-tokens.mjs

wrote /home/user/depo-audio-backfill/src/styles/tokens.css
```

### release:check: PASS (2s)
`npm run release:check`
```

> depo-audio@1.2.0 ftr:self-test
> node scripts/ftr-smoke-fixture.mjs --self-test

Synthetic FTR fixture self-test passed

> depo-audio@1.2.0 containers:self-test
> node scripts/container-smoke-fixtures.mjs --self-test

Container smoke fixture self-test passed

> depo-audio@1.2.0 notices:self-test
> node scripts/generate-javascript-notices.mjs --self-test

JavaScript notice self-test passed

> depo-audio@1.2.0 notices:check
> node scripts/generate-javascript-notices.mjs --check

JavaScript notices are current (59 components; 0 unresolved)
Release artifact inventory self-test OK
Release SBOM normalizer self-test passed
cargo-about report normalizer self-test passed
Draft release upload self-test passed
Release publication self-test passed
```

### test (vitest): PASS (22s)
`npm test`
```
Not implemented: HTMLMediaElement's pause() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's pause() method
Not implemented: HTMLMediaElement's pause() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's pause() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's pause() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method
Not implemented: HTMLMediaElement's load() method

 Test Files  43 passed (43)
      Tests  531 passed (531)
   Start at  05:47:26
   Duration  21.35s (transform 1.75s, setup 3.48s, import 5.73s, tests 23.09s, environment 24.85s)
```

### build (vite): PASS (1s)
`npm run build`
```

> depo-audio@1.2.0 build
> vite build

vite v8.3.8 building client environment for production...
transforming...
✓ 2280 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                      0.47 kB │ gzip:   0.29 kB
dist/assets/channelCountProbe.worklet-ffRcTpVP.js    0.81 kB
dist/assets/index-BXO0FWu2.css                      66.78 kB │ gzip:  13.09 kB
dist/assets/rotate-ccw-BfgnpTDU.js                   0.23 kB │ gzip:   0.20 kB
dist/assets/speakerColors-D-Jf8sTm.js                0.73 kB │ gzip:   0.47 kB
dist/assets/segmented-By4VqBi3.js                    0.80 kB │ gzip:   0.48 kB
dist/assets/card-DDmhd-9i.js                         0.95 kB │ gzip:   0.41 kB
dist/assets/transcript-BKhPsAJ9.js                   9.75 kB │ gzip:   4.19 kB
dist/assets/MergeTab-DQh-kzKx.js                    12.44 kB │ gzip:   4.28 kB
dist/assets/LibraryTab-DujlHv0a.js                  27.55 kB │ gzip:   7.99 kB
dist/assets/button-DcMzxOUl.js                      54.41 kB │ gzip:  18.75 kB
dist/assets/SettingsPanel-BS0qgen0.js               64.09 kB │ gzip:  20.35 kB
dist/assets/PlayerTab-DHY7mjMT.js                   65.27 kB │ gzip:  21.32 kB
dist/assets/index-CBw6o8vu.js                      407.19 kB │ gzip: 134.32 kB

✓ built in 594ms
```

### size:check: PASS (0s)
`npm run size:check`
```

> depo-audio@1.2.0 size:check
> node scripts/check-client-size.mjs

javascript: 629.2 KiB / 642.0 KiB (12 files)
css: 65.2 KiB / 68.0 KiB (1 files)
Client size budgets passed.
```

### cargo fmt --check: PASS (2s)
`cargo fmt --manifest-path src-tauri/Cargo.toml --check`
```

```

### cargo clippy -D warnings: PASS (85s)
`cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
```
   Compiling async-recursion v1.2.0
   Compiling async-trait v0.1.92
    Checking ordered-stream v0.2.0
   Compiling multiversion_no_op v1.0.0
    Checking simdutf8 v0.1.5
    Checking xkeysym v0.2.1
    Checking x11rb v0.13.2
    Checking core_detect v1.0.0
    Checking hex v0.4.3
    Checking tar v0.4.46
    Checking zbus v5.19.0
    Checking reqwest v0.13.5
    Checking global-hotkey v0.8.0
    Checking digest v0.10.7
   Compiling depo-audio v1.2.0 (/home/user/depo-audio-backfill/src-tauri)
    Checking tempfile v3.27.0
    Checking shared_child v1.1.2
    Checking dirs-sys-next v0.1.2
    Checking os_pipe v1.2.3
    Checking minisign-verify v0.3.0
    Checking cpufeatures v0.2.17
    Checking sha2 v0.10.9
    Checking dirs-next v2.0.0
    Checking hound v3.5.1
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 24s
```

### cargo test: PASS (177s)
`cargo test --locked --manifest-path src-tauri/Cargo.toml`
```
test trm::tests::vendor_notes_sample_decodes_the_same_natively_and_split ... ok
test workdir::tests::runs_started_during_sweeps_keep_their_lock_and_folder ... ok
test conversion::tests::alignment::every_mode_option_format_and_rate_lines_up_sample_for_sample has been running for over 60 seconds
[flac @ 0x55df126ed2c0] Channel layout not supported by Flac, output stream will have incorrect channel layout.
[flac @ 0x5595c9c30280] Channel layout not supported by Flac, output stream will have incorrect channel layout.
[flac @ 0x559c3493c2c0] Channel layout not supported by Flac, output stream will have incorrect channel layout.
[flac @ 0x5570ee302280] Channel layout not supported by Flac, output stream will have incorrect channel layout.
[flac @ 0x5557362682c0] Channel layout not supported by Flac, output stream will have incorrect channel layout.
[flac @ 0x5579765e3280] Channel layout not supported by Flac, output stream will have incorrect channel layout.
test conversion::tests::alignment::every_mode_option_format_and_rate_lines_up_sample_for_sample ... ok

test result: ok. 464 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 85.13s

     Running unittests src/main.rs (src-tauri/target/debug/deps/depo_audio-7ca07f2acb840ca1)

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

   Doc-tests depo_audio_lib

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

### cargo-deny: PASS (7s)
`bash -c command -v cargo-deny >/dev/null || { echo "cargo-deny not installed"; exit 127; }; cargo deny --manifest-path src-tauri/Cargo.toml check advisories bans licenses sources`
```
    ┌─ /home/user/depo-audio-backfill/src-tauri/Cargo.lock:321:1
    │  
321 │ ╭ windows_x86_64_msvc 0.52.6 registry+https://github.com/rust-lang/crates.io-index
322 │ │ windows_x86_64_msvc 0.53.1 registry+https://github.com/rust-lang/crates.io-index
    │ ╰────────────────────────────────────────────────────────────────────────────────┘ lock entries
    │  
    ├ windows_x86_64_msvc v0.52.6
      └── windows-targets v0.52.6
          └── windows-sys v0.59.0
              └── global-hotkey v0.8.0
                  └── tauri-plugin-global-shortcut v2.4.1
                      └── depo-audio v1.2.0
    ├ windows_x86_64_msvc v0.53.1
      └── windows-targets v0.53.5
          └── windows-sys v0.60.2
              └── tauri-plugin-shell v2.6.0
                  └── depo-audio v1.2.0

warning[license-not-encountered]: license was not encountered
   ┌─ deny.toml:44:4
   │
44 │   "CDLA-Permissive-2.0",
   │    ━━━━━━━━━━━━━━━━━━━ unmatched license allowance

advisories ok, bans ok, licenses ok, sources ok
```

### gitleaks: FAIL(127) (0s)
`bash -c command -v gitleaks >/dev/null || { echo "gitleaks not installed"; exit 127; }; gitleaks git --no-banner --redact --exit-code 1 .`
```
gitleaks not installed
```

