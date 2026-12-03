# 06: One format list, so legacy video shows Preview

**What to build:** a queued MPG, VOB, TS, MTS, M2TS, WMV or ASF recording shows the **Preview** badge, matching the format table. Rust's format catalogue becomes the single source of each format's status and extensions. The frontend format table reads it instead of keeping its own list, so the two can't disagree again. `.m4v` and `.3gp` appear in the table if the app accepts them. Status words follow the glossary (Available, Preview, Planned, Closed format).

**Blocked by:** 01

**Status:** ready-for-agent

**Severity:** High (inventory R1, U1)

- [ ] A Rust test: every legacy video extension resolves to a format with Preview status, and MP4/MOV/MKV/AVI/WebM stay Available
- [ ] A Vitest test: a queued `.mpg` renders the Preview badge; a queued `.mp4` doesn't
- [ ] The Supported formats table shows the same statuses as before for every row, now read from the catalogue
- [ ] README's format table still matches (checked by hand; update it if a row changed)
