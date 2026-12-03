# Glossary

Words we use for DepoAudio, and the words we avoid.

**DepoAudio**: the free desktop app for converting, improving, reviewing and organizing court recordings. A brand of its own, not shown as part of DepoStack.
_Avoid_: DepoStack Audio, Audio by DepoStack

**Recording**: one audio file or court-format set (SGMCA, FTR `.trm`, CourtSmart BWF) the person opens.
_Avoid_: job, upload

**Convert**: turn a recording into another format (WAV, MP3, FLAC, Opus, M4A, SGMCA Direct Audio), on the device.
_Avoid_: export (on its own), process

**Improve**: the local, non-learned level and cleanup controls (channel leveling, clipped peaks, high-pass, normalize, silence trim, fades).
_Avoid_: enhance, AI cleanup

**Case library**: where converted recordings are auto-filed by case on the device.
_Avoid_: cloud library, account library

**On the device**: work that happens on the person's computer with nothing uploaded. Today that is everything DepoAudio does with recordings.
_Avoid_: offline (update checks may still use the network)

**Send** (later, not built): a future, signed-in step that uploads one recording to Transcript or Video only when the person presses it. Waits until DepoStack is closer to production.

## Recordings and formats

<!-- Backfilled 2026-12-03 from terms already in use in the code, UI and README. -->

**Court format**: a recording format written by court-reporting or courtroom software (SGMCA, FTR, DCR, `.dm`, CourtSmart BWF), as opposed to a standard audio or video format.
_Avoid_: proprietary format (on its own), legacy format

**Session**: one continuous stretch of recording inside a **Recording**, between a start and a stop. An SGMCA file or an FTR set can hold several.
_Avoid_: segment, take

**Channel**: one microphone's track within a **Recording**.
_Avoid_: mic (in UI text), stream

**Sealed section**: part of a DCR **Recording** that its software marks as not to be heard. DepoAudio plays and writes it as silence.
_Avoid_: hidden part, locked audio

**Redaction**: a range a DCR **Recording** marks to be removed or muted. DepoAudio applies it on every output.
_Avoid_: censor, edit

**Closed format**: a court format DepoAudio recognizes but does not open; the person exports it to WAV in the recording software first.
_Avoid_: unsupported format

**Available**, **Preview**, **Planned**: the three support statuses for a format or feature. Available works in this release; Preview works but has been tested with synthetic samples only; Planned is not in this release.
_Avoid_: beta, experimental, coming soon

## Convert

**Scan**: the bounded, cancellable look at each added **Recording** that measures channel loudness, peaks, clipping, balance and sample rate.
_Avoid_: analyze (in UI text), detect

**Recommended**: the mark on a fix that **Scan** suggests. Nothing changes until the person applies it.
_Avoid_: auto-fix, suggested setting

**Signal repair**: the group of **Improve** controls that repair the signal itself (for example **De-clip**), shown under Audio processing.
_Avoid_: restoration, enhancement

**De-clip**: the **Improve** control that rebuilds clipped peaks.
_Avoid_: unclip, clipping fix

**Leading trim**: removal of silence before the first sample above a threshold at the start of a converted file; the **Export record** says how many samples it removed.
_Avoid_: auto-trim, silence removal (on its own)

**Output mode**: how a conversion lays out channels: mix to stereo, keep original channels, or split one file per **Channel**.
_Avoid_: channel layout (in UI text), routing

**Preset**: a saved choice of **Output mode** and format. A preset never changes **Improve** settings.
_Avoid_: profile, template

**Export record**: the `<output>.depoaudio.json` file written beside every converted file, recording what was converted, how, and the checksums of source and output.
_Avoid_: manifest (in user-facing text), log, receipt

**Court software detection**: the search of the device for installed court-reporting software and its job folders, so recordings can be found.
_Avoid_: scan (that word belongs to **Scan**)

## Player

**Player**: the screen for listening to a **Recording** and proofing a transcript against it.
_Avoid_: viewer, review tab

**Proof**: follow an existing transcript against the audio, line by line, to check it. DepoAudio never writes or edits the transcript.
_Avoid_: transcribe, edit transcript

**Flag**: a transcript line the person marks for review while proofing. Flags are listed under Flags for review and can be exported.
_Avoid_: issue, comment, note

**Bookmark**: a saved position in the audio of a **Recording**, independent of any transcript.
_Avoid_: marker (that word belongs to `.bmf` markers), flag

**Backstep**: how far the **Player** rewinds when playback resumes (Off, 1, 2, 3 or 5 seconds).
_Avoid_: rewind, replay

**Listening mix**: the per-**Channel** solo, mute and volume settings the **Player** uses for playback only; it never changes a file.
_Avoid_: mixer, channel mixer (in UI text)

**Playback keys**: chosen keys that control the **Player** while another app (CAT software, a word processor) has focus.
_Avoid_: hotkeys, shortcuts

**Hold to play**: the **Playback keys** mode where audio plays only while a key or foot pedal is held down.
_Avoid_: push to talk, pedal mode

**Compare with original**: switching between a converted file and its source **Recording** at the same position.
_Avoid_: A/B (on its own), diff

## Merge

**Merge**: combining two to four recordings of the same proceeding into one file, after syncing them.
_Avoid_: join, concatenate, combine

**Loudest source**: the **Merge** method that keeps, every half second, whichever source is loudest.
_Avoid_: best quality, auto-select

## Your data

**Your data**: everything DepoAudio keeps on the device (settings, the **Case library**, opened transcripts with their **Flags**, **Bookmarks**), shown in Settings with back up, restore and clear all.
_Avoid_: account data, profile, cache

## Release

**Release gate**: the machine-readable go/no-go list a version must close before it is published.
_Avoid_: checklist, sign-off

**Private candidate**: the private draft release a version's build produces; it is inspected, but nothing is public until it is published.
_Avoid_: beta, pre-release, RC
