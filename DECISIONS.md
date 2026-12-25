# Decisions

## 2026-12-23 Add from a link (#86)

- Scope is the milestone in #86: one direct HTTPS file at a time. YouTube and court portals that need a sign-in stay out.
- The finished download is saved in the Downloads folder, or one the person picks, not in DepoAudio's own folders. It is the person's original recording, so "Clear all DepoAudio data" must never remove it.
- Limits: 2 GB (the limit for any file DepoAudio opens), one hour, 30 seconds without data, 5 redirects.
- Only public internet addresses are reached. Each redirect and each address a name resolves to is checked. System proxies are not used, because a proxy looks names up itself and would skip that check.
- The link is never stored or logged and is not in the export record, because its query can hold a secret.
- It downloads and never uploads, so "audio is not uploaded" stays true. The site's privacy page needs a line about it before the release that carries this.

## 2026-12-18 v1.2.1 is released by owner waiver (owner)

- The owner chose to bypass the `NO-GO` gate and release v1.2.1 without the remaining checks.
- Not tested: any Windows install, clean Mac installs, upgrades from v1.0.2, and the main features in the installed app.
- v1.2.1 ships unsigned. The signed tag, asset digest, main-only and no-administrator-bypass checks stay.

## 2026-12-15 The Stone build ships as v1.2.1 (owner)
- The owner published v1.2.0 (source `af2f21b`) from its GitHub release page at 07:10 UTC, while #308 was still being checked. v1.2.0 stays up.
- #308 (Stone look, installer, shorter Convert screen, processing time limit) therefore ships as v1.2.1. It is the first version an installed copy can update to.
- The 24-hour hold is skipped for v1.2.1 too. It returns with the next version.

## 2026-12-15 v1.2.0 is rebuilt with in-app updates (owner)

- The owner chose "Rebuild 1.2.0 with it" over releasing the finished build and starting updates with 1.2.1. This
  replaces the 2026-11-25 decision to ship v1.2.0 without in-app updates.
- The rebuild also fixes #290, #291, #301 and #302. The old draft, its install tests and the tag signed at `3d7c5c5`
  are superseded.
- v1.2.0 skips the 24-hour publication hold, because no DepoAudio release was public ("Skip it, publish tonight").
  The `release-publication` wait timer and the checks that read it go from 1440 minutes to 1 for v1.2.0 only, then
  back to 1440. The signed tag, asset digest, main-only and no-administrator-bypass checks stay.
- 1.2.1 and later use the full 24-hour hold.

## 2026-11-24 Grill with docs (owner, docs only, nothing built)
- DepoAudio stays free. Converting, improving, playing and organizing need no account.
- DepoAudio stays a fully separate brand: no "by DepoStack" line on the app (changed 2026-12-12: the app keeps its "powered by DepoStack" credit, see below). depoaudio.com keeps one quiet made-by
  credit in its footer and nothing else (see the website repo's DECISIONS.md).
- DepoAudio does not connect to DepoStack yet: no depostack.com sign-in and no sending recordings to Transcript or
  Video. The owner wants to wait until DepoStack is closer to production and stable. Why it came up: the other
  products are moving to depostack.com accounts and link to each other (Exhibits, Transcript, Video), and an
  optional sign-in that sends recordings to Transcript or Video was considered. DepoAudio already has public users,
  its own site and a promise of no account and no uploads.
- When that time comes, the plan the owner sketched is: sign-in optional, and a recording stays on the computer
  until the person presses Send, with a clear note that it uploads to DepoStack. How the sign-in is named is still
  open, because it touches the separate-brand decision.
- The README's "No account or subscription is required" and "audio is not uploaded" stay true, and so do the same
  promises on depoaudio.com.
- People who want a recording in Transcript or Video move the file themselves for now.
- Merge: make it ready and ship it (owner, 2026-11-24). This replaces the 2026-11-13 decision to move it to a
  branch, which was never carried out. It closes the issue #90 readiness list first (M4A, 2 to 4 sources, a real
  per-source length, "Loudest source" in place of "Best Quality", tests) and the website shows it only with that
  release. Spec: issue #227. Tests sit at the merge job: two tones with a known offset in, the merged file and the
  offset out.

