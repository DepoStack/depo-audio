# 01: Patch cross-spawn so the dependency audit passes

**What to build:** `npm audit --audit-level=high` passes on a clean `npm ci`, so CI's frontend job no longer fails on the critical `cross-spawn` advisory (GHSA-ghv9-86vm-4v8m) that comes in through `eslint`. The JavaScript notices are regenerated for the new lockfile.

**Blocked by:** None (can start immediately)

**Status:** done (on chore/backfill)

**Severity:** Critical (inventory S1)

- [x] `npm audit --audit-level=high` exits 0 after `npm ci`
- [x] `npm ls cross-spawn` shows only patched versions
- [x] `npm run notices:check` and `npm run release:check` pass
- [x] Lint, tests and build stay as green as the baseline
