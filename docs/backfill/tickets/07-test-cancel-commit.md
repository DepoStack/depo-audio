# 07: Test a conversion cancelled as it finishes

**What to build:** tests that pin today's behaviour when a cancel races the end of a conversion. If the cancel wins, no output file or **Export record** is left and nothing is filed in the **Case library**. If the conversion commits first, its outputs and export records stay. A small extraction is allowed so the commit step can be called from a test with a temp folder and a cancel token, with no change in behaviour.

**Blocked by:** 01

**Status:** ready-for-agent

**Severity:** High (inventory R2)

- [ ] A test where the cancel wins: outputs and export records are gone, and no library entry exists
- [ ] A test where the commit wins: outputs and export records exist, and a library entry exists
- [ ] Any extraction keeps the `convert` command's events and results identical (existing tests pass)
- [ ] If a test exposes a bug, it is recorded as a new ticket, not fixed here