## 2026-12-13 Retro (owner)
- The owner chose to run the retro step (`.claude/skills/retro`) on Video, Channels and the DepoAudio app. For
  DepoAudio it covers the repo's history up to 2026-12-13, mostly the agent-driven work since mid-November.
- Findings, most severe first, are in `docs/retro.md`. Workflow and repository-setting changes there are proposals
  that wait for the owner's yes, and anything that changes the app, its build or the release tooling waits until after
  the 1.2.0 release.
- Review rules that no check can decide are in `CODING_STANDARDS.md`, and CLAUDE.md points to it.
- Nothing in the 1.2.0 release is touched: no change to CHANGELOG.md, the v1.2.0 release docs, version numbers,
  release workflows or app code.

## 2026-12-12 Agent setup and a design file (owner)
- The owner chose "Skills and design file": the Antislop skills (antislop-ai 4.1.0) and the wondelai marketplace join
  the Matt Pocock skills, and the repo gets a `DESIGN.md` now, ahead of the 1.2.0 release rather than after it.
  Nothing in the 1.2.0 release work changes.
- `DESIGN.md` points to depo-stack's `DESIGN.md` and to `design/tokens.json` and does not copy their values. It adds
  the Antislop dials (all calm, 1 of 3), the layout and components specific to this app, and the brand note.
- Shadows and Astryx stay out for now. Whether DepoAudio follows depostack.com's PR 251 shadows and its later Astryx
  Stone look is part of the shared design standard question.
- The app keeps its "powered by DepoStack" credit in the sidebar and in Settings > About (owner, "Keep the credit").
  This replaces the 2026-11-24 "no by DepoStack line on the app" part. The credit is a link to depostack.com and
  connects no accounts, so DepoAudio still does not connect to DepoStack, and 1.2.0 ships as built.

## 2026-12-12 Apps follow the site (owner)
- depostack.com's DESIGN.md is the one design source for every DepoStack app, DepoAudio included.
- DepoAudio takes PR 251's look (hard ink shadows) when it merges, then the site's Stone look when depostack.com moves to it, each on its own draft PR after the 1.2.0 release.
- Shared clean-up: decisions live only in this file; colours move to the site's `--ds-*` names after 1.2.0 (the map is in DESIGN.md, "Shared names"); Astryx at the site's version (0.7.23) when the app adopts it, after 1.2.0 with the owner's yes; the README keeps its banner.
- Why: the owner wants every DepoStack product to match ("Apps follow the site"). The 1.2.0 release is not touched.

## 2026-12-15 Apps follow the site: DepoAudio moves to Stone (depo-stack PR 263); merge after v1.2.0 publishes
- DepoAudio takes depostack.com's Astryx Stone look, as the 2026-12-12 decision planned. The branch merges only after v1.2.0 publishes; it changes no version, changelog release entry, Tauri config, workflow or release script.
- The role names stay (`background`, `card`, `popover`, `text2`, `primary`, `gold-hi` and the rest). Only their values move, copied exactly from the canonical depo-stack tokens: Stone's board, sheet, paper, paper shade, hairline and control line in both themes. Ink, ink 2, gold and redline do not change.
- Figtree is the text face and Montserrat sets titles, buttons and the DepoAudio name; Fragment Mono keeps figures and code. Archivo stays bundled only for the DepoStack wordmark in the powered-by credit, which stays exactly as it was until depo-stack redraws the wordmark (its `BRAND.md` still draws it in Archivo).
- Corners and shadows follow Stone's scale: pills for buttons, badges, chips, switches, tab lists and segmented controls; 8px inputs and small controls; 12px cards, dialogs and menus; soft low, medium and high shadows on cards, menus and dialogs. Status dots and stepper numbers stay round.
- A selected item keeps the ink border on the quiet fill. Stone marks selection with a 2px inset frame in its own grey; the ink frame is the same shape and stays AAA in both themes, so the two do not conflict.
- Known shortfalls, named in the brand-tokens test: redline text on the quiet fill is 6.99:1 by day and 6.38:1 at night, so error text stays off it; the control line on the quiet fill is about 2.9:1, so no control relies on its line alone there; the button label on the pressed gold is 6.5:1 (AA, only while the button is held), as on the site.
- Release follow-up: the generated JavaScript notices and `scripts/release-contract-check.mjs`'s bundled-font contract (two families, Archivo and Fragment Mono) need updating for four families in the first release after 1.2.0.

