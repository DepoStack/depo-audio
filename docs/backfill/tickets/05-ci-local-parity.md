# 05: Make the local gate match CI

**What to build:** `npm run ci:local` runs the Rust licence-report check that CI's `rust-license-report` job runs, with the same pinned cargo-about version and checksum. A missing gitleaks fails the run unless an explicit skip variable is set. At the end, the run lists the CI-only checks it didn't run (the macOS and Windows compiles, CodeQL).

**Blocked by:** 01

**Status:** ready-for-agent

**Severity:** Medium (inventory F3)

- [ ] With a stale licence report (one dependency changed in `Cargo.lock` without regenerating), `ci:local` fails at the licence-report step; after regenerating, it passes
- [ ] Without gitleaks on PATH, `ci:local` fails with a message naming the skip variable; with the variable set, it records the step as skipped
- [ ] The evidence file lists the new steps
- [ ] `scripts/release-contract-check.mjs` passes, updated if it pins `ci-local.sh` text
