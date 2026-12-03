# Backfill tickets: waiting to be published

The spec (`../spec.md`) and these 9 tickets are meant for GitHub Issues on `DepoStack/depo-audio` (see `docs/agents/issue-tracker.md`). The backfill session couldn't reach that repo's API, so they are here as files.

To publish from a session that can reach `DepoStack/depo-audio` (porcelain `gh issue` may not work; use `gh api`):

1. Create the spec issue from `../spec.md` (title from its first heading, label `ready-for-agent`).
2. Create the tickets in number order. Each body is the file minus its `**Blocked by:**`, `**Status:**` and `**Severity:**` lines, with `Part of #<spec>` at the top. Label: `ready-for-agent`.
3. Add each blocking edge natively: `gh api --method POST repos/DepoStack/depo-audio/issues/<child>/dependencies/blocked_by -F issue_id=<blocker database id>`.
4. Delete this folder and `../spec.md` in the same PR that links to the issues, so there is one source of truth.

| # | Ticket | Blocked by | Severity |
| --- | --- | --- | --- |
| 01 | Patch cross-spawn so the dependency audit passes | none | Critical |
| 02 | Lint the release scripts and fail on warnings | 01 | High |
| 03 | Let the compiler see dead Rust code, and remove the AI-era leftovers | 01 | Medium |
| 04 | Remove proven dead frontend code and the unused shell plugin | 02, 03 | Low |
| 05 | Make the local gate match CI | 01 | Medium |
| 06 | One format list, so legacy video shows Preview | 01 | High |
| 07 | Test a conversion cancelled as it finishes | 01 | High |
| 08 | Test the Scan stall limit and per-file cap with fake timers | 01 | High |
| 09 | Bring the README layout and PARITY.md baseline up to date | 06 | Low |

Frontier after 01: 02, 03, 05, 06, 07, 08. For implementing, take the highest severity first: 01, 02, 06, 07, 08, 03, 05, 04, 09.
