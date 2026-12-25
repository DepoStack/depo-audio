<p align="center">
  <a href="https://depoaudio.com"><img src="docs/readme/banner.png" alt="DepoAudio, court recording converter. Court recordings, opened on your own computer. A drawing shows a court recording that a media player cannot open, and the same four channels after DepoAudio converts them." width="100%"></a>
</p>

<h1 align="center">DepoAudio</h1>

<p align="center">
  A free desktop app for court reporters and the people who work with their files.<br>
  It converts SGMCA, FTR, DigitalCAT and Liberty recordings to WAV, MP3 and other everyday formats.<br>
  Your files stay on your machine and you never make an account.
</p>

<p align="center">
  <a href="https://depoaudio.com"><img src="https://img.shields.io/badge/website-depoaudio.com-E8A33A?style=flat-square&labelColor=20182A" alt="Website: depoaudio.com"></a>
  <a href="https://github.com/DepoStack/depo-audio/releases/latest"><img src="https://img.shields.io/github/v/release/DepoStack/depo-audio?style=flat-square&color=E8A33A&labelColor=20182A&label=release" alt="Newest published release"></a>
  <img src="https://img.shields.io/badge/runs_on-macOS_and_Windows-3E2A4E?style=flat-square&labelColor=20182A" alt="Runs on macOS and Windows">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3E2A4E?style=flat-square&labelColor=20182A" alt="License: MIT"></a>
  <a href="https://github.com/DepoStack/depo-audio/actions/workflows/ci.yml"><img src="https://github.com/DepoStack/depo-audio/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
</p>

<p align="center">
  <a href="https://github.com/DepoStack/depo-audio/releases/latest"><b>Download</b></a> ·
  <a href="https://depoaudio.com">Website</a> ·
  <a href="https://depoaudio.com/install/">Install guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/DepoStack/depo-audio/issues">Report a bug</a>
</p>

---

> **Download:** the link above always opens the newest published release.

## Highlights

<p align="center">
  <img src="docs/readme/steps.png" alt="What it does with a recording, in five steps: convert, scan and fix, merge, proof, and keep a record." width="100%">
</p>

- **Converts court formats.** Stenograph SGMCA, FTR `.trm`/`.ftr`/`.tll`, DigitalCAT `.dm`, Liberty / BIS `.dcr` and CourtSmart BWF go in, along with standard audio and the audio track of video files. WAV, MP3, FLAC, Opus, M4A or SGMCA (Direct Audio) come out, mixed to stereo, kept in their channel layout, or split one file per channel and named by microphone.
- **Improves audio with local, non-learned controls.** Microphone-channel leveling, clipped-peak repair, a high-pass filter, loudness normalization, leading-silence trim and fades. Scan suggests fixes and nothing changes until you apply them.
- **Proof and listen in the Player.** Follow an existing transcript against the audio, flag lines for review, rewind a little on resume, and solo or mute single microphones while you listen.
- **Organizes every conversion into a case library.** Each output is auto-filed by case, and recordings can be pulled straight from installed court software.
- **An export record beside every output.** `<output>.depoaudio.json` holds SHA-256 hashes of the source and output, the app version and the exact FFmpeg filters and encoder settings. The original recording is never changed.
- **Recordings stay local.** Conversion, playback, analysis and cleanup run on your machine and audio is not uploaded. The network is used for optional update checks, and to download a recording when you paste a link to one. No account or subscription is required.
- **No AI in v1.2.** This version has no learned-model processing and does not install or download model files. Local AI is Planned for v2.
- **Releases pass a gated, manual path.** The build workflow only fills a private draft. Publication runs from a protected environment after the committed release gate binds the exact draft, assets and commits.

## Locked court formats

