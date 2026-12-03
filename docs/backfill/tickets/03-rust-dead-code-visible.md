# 03: Let the compiler see dead Rust code, and remove the AI-era leftovers

**What to build:** the `types` module is no longer public, so rustc's dead-code lint covers it under `clippy -D warnings`. The leftovers it exposes from the AI removal (`AudioBuffer` and its methods, `ConvertResult`, `TurnSegment`, `QualityScoreResult`, and the always-empty Scan fields they feed) are removed. Each removal is proven unused by search and by the compiler. Scan still returns the same observations to the app.

**Blocked by:** 01

**Status:** ready-for-agent

**Severity:** Medium (inventory F2, D1)

- [ ] `cargo clippy --all-targets -- -D warnings` passes with `types` crate-visible
- [ ] No "AI processing" error text remains in the Rust code
- [ ] `cargo test` passes; Scan's JSON shape to the frontend is unchanged, or the frontend is updated in the same ticket and its tests pass
- [ ] `scripts/release-contract-check.mjs` still passes (it reads some Rust source)
