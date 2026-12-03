# 04: Remove proven dead frontend code and the unused shell plugin

**What to build:** the frontend stops carrying code nothing runs: the retired Scan totals in `lib/analysis.js` (`speechRatio`, `qualityScore`, `speakerCount`, `turns`), `fmtShift`, the `Spinner` component (only a test imports it), the test-only `STANDARD_EXTS`/`is_standard_format` pair, and the npm `@tauri-apps/plugin-shell` package (the Rust crate stays). `sgmca::slice` stays, with a one-line reason on its `allow(dead_code)`.

**Blocked by:** 02, 03

**Status:** ready-for-agent

**Severity:** Low (inventory D2–D7)

- [ ] Each removed symbol has zero references (shown by search in the commit message)
- [ ] Tests that only existed for removed code are removed with it; all other tests pass
- [ ] `npm run notices:check`, `size:check` and the build pass after the dependency removal
- [ ] `sgmca::slice` is still there, and its `allow` says why
