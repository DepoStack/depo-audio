# 08: Test the Scan stall limit and per-file cap with fake timers

**What to build:** Vitest tests drive **Scan** in the Convert screen with fake timers and a mocked `invoke`/`listen`. They show today's behaviour: a file with no `scan:progress` event for the stall limit, or running past the per-file cap, has its backend scan cancelled and Scan moves on to the next file. If that cancel fails, Scan stops and asks the person to retry Cancel before starting another scan. Today's limits (150 s stall, 15 min per file, checked every 5 s) are asserted as they are.

**Blocked by:** 01

**Status:** ready-for-agent

**Severity:** High (inventory F4)

- [ ] A stall test: no `scan:progress` for the stall limit calls `cancel_scan_cmd`, and the next file is scanned
- [ ] A cap test: a file that keeps reporting progress past the cap is cancelled, and the next file is scanned
- [ ] A failed-cancel test: when `cancel_scan_cmd` fails, Scan stops and shows the retry message
- [ ] A progress test: steady progress events keep Scan running past the stall limit
- [ ] The tests run in under a few seconds (fake timers, no real waits)
