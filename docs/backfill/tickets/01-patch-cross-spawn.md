# 01: Patch cross-spawn so the dependency audit passes

**What to build:** `npm audit --audit-level=high` passes on a clean `npm ci`, so CI's frontend job no longer fails on the critical `cross-spawn` advisory (GHSA-ghv9-86vm-4v8m) that comes in through `eslint`. The JavaScript notices are regenerated for the new lockfile.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Severity:** Critical (inventory S1)

- [ ] `npm audit --audit-level=high` exits 0 after `npm ci`
- [ ] `npm ls cross-spawn` shows only patched versions
- [ ] `npm run notices:check` and `npm run release:check` pass
- [ ] Lint, tests and build stay as green as the baseline
