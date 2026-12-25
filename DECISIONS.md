# Decisions

## 2026-12-22 The Merge and DCR fixes go in v1.2.1 (owner)

- Merge and the waveform could leave out a microphone when a recording has three or more. The owner chose "Put it in 1.2.1" over waiting for 1.2.2.
- Merge refuses redacted, sealed, paused or damaged recordings (#314). The owner chose "Add it to 1.2.1".
- Redactions outside the first bookmark list of a `.dcr` are applied or the recording is refused (#315). The owner chose "Add DCR fix to 1.2.1".
- v1.2.1 is rebuilt from `main` with #313, #314 and #315. The draft built from `c04e625` is not published, and the gate returns to `NO-GO` until the new build is reviewed.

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

## 2026-12-25 A merged file's export record is its own kind (#319)
- A merge writes `<output>.depoaudio.json` with `kind` `depoaudio.merge-manifest`, version 1, described in `docs/merge-manifest.schema.json`. The Convert record stays version 1 and unchanged.
- Why not a version 2 of the Convert record: it has exactly one `source`, one channel map and one start time, and a merge has none of those. A shared version 2 would make those fields optional for everyone and would make every existing reader handle two shapes under one name.
- Each source is fingerprinted from the file the person selected, not from any temporary copy, as Convert does. The record states the measured offset and also the sample where the recording was placed, because the placement is what the merge really used.

## 2026-12-25 "Check a file" sits in Library (owner, #323)
- The owner chose Library for it ("Put it in Library"). It is a button beside Import audio that opens a dialog, and it works while the Library is read-only because it uses no Library data.
- It says Matches, Different or Can't check. It never says authentic, certified or verified: the record is a plain, unsigned file, and anyone who can change both files can make them agree. The dialog says so with every match.
- The record is treated as untrusted: at most 16 MiB, only the fields needed are read, and names from it lose control and text-direction characters before they are shown.
