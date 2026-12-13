# Coding standards

Judgement calls for review: things no automated check can decide. Mechanical rules belong in a check (ESLint,
Clippy, `npm run release:check`, a test, the CI jobs), not here. `/code-review` and human reviewers apply every rule
below to each pull request. `docs/retro.md` has the history behind each one.

## Audio stays where it was

A change to conversion, merge or a reader keeps every output sample at the same time as in the source, at the same
length, unless the person chose an option that changes it. When an option does change timing or content (trim, fade,
a filled gap, a redaction), the export record says what changed and by how much. A new filter, mode or format is
added to the in-place tests in `src-tauri/src/conversion.rs` (for example
`every_processing_option_builds_a_chain_that_keeps_the_audio_in_place`). #217 found a limiter delay, a trim that cut real
sound and a pan that flipped polarity, and #216 found sessions moved and gaps closed up, all while the record said
nothing.

## Presets and modes leave processing settings alone

A preset sets only the channel mode, the format and the MP3 bitrate (#220). A mode that cannot use a setting, such as
Keep Original with Balance Microphone Levels, ignores it without clearing it, so the setting is still there when the
person switches back. Check every caller that builds a job, not only the screen that shows the toggle. #269 fixed a
regression of this found in the 1.2.0 review.

## Sibling controls share their guards

When two controls can do the same kind of damage, such as reloading the app or dropping the conversion queue, they
are disabled or confirmed under the same conditions. A failure to read storage is reported as a failure, never as
zero items. On #199, Clear all was disabled during a conversion but Import was not, and that review finding is still
open.

## One list, owned by Rust

When the frontend needs a list the Rust side already owns (formats, extensions, statuses, merge formats), it reads a
JSON mirror under `src/` that a Rust test compares with the Rust list, as `src/formatCatalogue.json` and
`src/mergeFormats.json` do. A second hand-written list in JavaScript drifts: #276 found the Supported formats table
showing legacy video with the wrong status and missing two extensions the app opens.

## FFmpeg-backed tests

A test that runs FFmpeg derives the expected sample count, length or level from the source by decoding it. A
constant such as "2 seconds at 48 kHz" breaks across versions: CI's FFmpeg, a session's FFmpeg and the bundled
release FFmpeg differ, and so do their Opus padding and encoder defaults. Runs 44866302625, 45081060341 and
45490007563 failed on CI only for this reason, and #200 and #216 each needed a follow-up commit.