These recordings normally need the program that made them. DepoAudio reads them itself, on your computer. Every status is in [Supported formats](#supported-formats).

### Stenograph Direct Audio (`.sgmca`)

<p align="center">
  <a href="https://depoaudio.com/sgmca/"><img src="docs/readme/direct-audio.png" alt="Open Stenograph Direct Audio without CATalyst. A drawing of a fictional .sgmca file with two recording sessions and four microphones, converted to WAV, MP3 or one file per microphone." width="100%"></a>
</p>

Case CATalyst records Direct Audio to an `.sgmca` file. DepoAudio converts it to WAV, MP3 and other formats, so a scopist or proofreader can listen without Stenograph software. Single-session files are Available. Joining several sessions and writing `.sgmca` files are Preview. It has been tested with sample files built from format notes, not yet with a file CATalyst wrote, so keep your original. Stenograph does not make or endorse DepoAudio.

### FTR courtroom recordings (`.trm`, `.ftr`, `.tll`)

<p align="center">
  <a href="https://depoaudio.com/ftr-trm/"><img src="docs/readme/ftr.png" alt="FTR courtroom recordings, Preview. DepoAudio puts the chunks in order, splits the microphones when it needs to, and keeps the recording's start time." width="100%"></a>
</p>

### DigitalCAT SoundSync audio (`.dm`)

<p align="center">
  <a href="https://depoaudio.com/dm/"><img src="docs/readme/dm.png" alt="DigitalCAT SoundSync audio, Preview. DepoAudio reads the audio out of the file, skips blocks that were recorded over, and tells you what it left out." width="100%"></a>
</p>

### Liberty court recordings (`.dcr`)

<p align="center">
  <a href="https://depoaudio.com/dcr/"><img src="docs/readme/dcr.png" alt="Liberty court recordings, Preview. Skipped parts are left out, and blacked-out and password-protected parts are silent." width="100%"></a>
</p>

## Download

| Platform          | Download                                                           |
| ----------------- | ------------------------------------------------------------------ |
| **macOS** 13.3+   | Universal `.dmg`: one download runs on Apple Silicon **and** Intel |
| **Windows** 10/11 | `.msi` installer (or the `-setup.exe` installer)                   |

<p align="center"><a href="https://github.com/DepoStack/depo-audio/releases/latest"><b>Get the latest release</b></a></p>

> Code signing, notarization and signed updater artifacts are enabled only when their credentials are configured. v1.2 ships unsigned, so macOS and Windows will warn the first time you open it, and later versions can be installed from inside the app. Check each published release's notes for its signing and update state before installing.

### Opening an unsigned build

Download DepoAudio only from this repository's Releases page. Because the build is unsigned, your computer can't confirm who made it, so it asks you once.

**macOS**

1. Open the `.dmg` and drag DepoAudio into Applications.
2. Open DepoAudio. When macOS says it can't check the app, click **Done** (or **OK**).
3. Open **System Settings → Privacy & Security**, scroll to **Security**, and click **Open Anyway** next to the DepoAudio message.
4. Click **Open Anyway** again and enter your Mac password. After this, DepoAudio opens normally.

**Windows**

1. If your browser says the file isn't commonly downloaded, choose **Keep** (in Edge: **…** then **Keep**).
2. Run the `.msi` or `-setup.exe`. When **Windows protected your PC** appears, click **More info**, then **Run anyway**.
3. On Windows 10 without WebView2, the installer downloads it from Microsoft, so stay online while it installs.

## Architecture

### How it works

```mermaid
flowchart LR
    person(["You"])

    subgraph computer["On your computer"]
        ui["React 19 window<br/>Convert, Player, Library, Merge"]
        core["Rust backend, Tauri 2<br/>src-tauri/src"]
        readers["Court-format readers<br/>SGMCA, FTR, DCR, .dm"]
        ffmpeg["Bundled FFmpeg and FFprobe"]
        work[("Private per-run work folder")]
        sources[("Your recordings<br/>never changed")]
        outputs[("Converted files<br/>plus export record")]
        library[("Case library and settings")]
    end

    updates["Update check<br/>optional, network"]

    person --> ui
    ui --> core
    core --> readers
    core --> ffmpeg
    core --> library
    sources --> readers
    readers -- "temporary audio" --> work
    work --> ffmpeg
    sources --> ffmpeg
    ffmpeg --> outputs
    core -.-> updates
```

Everything that touches a recording runs on your computer. The app is a React window on top of a
Rust backend, and the Rust backend drives bundled FFmpeg and FFprobe programs. Optional update
checks may use the network, and so does downloading a recording from a link you paste; audio is not uploaded.

### One recording, from drop to case library

```mermaid
flowchart LR
    A([Drop recordings]) --> B[Scan]
    B --> C{Issues found?}
    C -->|clipping · imbalance · narrowband| D[Explain local controls]
    C -->|clean| E
    D --> E[You choose what to apply]
    E --> F[FFmpeg<br/>level · de-clip · filters · channel mode · format]
    F --> G[Local conversion<br/>+ export record]
    G --> H([Output + auto-filed<br/>in the case Library])
```

Scanning is a bounded, cancellable local analysis pass. FFmpeg performs the selected non-learned
signal controls, output format and channel layout. Recording processing remains local.

### Where it fits

```mermaid
flowchart LR
    rec(["Court recording<br/>SGMCA, FTR, DCR, BWF, .dm, audio, video"]) --> da["DepoAudio"]
    da --> cat["CATalyst audio sync<br/>WAV"]
    da --> other["Other CAT software<br/>WAV"]
    da --> scopist["Scopist<br/>small MP3"]
    da --> mics["One file per microphone<br/>WAV"]
    da --> archive["Archive<br/>FLAC"]
    da --> small["Smallest file<br/>Opus"]
```

DepoAudio is a free app with its own name and website. It sits between the court-recording
software and the people who need the audio next. Converting, improving, playing and organizing
need no account, and it does not send recordings to other services, so you move the converted file
to its next stop yourself. The Convert presets are named for those stops.

## Features

### Conversion

- **Court and standard formats** in, six formats out (WAV, MP3, FLAC, Opus, M4A, SGMCA Direct Audio).
- **Three output modes**: mix to stereo, keep original, or split by channel.
- **Per-channel** labels and volume.
- **Batch** the whole session at once.
- **Presets** named for where the file is going (CATalyst audio sync, CATalyst with separate microphones, other CAT software, scopist, one file per microphone, archive, smallest file), each with the reason for its format. A preset sets the channel mode and format, never processing. Archive also keeps each recording's own sample rate.
- **Same as source** sample rate for WAV and FLAC, and 16- or 24-bit WAV.
- **Compare with original**: switch between a converted file and its source at the same position.

### Signal cleanup (local, non-learned)

- **Scan** measures channel loudness, peaks, clipping, balance and sample rate. Loudness, peaks and clipping come from the first 3 minutes of each file.
- **Scan suggests, you decide**: suggested fixes are marked Recommended and nothing changes until you apply them.
- **Auto-level** balances per-channel loudness from a bounded representative sample.
- **De-clip** distorted peaks, apply a high-pass filter, normalize, trim leading silence, or add fades.
- **Live progress** with a Cancel button. Analysis and sidecar operations use bounded samples, timeouts and cancellation paths.

### Player and proofing

- **Three panes**: playlist and bookmarks on the left, the transcript in the centre, and Now Playing with the waveform, listening mix and flags on the right. Resize or hide the side panes.
- **Proof a transcript against this recording**: open an existing SRT, WebVTT or timestamped text transcript (for example an ASCII export from your CAT software). The line at the playhead is highlighted and followed; click a line or press Enter to play from it. Adjust the sync if the transcript is ahead or behind, enter the recording's start time for time-of-day stamps, and press F to flag a line for review with a reason and a note. Press Ctrl+F (Cmd+F on a Mac) to find text, a speaker, or a page and line. Flags export as CSV or text. DepoAudio does not edit transcripts; make corrections in your CAT software.
- Color-coded tracks, **0.5× to 2× speed in steps of 0.05**, **A-B loop**, editable **bookmarks** and full keyboard transport.
- **Pick up where you left off**: the playlist, the selected recording and your place in it come back, paused, the next time you open DepoAudio.

### Listening tools

<p align="center">
  <img src="docs/readme/channels.png" alt="One recording, every microphone. A drawing of four stacked channels labelled Judge, Witness, Counsel A and Counsel B. The sample is fictional." width="100%">
</p>

- **Backstep**: go back 1, 2, 3 or 5 seconds when you resume (Off until you choose).
- **Volume** control, saved like playback speed.
- **Separate channels**: a strip per microphone with Mute, Solo, 0 to 200% volume and a name you can type. These change what you hear only, never the converted files.
- **Playback keys** (off by default): control the Player from chosen keys while you type in CAT software or a word processor, with Hold to play for press-and-hold pedals that send keys.

### Safety for legal audio

- **An export record beside every output** (`<output>.depoaudio.json`): source and output names (never folders), SHA-256 of both, the app version, the exact FFmpeg filters and encoder settings, the converted audio track and the recording start time when there is one. Schema: [`docs/export-manifest.schema.json`](docs/export-manifest.schema.json).
- **The audio stays in place**: no added delay. Trim stops at the first sample above the threshold and the export record says how many samples it removed. Keep Original refuses MP3, M4A or Opus that would lose channels, and every step names the first audio track. A conversion that would move or drop audio is refused with a message.
- **The original is never changed.** Temporary copies go in a private per-run work folder that is cleared at every launch.
- **Your data**: Settings shows where DepoAudio keeps its data, and lets you back up, restore or clear all of it. DepoAudio does not encrypt local data itself, so keep full-disk encryption on ([`docs/LOCAL-DATA.md`](docs/LOCAL-DATA.md)).
- **Copy diagnostics** copies the app version, operating system, processor type and FFmpeg version only. Error messages, file names and folder paths are never included.

### Library and detection

- **Case library**: auto-filed by case, with search, archive, inline play and re-export.
- **Court-software detection**: Case CATalyst, FTR Gold, Eclipse, DigitalCAT, CourtSmart.
- **Import jobs** straight from detected directories.

### General

- **Dark and light** themes (system-aware), with your system's own interface font and the bundled Source Serif 4, Inter and Fragment Mono typefaces. No font is fetched from the network.
- **Updates**: v1.0.2 cannot update itself, so install the newest version by downloading it. From v1.2.0 on, DepoAudio checks for a newer version when it opens, and you choose when to install it. Every version can also be downloaded from GitHub Releases. DepoAudio installs an update itself only from a release that carries a verified update signature.

## Supported formats

Status words: **Available** (in this release), **Preview** (works, but tested with synthetic samples only; check the output before relying on it), **Planned** (not in this release).

| Format                                         | Vendor                     | Status       |
| ---------------------------------------------- | -------------------------- | ------------ |
| **SGMCA** (single session)                     | Stenograph · Case CATalyst | Available    |
| **SGMCA** multi-session reading, SGMCA output  | Stenograph · Case CATalyst | Preview      |
| **FTR / TRM / TLL**                            | For The Record             | Preview      |
| **BWF**                                        | CourtSmart · Various       | Available    |
| **DigitalCAT / SoundSync (.dm)**               | Stenovations               | Preview      |
| **DCR**                                        | Liberty / BIS Digital      | Preview      |
| **WAV, MP3, FLAC, M4A, OGG, Opus, WMA, AIF**   | Standard                   | Available    |
| **Video (MP4, MOV, MKV, AVI, WebM, M4V, 3GP)** | Audio track extracted      | Available    |
| **Video (MPG, VOB, TS, MTS, M2TS, WMV, ASF)**  | Audio track extracted      | Preview      |
| **Learned-model (AI) cleanup and analysis**    | None                       | Planned (v2) |

**Closed formats: export to WAV first.** DepoAudio recognizes these files but does not open them. When you add one, it names the software to export it with.

| Format                      | Vendor              | What to do                                                                                                |
| --------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------- |
| **AES (Eclipse AudioSync)** | Eclipse CAT         | Encrypted: in Eclipse, File → Export Audio → WAV                                                          |
| **DS2 (DSS Pro)**           | OM System / Olympus | Export to WAV in ODMS (with its password if encrypted)                                                    |
| **ARF / WRF**               | Cisco Webex         | ARF to MP4 with the Webex Recording Converter, WRF to WMV with the Webex WRF2WMV Converter (Windows only) |
| **MSV / DVF**               | Sony IC recorder    | Convert to WAV with Sony Digital Voice Editor (no longer offered for download)                            |

The MPG, VOB, TS, MTS, M2TS, WMV and ASF rows are smoke-tested at each release with synthetic
files carrying MP2, AC-3 or WMAv2 audio. No real deposition recording in these containers has been
tried yet.

**FTR (Preview).** FTR recordings are read as the owner's interoperability notes describe them:
one AAC stream per microphone (format tag 0x4180) or stereo streams of two microphones (0x8180),
split by DepoAudio when FFmpeg's native FTR decoder cannot take the file as it is. FTR AAC without
either flag is refused, as FTR's own player refuses it. The recording's start (its TLOC, TUTC or
FILE time) goes into WAV outputs' BWF start time. The user name and free-text chunks are never
copied, only noted as present. This has been checked with synthetic files and with one sample made
by the owner's rebuild tool (`scripts/fixtures/trm/vendor-notes-samples/`), not with a recording
made by FTR.

**SGMCA (multi-session and output in Preview).** An SGMCA (Direct Audio) file can hold several
recording sessions. DepoAudio reads every one and joins them in order (the gaps between them are
not kept), and SGMCA files it writes carry the Direct Audio file and segment headers with each
session's start time. That layout comes from owner-supplied interoperability notes and has not yet
been confirmed against a file CATalyst wrote, nor has CATalyst been shown to open a file DepoAudio
wrote. See [`docs/SGMCA.md`](docs/SGMCA.md).

**DCR (Preview).** DCR support reads Liberty / BIS Digital recordings and has been tested with
synthetic files only, including two synthetic tones the owner made with a rebuild tool. The layout
it reads comes from owner-supplied interoperability notes and has not been confirmed against a
recording made by the vendor's software (see [`docs/DCR.md`](docs/DCR.md)). Redactions marked in
the recording are applied: skipped segments are left out and blacked-out ones are silent.
Password-protected sections are silent in the output, with a warning before export. The
recording's checksums are checked and the result is shown. Speex audio, other unknown codecs and
recordings whose layout DepoAudio cannot follow are refused with a message; export those to WAV in
the software that recorded them. A `.dcr` without the Liberty / BIS Digital signature gets export
guidance, and a camera raw image named `.dcr` is called out as an image.

**DigitalCAT / SoundSync `.dm` (Preview).** DepoAudio reads the audio inside into a temporary WAV
for FFmpeg, skips blocks that were recorded over, keeps the audio in file order and stops at a
short block, where the notes say SoundSync's player stops. Anything left out is reported. A `.bmf`
marker file beside it is counted in the export record, without its text. It has been tested with
synthetic files only, built from owner-supplied notes on the layout
([`docs/formats/dm.md`](docs/formats/dm.md)) that have not yet been checked against a file
SoundSync recorded.

## Learned-model boundary

There is no AI or learned-model processing in v1.2; local AI is Planned for v2. The history of
the withdrawn `models-v1` release, which v1.0.2 used, is in
[`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md#historical-model-inventory-and-non-distribution-boundary).

## Stack

- **[Tauri 2](https://v2.tauri.app)** desktop shell with a **[Rust](https://www.rust-lang.org)** backend in `src-tauri/` (Rust 1.90+).
- **[React 19](https://react.dev)** frontend built with **[Vite](https://vite.dev)**.
- **[FFmpeg and FFprobe](https://ffmpeg.org)** bundled as sidecars, with the native `ftr` decoder.
- **[Vitest](https://vitest.dev)**, ESLint and Prettier for the frontend, `cargo test`, clippy and [cargo-deny](https://github.com/EmbarkStudios/cargo-deny) for Rust.
- Bundled **Source Serif 4**, **Inter** and **Fragment Mono** fonts in `public/`, and design tokens in `design/tokens.json`.

See [`PARITY.md`](PARITY.md) for the full capability and contract inventory that the
characterization tests pin.

## Development

### Prerequisites

| Tool                                                   | Version                                                     | Where it is set                                                |
| ------------------------------------------------------ | ----------------------------------------------------------- | -------------------------------------------------------------- |
| [Rust](https://rustup.rs/)                             | 1.90+                                                       | `rust-version` in `src-tauri/Cargo.toml`                       |
| [Node.js](https://nodejs.org/)                         | 22.12+                                                      | `engines` in `package.json`                                    |
| [Tauri CLI](https://v2.tauri.app/start/prerequisites/) | 2 (`cargo install tauri-cli`)                               | `@tauri-apps/cli` in `package.json`                            |
| Visual Studio 2022 Build Tools (Windows builds only)   | **Desktop development with C++** workload and a Windows SDK | Rust's MSVC target needs their `link.exe` and import libraries |
| FFmpeg and FFprobe                                     | Sidecars with the native `ftr` decoder                      | [FFmpeg sidecars](#ffmpeg-sidecars) below                      |

### FFmpeg sidecars

Place FFmpeg/FFprobe binaries in `src-tauri/binaries/` with target-triple names (not committed):

| Platform    | Files                                                                     |
| ----------- | ------------------------------------------------------------------------- |
| macOS ARM   | `ffmpeg-aarch64-apple-darwin`, `ffprobe-aarch64-apple-darwin`             |
| macOS Intel | `ffmpeg-x86_64-apple-darwin`, `ffprobe-x86_64-apple-darwin`               |
| Windows x64 | `ffmpeg-x86_64-pc-windows-msvc.exe`, `ffprobe-x86_64-pc-windows-msvc.exe` |

For local development, `scripts/setup-dev.sh` can stage system FFmpeg binaries; confirm the staged
build exposes the native `ftr` decoder. Release sidecars are created only by the reviewed,
hash-pinned release workflow.

### Run and build

1. Install the JavaScript dependencies:
   ```bash
   npm ci
   ```
2. Stage FFmpeg sidecars for your platform (macOS or Linux; place them by hand on Windows, see the table above):
   ```bash
   bash scripts/setup-dev.sh
   ```
3. Run the app in development:
   ```bash
   npm run tauri dev
   ```
4. Run the tests, or every quality gate below in CI order:
   ```bash
   npm test
   npm run ci:local
   ```
5. Package installers:
   ```bash
   npm run tauri build
   ```

## Commands

| Command                                                    | Action                                                                                                   |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                   | Install the lockfile-pinned JavaScript dependencies                                                      |
| `bash scripts/setup-dev.sh`                                | Stage system FFmpeg binaries as sidecars (macOS or Linux)                                                |
| `npm run tauri dev`                                        | Run the app in development                                                                               |
| `npm run tauri build`                                      | Package installers                                                                                       |
| `npm test`                                                 | Run the Vitest suite                                                                                     |
| `npm run ci:local`                                         | Every quality gate in CI order, with a JSON evidence file in `.ci-evidence/`                             |
| `npm run release:check`                                    | Release contract, model-distribution, fixture, notices and release-script self-tests                     |
| `npm run lint` / `npm run format:check`                    | ESLint on `src/`, `scripts/` and the root config files, failing on any warning; Prettier check on `src/` |
| `npm run build`                                            | Vite build of the desktop frontend                                                                       |
| `npm run size:check`                                       | Deterministic size check of the emitted frontend                                                         |
| `npm run tokens`                                           | Build `design/tokens.json` into CSS                                                                      |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml` | Rust tests                                                                                               |

## Quality gates

`npm run ci:local` runs every check below in CI order, stops on the first failure, and writes a
JSON evidence file to `.ci-evidence/`. It needs `cargo-deny`, `gitleaks`, the Tauri system
libraries, and an `ffmpeg`/`ffprobe` on `PATH` (it stages them as temporary sidecars and removes
them afterwards). A missing `gitleaks` fails the run at the start; set `CI_LOCAL_SKIP_GITLEAKS=1`
to skip the secret scan instead (for example where it can't be installed), and the evidence file
records it as skipped. For the Rust licence report it uses a `cargo-about` 0.9.2 already on
`PATH`, or on Linux x86_64 fetches CI's pinned release binary and checks its size and SHA-256
before running it. Other hosts need `cargo install --locked cargo-about --version 0.9.2` first. At
the end it lists the checks only hosted CI runs: the macOS and Windows compiles and CodeQL.
The individual commands are:

```bash
npm run release:check
npm run lint
npm run format:check
npm test
npm run build
npm run size:check
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo deny --manifest-path src-tauri/Cargo.toml --locked --all-features check bans licenses sources
cargo fetch --locked --manifest-path src-tauri/Cargo.toml
CARGO_NET_OFFLINE=true cargo about generate --config about.toml --manifest-path src-tauri/Cargo.toml --locked --offline --fail --output-file <file> scripts/third-party-licenses.hbs   # then normalized and compared with the committed report
gitleaks git --no-banner --redact --exit-code 1 --log-opts=--all .   # ci:local skips it only with CI_LOCAL_SKIP_GITLEAKS=1
```

The deterministic size check protects the emitted desktop frontend from accidental JavaScript or
CSS growth. Rust license, source and dependency policy lives in [`deny.toml`](deny.toml). Native
binaries and installer payloads require the separate evidence ledger in
[`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md); a green Cargo check is not redistribution
clearance for those artifacts. The release check also proves that the compiled application graph
of the version being released, packaged resources, active setup paths and user interface contain
no learned-model distribution or execution path. The proposed packaged-app automation remains
deferred until its dependency graph passes the documented gate in
[`docs/PACKAGED-APP-TESTING.md`](docs/PACKAGED-APP-TESTING.md).

Hosted CI also runs weekly on `main`, so an expiring exception or a new advisory turns it red
without a push. GitHub turns off scheduled workflows on a public repository after 60 days with no
repository activity, and nothing here notices when that happens. Until the platform alerting
follow-up checks that the CI workflow is still enabled, the release owner should confirm it on the
Actions page (or with `gh workflow list --all`, where its state then reads `disabled_inactivity`)
and re-enable it after a quiet spell. `npm run ci:local` gives the same result at any time.

## CI and runners

| Workflow                                                          | Starts on                                                             | What it checks or does                                                                                                                                    | Runner                                                                                                                                                                                                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [CI](.github/workflows/ci.yml)                                    | Pull requests, push to `main`, weekly                                 | Frontend lint, tokens, tests and build; gitleaks secret scan; Rust dependency policy and licence report; Rust clippy and tests; macOS and Windows compile | `[self-hosted, Linux, X64]`, plus `[self-hosted, macOS, ARM64, tartelet]` (the Tartelet VM on Jarvis) and `[self-hosted, Windows, X64]` for the compile jobs                                                                   |
| [CodeQL Advanced](.github/workflows/codeql.yml)                   | Pull requests and pushes to `main`, weekly                            | Code scanning                                                                                                                                             | `[self-hosted, Linux, X64]`                                                                                                                                                                                                    |
| [Windows FFmpeg](.github/workflows/ffmpeg-windows.yml)            | Pull requests that change the Windows FFmpeg build; called by Release | Builds the Windows FFmpeg sidecars and checks them on Windows                                                                                             | `[self-hosted, Linux, X64]`, then `[self-hosted, Windows, X64]`                                                                                                                                                                |
| [Release](.github/workflows/release.yml)                          | Manual                                                                | Private draft, dependency evidence, universal macOS `.dmg` and Windows installers; never publishes                                                        | `[self-hosted, Linux, X64]`, `[self-hosted, macOS, ARM64, tartelet]` (the Tartelet VM on Jarvis), and Windows `[self-hosted, Windows, X64]` by default (or GitHub-hosted `windows-latest` with `windows_runner=github-hosted`) |
| [Publish approved release](.github/workflows/publish-release.yml) | Manual                                                                | Inspects, then publishes a gated draft from the protected `release-publication` environment                                                               | `[self-hosted, Linux, X64]`                                                                                                                                                                                                    |
| [Delete draft release](.github/workflows/delete-draft.yml)        | Manual                                                                | Deletes an abandoned draft release, never a published one                                                                                                 | `[self-hosted, Linux, X64]`                                                                                                                                                                                                    |

## Releasing

After the intended release commit is merged to `main`, dispatch the release workflow with a tag matching `version` in `src-tauri/tauri.conf.json`:

```bash
gh workflow run release.yml --ref main -f tag=vX.Y.Z -f windows_runner=self-hosted
```

GitHub Actions verifies the private-candidate contract and creates one commit-bound **private
draft** before building. A retry may reuse that draft only when it is still empty, bound to the
exact same commit, and retains the canonical name, changelog notes and prerelease state. Stale,
populated, altered or duplicate same-tag drafts fail closed for manual reconciliation. The
workflow regenerates commit-bound dependency evidence, builds a **universal macOS** `.dmg` and both
**Windows** installers, tests the extracted downloadable containers, and routes every installer and
evidence upload through a helper that rechecks the exact draft ID, tag, source commit, private
state and asset-name uniqueness. The Tauri action runs in build-only mode with no release ID, tag
or GitHub token, so it cannot replace release assets. Signing, notarization and updater signatures
are enabled independently only when their complete credential sets are present.

> **The build workflow never publishes.** Its last job requires the exact MSI, NSIS EXE, DMG, versioned universal app archive, inventories, source evidence, notices, SBOMs and toolchain record to remain on the same private draft. GitHub requires release-level token access even to read that draft, so that job's inline audit receives `contents: write`; the release contract rejects upload, edit, delete and publish commands in that job. It rejects `latest.json`; signed updater metadata belongs to a separate publication-approval step after exact-asset installation tests. Do not use GitHub's manual Publish button while any entry in the release gate (`docs/V<version>-RELEASE-GATE.json`, currently [`docs/V1.2.1-RELEASE-GATE.json`](docs/V1.2.1-RELEASE-GATE.json)) is open.

### Release signing configuration (one-time)

Without platform-signing credentials, private candidates contain an ad-hoc-signed macOS app and
unsigned Windows installers. Without a verified updater keypair, the release overlay omits the
updater endpoint and generates no updater signatures. Neither state is publication approval;
record and accept the exact artifact state through the release gate. Local and development builds
intentionally contain no updater key or endpoint.

1. **Generate a keypair.** Keep the private key safe, because losing it means you can't ship updates:
   ```bash
   npx tauri signer generate -w ~/.tauri/depoaudio.key
   ```
2. **Add updater secrets**: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if set, and `TAURI_UPDATER_PUBLIC_KEY`. The workflow injects the public key and canonical DepoStack update endpoint into release builds only.
3. **Add macOS secrets**: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and `APPLE_TEAM_ID`.
4. **Add Windows secrets**: `WINDOWS_CERTIFICATE` (the PFX encoded as base64), `WINDOWS_CERTIFICATE_PASSWORD`, and `WINDOWS_CERTIFICATE_THUMBPRINT`.

If a key is lost or may be compromised, follow [`docs/RUNBOOK-SIGNING-KEYS.md`](docs/RUNBOOK-SIGNING-KEYS.md). To pull or replace a published release, follow [`docs/RUNBOOK-BAD-RELEASE.md`](docs/RUNBOOK-BAD-RELEASE.md).

The private-candidate workflow scopes signing credentials to packaging, removes the imported
Windows private key before executing candidate binaries, and uploads generated signatures through
the verified draft helper. It deliberately does not generate or publish `latest.json`, and it never
publishes the draft. The manual [`publish-release.yml`](.github/workflows/publish-release.yml)
workflow first supports a read-only manifest inspection, then permits publication only from a
protected `release-publication` environment after the committed gate binds the exact draft,
assets, source and approval commits, updater decision, and current UTC release date. It never
rebuilds, deletes or replaces an installer, and it never creates or moves a tag.

One person can complete a release. Instead of a second reviewer, the workflow requires three
things: a wait timer of at least 24 hours on `release-publication` that administrators cannot
bypass (deploying only from `main`); an active tag ruleset that restricts creating, moving and
deleting `v*` tags; and a signed annotated release tag at the exact source commit that GitHub
reports as verified and whose tagger is the release owner email recorded in the gate. Those are
dashboard settings the release owner makes by hand. The workflow reads them back and fails before
any release write. Who is on the tag ruleset's bypass list is the one setting the workflow cannot
fully check. Follow the exact
[candidate-to-publication runbook](docs/V1.2.1-RELEASE-CANDIDATE.md#exact-candidate-to-publication-sequence).

## Docs

- **Using DepoAudio:** [Changelog](CHANGELOG.md), [your local data](docs/LOCAL-DATA.md), [export record schema](docs/export-manifest.schema.json)
- **Court formats:** [SGMCA](docs/SGMCA.md), [DCR](docs/DCR.md), [DigitalCAT / SoundSync `.dm`](docs/formats/dm.md)
- **How it is built:** [capability and contract inventory](PARITY.md), [glossary](GLOSSARY.md), [decisions](DECISIONS.md), [packaged-app testing](docs/PACKAGED-APP-TESTING.md)
- **Releasing:** [v1.2.1 release candidate](docs/V1.2.1-RELEASE-CANDIDATE.md), [release gate](docs/V1.2.1-RELEASE-GATE.json), [signing keys runbook](docs/RUNBOOK-SIGNING-KEYS.md), [bad release runbook](docs/RUNBOOK-BAD-RELEASE.md)
- **Policy:** [security](SECURITY.md), [third-party licenses](THIRD_PARTY_LICENSES.md), [license](LICENSE)

## Project map

```text
src/                     # React 19 frontend
├── components/
│   ├── Convert/ Player/ Library/ common/ ui/
│   └── Merge/           # Merge tab: sync and merge two to four recordings
├── hooks/               # useTheme, usePreferences + PreferencesContext, useConversion,
│                        # useFileDrop, usePlaybackKeys, useUpdater
├── lib/                 # player, proofing, waveform, local-data helpers
└── App.jsx              # app shell: sidebar nav (Convert · Player · Library · Merge) and Settings
src-tauri/               # Rust backend (Tauri 2)
├── src/
│   ├── main.rs lib.rs   # entry point; app setup and Tauri command registration
│   ├── analysis.rs      # bounded non-learned Scan observations
│   ├── dm.rs bmf.rs     # DigitalCAT / SoundSync .dm reader, .bmf marker counts (Preview)
│   ├── dcr.rs           # Liberty / BIS Digital .dcr reader (Preview)
│   ├── trm.rs           # FTR layout reader and channel splitter (Preview)
│   ├── sgmca.rs         # SGMCA Direct Audio reader and writer
│   ├── workdir.rs       # private per-run work folder for temporary audio
│   ├── conversion.rs    # validated local FFmpeg conversion pipeline
│   ├── ffmpeg.rs        # sidecar + filter chain
│   ├── waveform.rs      # waveform peaks for Player and Compare, decoded and cached per file
│   ├── merge.rs merge_engine.rs   # Merge
│   ├── manifest.rs      # <output>.depoaudio.json export record
│   ├── models.rs        # deletion-only cleanup of model files left by v1.0.2
│   ├── catdetect.rs     # court-software detection
│   ├── safety.rs helpers.rs
│   ├── localdata.rs     # Your data: storage list, zip backup/import, clear all
│   ├── clock.rs         # timestamps in records, backups and libraries (UTC; SGMCA start is local)
│   └── commands.rs types.rs persistence.rs
├── binaries/            # FFmpeg/FFprobe sidecars (not committed)
└── resources/third-party/  # deterministic bundled dependency notices
docs/                    # format notes, local-data guide, runbooks, release candidate and gate records
scripts/                 # dev setup, FFmpeg builds, release checks, notices, packaged-app smoke tests
design/                  # design tokens (tokens.json), built into CSS by `npm run tokens`
public/                  # bundled Source Serif 4, Inter and Fragment Mono fonts with their licences
config/                  # shared Vite path aliases
.github/workflows/       # CI and release builds
```

## License

[MIT](LICENSE) © Andrew Mayes

---

> Recordings stay local. DepoAudio never changes the original file, and it does not encrypt its own
> data, so keep full-disk encryption on for any machine that holds case audio
> ([`docs/LOCAL-DATA.md`](docs/LOCAL-DATA.md)).
