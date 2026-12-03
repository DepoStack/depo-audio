# 09: Bring the README layout and PARITY.md baseline up to date

**What to build:** README's layout section shows the sidebar as Convert · Player · Library · Merge, and lists the current Rust modules (including `clock.rs` and `waveform.rs`) and hooks. PARITY.md's baseline line names the version and commit it describes instead of "v0.8.0 lineage".

**Blocked by:** 06

**Status:** ready-for-agent

**Severity:** Low (inventory O1, O2)

- [ ] Every file named in README's layout block exists, and every top-level `src-tauri/src/*.rs` module is named
- [ ] PARITY.md's baseline names v1.2.0 and a commit on main
- [ ] `npm run release:check` passes (it reads README)