## 2026-12-23 DepoAudio gets its own design system (owner)
- The owner approved the DepoAudio design plan: the app and depoaudio.com share one palette and type system, and neither follows depostack.com's Stone look any more. This replaces the 2026-12-12 "Apps follow the site" decision and the 2026-12-15 Stone decision. The website and the app each have their own draft PR.
- `design/tokens.json` is DepoAudio's own file. Nothing is copied from or checked against depo-stack.
- Source Serif 4 sets titles and transcript lines, the computer's interface font sets controls (Inter where there is none), and Fragment Mono sets times. Figtree, Montserrat and Archivo are no longer bundled (owner approved the deletions). The DepoAudio and DepoStack names keep their shapes as drawn outlines.
- The fonts are bundled exactly as published. Source Serif's licence reserves the name "Source" for unmodified copies, so a trimmed file would have to be renamed.
- The app will not move to Astryx. Its controls stay shadcn/ui components in `src/components/ui`, with Lucide icons. This closes the Astryx question left open on 2026-12-12.
- The "powered by DepoStack" credit stays in the sidebar and in Settings > About.
- This work is not part of 1.2.1.
- The reasons for each design choice are in `DESIGN.md`.

## 2026-12-25 Keep the recording's own rate and depth (#320, #321, #322)
- Archive is the one preset that sets a sample rate, to "Same as source". An archive copy that has been resampled is not the recording, so Archive is the exception to the rule that a preset leaves the rate alone. This narrows that rule; it still holds for every other preset, and no preset touches processing.
- "Same as source" is offered for WAV and FLAC only. MP3, M4A, Opus and SGMCA encoders accept fixed lists of rates, so they would sometimes have to resample without saying so. The backend refuses the combination, and refuses a recording whose rate it cannot read.
- The out-of-box rate stays 48,000 Hz and WAV stays 16-bit, so nobody's output changes until they choose it. Saved settings are not rewritten: a person whose settings are the earlier Archive preset sees them described that way.
- Every WAV preset sets 16-bit, "One file per microphone" included, because each one is for a file that may go into CAT software.
- "For CATalyst, separate microphones" is an extra preset and does not replace the mix, because the mix is what most people expect to hear. Its claim comes from Stenograph's Associate Audio File page. Nobody has tested it in CATalyst yet, and the app says so.

## 2026-12-25 Daily listening in the Player (#327 to #331)
- The backend keeps the list of playlist files (`player.json`), not the web view. It takes a path only while the web view may already read it, and after a restart it allows only regular audio files, by the Library's rule. A page can't use the list to reach a file the person never opened.
- Only the selected track's position is kept. Choosing another track still starts it at the beginning, as before.
- A recording that can't be opened is named once and dropped from the playlist, a disconnected drive included. Its bookmarks and transcript stay.
- ↑, ↓ and the playback keys stay on the usual speeds: going from 1× to 1.5× by 0.05 would take ten presses. The row of speed buttons is now a menu between − and +, because the row was hidden in windows under 1,024px.
- A flag's reason goes in the last CSV column, so sheets that read the earlier columns by position still work.
- Channel names from an export record are used only when its file name, size and channel count match. DepoAudio's own default labels are not names. A typed name wins.
- Names are hidden when the web view mixes channels down, because a strip is then not one microphone.
