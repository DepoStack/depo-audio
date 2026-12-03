# Decisions

## 2026-11-24 Grill with docs (owner, docs only, nothing built)
- DepoAudio stays free. Converting, improving, playing and organizing need no account.
- DepoAudio stays a fully separate brand: no "by DepoStack" line on the app. depoaudio.com keeps one quiet made-by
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

## 2026-12-03 Decisions already in the code (backfilled)

Recorded after the fact from the code and docs at main `bbfd846`, so later changes don't undo them by accident. Each
entry says where it shows. None of these were re-decided; if one is wrong, the owner corrects it here.

- **FFmpeg runs as a separate program beside the app, never linked in** (backfilled). `ffmpeg` and `ffprobe` ship as
  Tauri sidecars (`externalBin` in `src-tauri/tauri.conf.json`), built from source per platform with LGPL-only options
  (`scripts/build-ffmpeg-*.sh`). Why: it keeps the app's own licence separate from FFmpeg's and lets each platform
  carry a build whose options are known. Considered: linking libav* into the Rust binary, or a downloaded third-party
  build; both were dropped (Windows moved from a downloaded build to a source build in #250).
- **No learned models in what we ship** (backfilled). v1.2.0 carries no AI or learned-model files, and CI fails if one
  appears (`scripts/verify-model-distribution.mjs`, run as `npm run models:check`). `models.rs` only deletes model files
  an older build left behind. Why: court audio must come out the same every time and be explainable; local AI is
  Planned for v2 and comes back only by a new decision.
- **A conversion may not move audio in time** (backfilled). Only filters measured not to delay or drop audio are
  allowed (`TIMING_SAFE_FILTERS` in `src-tauri/src/conversion.rs`); any other filter is refused. Leading trim is the one
  deliberate shift, and the export record holds its exact sample count. Why: transcripts and other recordings are synced
  to these times, so a silent offset would break them.
- **Every output gets an export record** (backfilled). A `<output>.depoaudio.json` sits beside each converted file
  (`src-tauri/src/manifest.rs`, schema `docs/export-manifest.schema.json`), holding file names only (never folders),
  SHA-256 of source and output, and the exact filters and encoder settings. Why: a reporter must be able to show what
  was done to a recording and that the output matches.
- **Case text is never read or stored where it isn't needed** (backfilled). `.bmf` marker text is stepped over and
  only counted (`src-tauri/src/bmf.rs`); diagnostics leave out paths and error text; temporary audio lives in a private
  per-launch work folder (0700/0600 on Unix) that is cleared at every launch (`src-tauri/src/workdir.rs`). Why: the
  files hold confidential case material and the app promises nothing leaves the device.
- **Court formats from the owner's interoperability notes ship as Preview** (backfilled). FTR, DCR, `.dm` and SGMCA
  multi-session are read from owner-supplied notes and tested only with synthetic files (`docs/DCR.md`, `docs/SGMCA.md`,
  `docs/formats/dm.md`). DCR sealed sections become silence and redactions are applied on every output. Why: there are
  no real-recording checks yet, and leaking a sealed or redacted range would be worse than refusing a file.
- **Presets set channel layout and format only** (backfilled). A preset never changes processing settings
  (`src/presets.js`, #220). Why: a preset picked for its format must not silently change how the audio sounds.
- **A release is built privately and published separately** (backfilled). `release.yml` only builds a private draft;
  publishing is a different workflow that needs a closed machine-readable gate (`docs/V<version>-RELEASE-GATE.json`), a
  signed tag and a 24-hour hold (`.github/workflows/publish-release.yml`, `scripts/release-contract-check.mjs`). Why:
  installers for legal work must be inspected before anyone can download them, and one person can then publish safely.
