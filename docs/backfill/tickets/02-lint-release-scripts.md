# 02: Lint the release scripts and fail on warnings

**What to build:** `npm run lint` covers `src`, `scripts` and the root config files, and fails on any warning. Scripts run in Node, so they get Node globals. Today's 3 `react-refresh/only-export-components` warnings are fixed by moving shared constants out of component files, not by turning the rule off. CI and `ci:local` pick this up through the existing `lint` script.

**Blocked by:** 01

**Status:** ready-for-agent

**Severity:** High (inventory F1)

- [ ] A seeded unused variable in a `scripts/*.mjs` file makes `npm run lint` fail; removing it makes lint pass
- [ ] `npm run lint` exits 0 with zero warnings on the branch
- [ ] Every lint fix in `scripts/` keeps that script's `--self-test` passing (`npm run release:check`)
- [ ] No behaviour change in the app; Vitest stays green
