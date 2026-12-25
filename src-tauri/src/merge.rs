use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use tauri::AppHandle;

use crate::ffmpeg::{probe_channels_cancellable, probe_duration_cancellable, sidecar_output_cancellable};
use crate::helpers::{ffmpeg_bin_name, AudioFeed};
use crate::manifest::{self, MergeManifest, MergeProcessingRecord, MergeSourceRecord, OutputRecord};
use crate::merge_engine::{self, AlignedSource, MergeStrategy, SampleReader, MAX_MERGE_DURATION_SECS};
use crate::safety::TempFile;

const MAX_MERGE_SOURCES: usize = 4;
/// The output formats a merge writes. The Merge screen offers exactly the
/// formats in `src/mergeFormats.json`; a test keeps the two lists equal.
const MERGE_FORMATS: &[&str] = &["wav", "mp3", "flac", "opus", "m4a"];
const MAX_MERGE_SOURCE_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_MERGE_TOTAL_SOURCE_BYTES: u64 = 4 * 1024 * 1024 * 1024;
/// The merge itself decodes and mixes at this rate; the output rate is the
/// encoder's job.
const MERGE_SAMPLE_RATE: u32 = 48_000;
const SYNC_SAMPLE_RATE: u32 = 8_000;
const SYNC_DECODE_SECS: u32 = 75;
const MERGE_DECODE_TIMEOUT_SECS: u64 = 20 * 60;
const MERGE_ENCODE_TIMEOUT_SECS: u64 = 20 * 60;

/// Returned when a merge or sync detection stops because it was cancelled.
pub(crate) const MERGE_CANCELLED_MESSAGE: &str = "Merge cancelled";

/// Cancel flag for one merge or sync detection. Clones share the flag: the
/// command that starts a merge keeps one, and a cancel command sets it. Every
/// step checks it, the source copies stop between 64 KiB chunks, and a
/// running FFmpeg or ffprobe is killed within about a second.
#[derive(Clone, Debug, Default)]
pub(crate) struct MergeCancel(Arc<AtomicBool>);

impl MergeCancel {
    pub(crate) fn cancel(&self) {
        self.0.store(true, Ordering::Relaxed);
    }

    pub(crate) fn is_cancelled(&self) -> bool {
        self.0.load(Ordering::Relaxed)
    }

    fn check(&self) -> Result<(), String> {
        if self.is_cancelled() {
            Err(MERGE_CANCELLED_MESSAGE.into())
        } else {
            Ok(())
        }
    }

    /// The predicate the FFmpeg runners and the feed preparation take.
    fn predicate(&self) -> Arc<dyn Fn() -> bool + Send + Sync> {
        let flag = self.0.clone();
        Arc::new(move || flag.load(Ordering::Relaxed))
    }
}

/// Returned when a second merge or sync detection starts while one runs.
pub(crate) const MERGE_BUSY_MESSAGE: &str = "A merge is already running. Wait for it to finish or cancel it.";

/// The one merge or sync detection that may run at a time, holding its
/// cancel flag so `merge_cancel_cmd` can reach it.
#[derive(Debug, Default)]
pub(crate) struct MergeSlot(std::sync::Mutex<Option<MergeCancel>>);

/// A running merge's claim on the slot; dropping it frees the slot.
pub(crate) struct MergeRun<'a> {
    slot: &'a MergeSlot,
    pub(crate) cancel: MergeCancel,
}

impl MergeSlot {
    pub(crate) fn start(&self) -> Result<MergeRun<'_>, String> {
        let mut current = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if current.is_some() {
            return Err(MERGE_BUSY_MESSAGE.into());
        }
        let cancel = MergeCancel::default();
        *current = Some(cancel.clone());
        Ok(MergeRun { slot: self, cancel })
    }

    /// Cancel the running merge or sync detection. False when none runs.
    pub(crate) fn cancel(&self) -> bool {
        let current = self.0.lock().unwrap_or_else(|e| e.into_inner());
        match current.as_ref() {
            Some(cancel) => {
                cancel.cancel();
                true
            }
            None => false,
        }
    }
}

impl Drop for MergeRun<'_> {
    fn drop(&mut self) {
        *self.slot.0.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

/// Where a merge has got to, for the `merge:progress` event: the stage and
/// the whole job's percentage.
#[derive(Debug, serde::Serialize, Clone, Copy, PartialEq, Eq)]
pub(crate) struct MergeProgress {
    pub(crate) stage: &'static str,
    pub(crate) percent: u8,
}

/// Receives progress; called from the async task and the blocking worker.
pub(crate) type ProgressFn = Arc<dyn Fn(MergeProgress) + Send + Sync>;

/// Each stage's share of the bar: it starts at the first percentage and
/// ends where the next begins. Merging is most of the work.
const STAGE_PREPARING: (&str, u8) = ("preparing", 0);
const STAGE_MATCHING: (&str, u8) = ("matching", 5);
const STAGE_DECODING: (&str, u8) = ("decoding", 15);
const STAGE_MERGING: (&str, u8) = ("merging", 35);
const STAGE_ENCODING: (&str, u8) = ("encoding", 90);

fn report(progress: &ProgressFn, (stage, percent): (&'static str, u8)) {
    progress(MergeProgress { stage, percent });
}

/// Merging progress as a share of its band, 35 to 90.
fn merging_percent(done: u64, total: u64) -> u8 {
    let span = (STAGE_ENCODING.1 - STAGE_MERGING.1) as u64;
    let within = (done.min(total) * span).checked_div(total).unwrap_or(span);
    STAGE_MERGING.1 + within as u8
}

// ── Multi-source audio merge ────────────────────────────────────────────────
//
// Combines multiple recordings of the same event into one clean output.
// Typical use: court reporter mic + backup recorder + phone-in participant.
//
// Pipeline:
//   1. Refuse, by name, a source that is redacted, sealed, paused or missing
//      a stretch, or that is over 30 minutes
//   2. Find each source's offset from the first by cross-correlation
//   3. Decode every source to a temporary 48 kHz mono WAV
//   4. Stream the aligned sources through merge_engine block by block,
//      averaging them (Mix all) or taking the loudest per 500 ms segment
//      with a 50 ms crossfade (Loudest source), into one temporary WAV
//   5. Encode that WAV to the chosen format and rate
//   6. Write the export record beside the output, naming every source

/// Configuration for a merge job.
#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MergeJob {
    /// Paths to audio files to merge.
    pub sources: Vec<String>,
    /// Output directory.
    pub out_dir: String,
    /// Output filename (without extension).
    pub out_name: String,
    /// Output format: one of `MERGE_FORMATS`.
    pub format: String,
    /// Sample rate for output.
    pub rate: String,
    /// Merge strategy: "mix_all" or "loudest" ("best_quality", the earlier
    /// name for loudest, is still accepted).
    pub strategy: String,
}

#[derive(Debug)]
struct ValidatedMergeJob {
    sources: Vec<PathBuf>,
    out_dir: PathBuf,
    out_name: String,
    format: String,
    rate: String,
    strategy: MergeStrategy,
}

fn validate_source(path: &str) -> Result<(PathBuf, u64), String> {
    if path.trim().is_empty() {
        return Err("Audio source path is empty".into());
    }
    let canonical = std::fs::canonicalize(Path::new(path)).map_err(|_| "Audio source was not found".to_string())?;
    crate::safety::check_file_safe_with_limit(&canonical, MAX_MERGE_SOURCE_BYTES)?;
    let size = std::fs::metadata(&canonical)
        .map_err(|_| "Cannot inspect audio source".to_string())?
        .len();
    Ok((canonical, size))
}

fn validate_output_name(name: &str) -> Result<String, String> {
    let name = if name.trim().is_empty() { "merged" } else { name.trim() };
    if name.len() > 128 || name.contains(['/', '\\', ':']) || name.chars().any(char::is_control) {
        return Err("Output name must be one filename of at most 128 characters".into());
    }
    let mut components = Path::new(name).components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(component)), None) if component == std::ffi::OsStr::new(name) => Ok(name.to_string()),
        _ => Err("Output name must be one filename".into()),
    }
}

fn parse_strategy(key: &str) -> Result<MergeStrategy, String> {
    match key {
        "mix_all" => Ok(MergeStrategy::MixAll),
        // `best_quality` is the name 1.1 and earlier builds sent.
        "loudest" | "best_quality" => Ok(MergeStrategy::Loudest),
        _ => Err("Unsupported merge strategy".into()),
    }
}

fn validate_merge_job(job: &MergeJob) -> Result<ValidatedMergeJob, String> {
    if !(2..=MAX_MERGE_SOURCES).contains(&job.sources.len()) {
        return Err(format!("Merge requires 2 to {MAX_MERGE_SOURCES} source files"));
    }
    if !MERGE_FORMATS.contains(&job.format.as_str()) {
        return Err("Unsupported merge output format".into());
    }
    if !matches!(job.rate.as_str(), "44100" | "48000") {
        return Err("Merge sample rate must be 44100 or 48000 Hz".into());
    }
    let strategy = parse_strategy(&job.strategy)?;

    let mut sources = Vec::with_capacity(job.sources.len());
    let mut seen = HashSet::with_capacity(job.sources.len());
    let mut total_size = 0u64;
    for source in &job.sources {
        let (canonical, size) = validate_source(source)?;
        if !seen.insert(canonical.clone()) {
            return Err("The same source file cannot be merged twice".into());
        }
        total_size = total_size
            .checked_add(size)
            .ok_or_else(|| "Combined source size is too large".to_string())?;
        if total_size > MAX_MERGE_TOTAL_SOURCE_BYTES {
            return Err("Combined merge sources exceed the 4 GB safety limit".into());
        }
        sources.push(canonical);
    }

    let out_dir = if job.out_dir.trim().is_empty() {
        sources[0]
            .parent()
            .ok_or_else(|| "Cannot determine merge output directory".to_string())?
            .to_path_buf()
    } else {
        std::fs::canonicalize(Path::new(&job.out_dir))
            .map_err(|_| "Merge output directory was not found".to_string())?
    };
    if !out_dir.is_dir() {
        return Err("Merge output path is not a directory".into());
    }

    Ok(ValidatedMergeJob {
        sources,
        out_dir,
        out_name: validate_output_name(&job.out_name)?,
        format: job.format.clone(),
        rate: job.rate.clone(),
        strategy,
    })
}

/// Read an SGMCA's layout (or a `.dm`'s blocks, or a `.dcr`, or split an
/// FTR recording's channels) once and keep its temporary feed alive for the
/// whole merge. Reusing it avoids reading every page of a potentially large
/// recording again for duration probing, sync detection, and decoding for
/// the merge.
async fn prepare_merge_source(app: &AppHandle, path: PathBuf, cancel: &MergeCancel) -> Result<AudioFeed, String> {
    cancel.check()?;
    let options = crate::ffmpeg::feed_options(app, &path).await;
    let feed = prepare_merge_feed(path, options, cancel).await?;
    // A DCR whose channels FFmpeg still has to join.
    let finished = crate::helpers::finish_prepared_feed(app, feed, &|| cancel.is_cancelled()).await;
    cancel.check()?;
    finished
}

async fn prepare_merge_feed(
    path: PathBuf,
    options: crate::helpers::FeedOptions,
    cancel: &MergeCancel,
) -> Result<AudioFeed, String> {
    cancel.check()?;
    let name = crate::helpers::basename(&path.to_string_lossy());
    let prepared = crate::helpers::prepare_audio_feed_with_options(path, options, cancel.predicate()).await;
    cancel.check()?;
    let feed = prepared?;
    check_mergeable(&name, &feed)?;
    Ok(feed)
}

/// Refuse a recording that would reveal hidden speech or drift out of place
/// when laid over another one. Merge gives each source a single offset, so
/// its audio must run without a break; and a silenced stretch is only silent
/// until a second recorder that heard the same words fills it.
fn check_mergeable(name: &str, feed: &AudioFeed) -> Result<(), String> {
    use crate::dcr::RedactionAction;
    if feed.dcr().is_some_and(|dcr| {
        dcr.sealed_atoms > 0
            || dcr
                .redactions
                .iter()
                .any(|redaction| redaction.applied && redaction.action != RedactionAction::Play)
    }) {
        return Err(format!("\"{name}\" has redacted or password-protected parts, so Merge can't use it: another recording could make that speech audible again. A converted copy has the same problem."));
    }
    let sessions = feed.sgmca().map_or(0, |info| {
        info.segments.iter().filter(|segment| segment.samples > 0).count()
    });
    if sessions > 1 {
        return Err(format!("\"{name}\" was paused and holds {sessions} recording sessions, so Merge can't line it up: everything after a pause would play at the wrong time. A converted copy has the same problem."));
    }
    if feed
        .dm_timeline()
        .is_some_and(|dm| dm.segments.len() > 1 || dm.blocks_erased > 0)
    {
        return Err(format!("\"{name}\" was paused, partly recorded over, or had its clock changed, so Merge can't line it up: later audio would play at the wrong time. A converted copy has the same problem."));
    }
    if feed
        .trm()
        .is_some_and(|route| route.info.walk_gap_bytes > 0 || route.info.mid_stream_skipped_bytes > 0)
    {
        return Err(format!("\"{name}\" has a damaged stretch of unknown length, so Merge can't line it up: later audio would play at the wrong time. A converted copy has the same problem."));
    }
    Ok(())
}

/// Result of analyzing sync between two audio files.
#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SyncResult {
    /// Detected offset in seconds (positive = source B starts later).
    pub offset_seconds: f64,
    /// Confidence of the sync detection (0.0 - 1.0).
    pub confidence: f64,
    /// Whether the recordings appear to be from the same event.
    pub is_same_event: bool,
}

/// Result of a merge operation.
#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MergeResult {
    pub output_path: String,
    pub output_name: String,
    /// The export record's file name, in the same folder as the output.
    pub record_name: String,
    pub output_size: u64,
    pub duration: f64,
    pub sources_used: usize,
    pub sync_offsets: Vec<f64>,
    pub warning: Option<String>,
}

// ── Sync detection ──────────────────────────────────────────────────────────

/// Detect the timing offset between two audio files using cross-correlation.
/// Returns the offset in seconds that aligns source_b to source_a.
pub(crate) async fn detect_sync(
    app: &AppHandle,
    source_a: &str,
    source_b: &str,
    cancel: &MergeCancel,
) -> Result<SyncResult, String> {
    let (source_a, _) = validate_source(source_a)?;
    let (source_b, _) = validate_source(source_b)?;
    if source_a == source_b {
        return Err("Choose two different source files for sync detection".into());
    }
    let mut source_a = prepare_merge_source(app, source_a, cancel).await?;
    let mut source_b = prepare_merge_source(app, source_b, cancel).await?;
    detect_sync_paths(app, &mut source_a, &mut source_b, cancel).await
}

async fn detect_sync_paths(
    app: &AppHandle,
    source_a: &mut AudioFeed,
    source_b: &mut AudioFeed,
    cancel: &MergeCancel,
) -> Result<SyncResult, String> {
    // A short, low-rate decode contains enough speech for sync detection while
    // bounding temporary disk use and correlation work.
    let tmp_a = decode_to_mono(app, source_a, SYNC_SAMPLE_RATE, SYNC_DECODE_SECS, cancel).await?;
    let tmp_b = decode_to_mono(app, source_b, SYNC_SAMPLE_RATE, SYNC_DECODE_SECS, cancel).await?;
    let max_sync_samples = SYNC_SAMPLE_RATE as usize * SYNC_DECODE_SECS as usize + 1;
    let samples_a = read_wav_samples(&tmp_a, max_sync_samples)?;
    let samples_b = read_wav_samples(&tmp_b, max_sync_samples)?;

    let found = tauri::async_runtime::spawn_blocking(move || {
        merge_engine::detect_sync_samples(&samples_a, &samples_b, SYNC_SAMPLE_RATE as usize)
    })
    .await
    .map_err(|e| format!("Sync analysis task failed: {e}"))??;
    Ok(SyncResult {
        offset_seconds: found.offset_seconds,
        confidence: found.confidence,
        is_same_event: found.is_same_event,
    })
}

// ── Merge execution ─────────────────────────────────────────────────────────

/// Merge multiple audio files into one synchronized output.
pub(crate) async fn merge_audio(
    app: &AppHandle,
    job: &MergeJob,
    cancel: &MergeCancel,
    progress: ProgressFn,
) -> Result<MergeResult, String> {
    let job = validate_merge_job(job)?;
    report(&progress, STAGE_PREPARING);
    // Each feed (and any temporary file it owns) lives until every
    // probe/decode finishes.
    let mut feeds = Vec::with_capacity(job.sources.len());
    for source in &job.sources {
        feeds.push(prepare_merge_source(app, source.clone(), cancel).await?);
    }

    // Probe before decoding so a very long compressed source cannot fill the
    // temp directory before its length is known.
    for (source, path) in feeds.iter().zip(&job.sources) {
        let duration = probe_duration_cancellable(app, source, Some(&|| cancel.is_cancelled())).await;
        cancel.check()?;
        merge_engine::check_source_duration(&crate::helpers::basename(&path.to_string_lossy()), duration)?;
    }

    // Fingerprint each file as the person selected it, for the export record.
    let mut fingerprints = Vec::with_capacity(job.sources.len());
    for path in &job.sources {
        let (path, cancelled) = (path.clone(), cancel.predicate());
        let hashed = tauri::async_runtime::spawn_blocking(move || manifest::sha256_file(&path, &|| cancelled())).await;
        cancel.check()?;
        fingerprints.push(hashed.map_err(|e| format!("Reading a merge source failed: {e}"))??);
    }

    // Step 1: Detect sync offsets relative to the first source
    report(&progress, STAGE_MATCHING);
    let mut offsets = vec![0.0f64]; // First source is reference (offset = 0)
    for i in 1..feeds.len() {
        let (reference, rest) = feeds.split_at_mut(1);
        let sync = detect_sync_paths(app, &mut reference[0], &mut rest[i - 1], cancel).await?;
        if !sync.is_same_event {
            return Err(format!(
                "Source {} could not be confidently matched to the reference recording",
                i + 1
            ));
        }
        offsets.push(sync.offset_seconds);
    }

    // Step 2: Decode all sources to 48kHz mono
    report(&progress, STAGE_DECODING);
    let mut decoded_files = Vec::new();
    for src in &mut feeds {
        let tmp = decode_to_mono(app, src, MERGE_SAMPLE_RATE, MAX_MERGE_DURATION_SECS + 1, cancel).await?;
        decoded_files.push(tmp);
    }
    drop(feeds);

    // Step 3: Place each source on a common timeline, the earliest at zero.
    let rate = MERGE_SAMPLE_RATE as f64;
    let placed = placements(&offsets);
    let mut sources = Vec::with_capacity(decoded_files.len());
    for (file, &start) in decoded_files.iter().zip(&placed) {
        let reader = WavSampleReader::open(&file.path)?;
        let len = reader.len;
        sources.push(AlignedSource::new(reader, start, len));
    }
    let total_samples = merge_engine::timeline_len(&sources);
    if total_samples == 0 {
        return Err("The merge sources decoded to no audio".into());
    }
    if total_samples > merge_engine::max_timeline_samples(MERGE_SAMPLE_RATE) {
        return Err("The aligned recordings run longer than a merge can write".into());
    }

    // Step 4: Stream the merge into an intermediate WAV on a blocking worker.
    report(&progress, STAGE_MERGING);
    let tmp_wav = crate::workdir::new_temp_path("depoaudio_merged_", "wav")?;
    let tmp_wav_path = tmp_wav.path.clone();
    let strategy = job.strategy;
    let worker_cancel = cancel.clone();
    let worker_progress = progress.clone();
    let written = tauri::async_runtime::spawn_blocking(move || {
        stream_to_wav(strategy, &mut sources, &tmp_wav_path, &worker_cancel, &worker_progress)
    })
    .await
    .map_err(|e| format!("Merge processing task failed: {e}"))??;
    drop(decoded_files);
    cancel.check()?;
    let duration = written as f64 / rate;

    // Step 5: Encode.
    report(&progress, STAGE_ENCODING);
    // Reserve the destination atomically, then encode with a bounded
    // child-process runner. No concurrent merge can claim or delete this path.
    let ext = crate::helpers::output_ext(&job.format);
    let reserved = reserve_output(&job.out_dir, &job.out_name, ext)?;
    let out_path = reserved.path.clone();
    let args = encode_args(&tmp_wav.path, &job.format, &job.rate, &out_path);
    let output = sidecar_output_cancellable(
        app,
        ffmpeg_bin_name(),
        args,
        MERGE_ENCODE_TIMEOUT_SECS,
        Some(&|| cancel.is_cancelled()),
    )
    .await;
    // A cancelled encode leaves both reserved files to be removed on drop.
    cancel.check()?;
    let output = output.ok_or_else(|| "Merged output encoder timed out or could not start".to_string())?;
    if !output.success {
        return Err("Failed to encode merged output".into());
    }

    // Step 6: Record what was merged. The files are kept only after this.
    let sources = job
        .sources
        .iter()
        .zip(fingerprints)
        .zip(offsets.iter().zip(&placed))
        .map(
            |((path, (sha256, size_bytes)), (&offset_seconds, &placed_at_sample))| MergeSourceRecord {
                file_name: crate::helpers::basename(&path.to_string_lossy()),
                sha256,
                size_bytes,
                offset_seconds,
                placed_at_sample,
            },
        )
        .collect();
    let (format, output_rate, finish_cancel) = (job.format.clone(), job.rate.clone(), cancel.clone());
    let size = tauri::async_runtime::spawn_blocking(move || {
        finish_output(
            reserved,
            sources,
            strategy,
            written,
            &format,
            &output_rate,
            &finish_cancel,
        )
    })
    .await
    .map_err(|e| format!("Saving the merge's export record failed: {e}"))??;
    progress(MergeProgress {
        stage: "done",
        percent: 100,
    });

    Ok(MergeResult {
        output_path: out_path.to_string_lossy().to_string(),
        output_name: crate::helpers::basename(&out_path.to_string_lossy()),
        record_name: crate::helpers::basename(&manifest::manifest_path_for(&out_path).to_string_lossy()),
        output_size: size,
        duration,
        sources_used: job.sources.len(),
        sync_offsets: offsets,
        warning: None,
    })
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/// Where each source's first sample goes on the merge's timeline, with the
/// earliest source at 0.
fn placements(offsets: &[f64]) -> Vec<u64> {
    let earliest = offsets.iter().cloned().fold(f64::INFINITY, f64::min);
    offsets
        .iter()
        .map(|offset| ((offset - earliest) * f64::from(MERGE_SAMPLE_RATE)).round() as u64)
        .collect()
}

/// Check the encoded output, write its export record and keep both files.
/// On any error, or a cancel, dropping `reserved` removes both.
fn finish_output(
    mut reserved: ReservedOutput,
    sources: Vec<MergeSourceRecord>,
    strategy: MergeStrategy,
    merged_samples: u64,
    format: &str,
    rate: &str,
    cancel: &MergeCancel,
) -> Result<u64, String> {
    let hashed = manifest::sha256_file(&reserved.path, &|| cancel.is_cancelled());
    cancel.check()?;
    let (sha256, size_bytes) = hashed?;
    if size_bytes == 0 {
        return Err("Merged output is empty".into());
    }
    let encoder_args = output_encoder_args(format, rate);
    let wav_header = if format == "wav" {
        Some(manifest::wav_header_kind(&reserved.path)?)
    } else {
        None
    };
    let output = OutputRecord {
        file_name: crate::helpers::basename(&reserved.path.to_string_lossy()),
        sha256,
        size_bytes,
        format: format.into(),
        sample_rate: manifest::output_sample_rate(&encoder_args),
        wav_header,
        sgmca: None,
    };
    let merge = MergeProcessingRecord {
        method: match strategy {
            MergeStrategy::MixAll => "mix-all",
            MergeStrategy::Loudest => "loudest",
        },
        sample_rate: MERGE_SAMPLE_RATE,
        merged_samples,
        encoder_args,
    };
    manifest::write_manifest(&reserved.manifest, &MergeManifest::new(sources, merge, output)).map_err(|error| {
        format!(
            "The recordings were merged, but the export record could not be saved, so the output was removed: {error}"
        )
    })?;
    cancel.check()?;
    reserved.keep = true;
    Ok(size_bytes)
}

/// Decode `feed` to mono. If FFmpeg's native FTR decoder fails, the feed is
/// replaced by the split-channel route and decoded once more, as conversion
/// and Scan do; later passes then use the split route too.
async fn decode_to_mono(
    app: &AppHandle,
    feed: &mut AudioFeed,
    rate: u32,
    max_secs: u32,
    cancel: &MergeCancel,
) -> Result<TempFile, String> {
    match decode_feed_to_mono(app, feed, rate, max_secs, cancel).await {
        Err(error) if feed.used_native_ftr() && !cancel.is_cancelled() => {
            let source = feed.path().to_path_buf();
            *feed = crate::helpers::prepare_audio_feed_after_native_failure(app, source, cancel.predicate())
                .await
                .map_err(|split| {
                    if cancel.is_cancelled() {
                        MERGE_CANCELLED_MESSAGE.to_string()
                    } else {
                        format!("{error}; splitting its channels also failed: {split}")
                    }
                })?;
            decode_feed_to_mono(app, feed, rate, max_secs, cancel).await
        }
        other => other,
    }
}

async fn decode_feed_to_mono(
    app: &AppHandle,
    feed: &AudioFeed,
    rate: u32,
    max_secs: u32,
    cancel: &MergeCancel,
) -> Result<TempFile, String> {
    cancel.check()?;
    let channels = probe_channels_cancellable(app, feed, Some(&|| cancel.is_cancelled())).await;
    cancel.check()?;
    let channels = channels.ok_or("Could not read how many channels a merge source has")?;
    let channels = crate::conversion::validate_conversion_channels(channels)?;
    let tmp = crate::workdir::new_temp_path("depoaudio_merge_", "wav")?;
    let args = decode_args(feed, channels, rate, max_secs, &tmp);

    let output = sidecar_output_cancellable(
        app,
        ffmpeg_bin_name(),
        args,
        MERGE_DECODE_TIMEOUT_SECS,
        Some(&|| cancel.is_cancelled()),
    )
    .await;
    cancel.check()?;
    let output = output.ok_or_else(|| "Merge decoder timed out or could not start".to_string())?;
    if !output.success {
        return Err("Failed to decode audio for merge".into());
    }

    Ok(tmp)
}

/// FFmpeg arguments that decode all `channels` of `feed` to a mono float WAV
/// at `rate`, at most `max_secs` long.
fn decode_args(feed: &AudioFeed, channels: u32, rate: u32, max_secs: u32, output: &Path) -> Vec<String> {
    let mut args: Vec<String> = vec![
        "-nostdin".into(),
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-protocol_whitelist".into(),
        "file".into(),
    ];
    args.extend(feed.input_args(&[]));
    // The same audio stream every other pass reads, not FFmpeg's pick.
    args.extend(feed.source_output_args(Some(&format!(
        "{},aresample={rate}",
        crate::helpers::mono_fold_filter(channels)
    ))));
    args.extend([
        "-t".into(),
        max_secs.to_string(),
        "-vn".into(),
        "-sn".into(),
        "-dn".into(),
        "-ac".into(),
        "1".into(),
        "-acodec".into(),
        "pcm_f32le".into(),
        "-y".into(),
        output.to_string_lossy().to_string(),
    ]);
    args
}

fn open_float_wav(path: &Path) -> Result<hound::WavReader<std::io::BufReader<std::fs::File>>, String> {
    let reader = hound::WavReader::open(path).map_err(|e| format!("WAV read error: {}", e))?;
    let spec = reader.spec();
    if spec.channels != 1 || spec.bits_per_sample != 32 || spec.sample_format != hound::SampleFormat::Float {
        return Err("Decoded merge audio has an unexpected WAV layout".into());
    }
    Ok(reader)
}

/// Reads one decoded source front to back for the merge engine.
struct WavSampleReader {
    reader: hound::WavReader<std::io::BufReader<std::fs::File>>,
    len: u64,
}

impl WavSampleReader {
    fn open(path: &Path) -> Result<Self, String> {
        let reader = open_float_wav(path)?;
        let len = reader.duration() as u64;
        Ok(Self { reader, len })
    }
}

impl SampleReader for WavSampleReader {
    fn read_exact_into(&mut self, out: &mut [f32]) -> Result<(), String> {
        let mut samples = self.reader.samples::<f32>();
        for slot in out.iter_mut() {
            *slot = samples
                .next()
                .ok_or_else(|| "Decoded merge audio ended early".to_string())?
                .map_err(|e| format!("WAV sample decode error: {e}"))?;
        }
        Ok(())
    }
}

fn read_wav_samples(path: &Path, max_samples: usize) -> Result<Vec<f32>, String> {
    let reader = open_float_wav(path)?;
    let count = reader.duration() as usize;
    if count > max_samples {
        return Err("Decoded merge audio exceeds the sample limit".into());
    }
    reader
        .into_samples::<f32>()
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("WAV sample decode error: {e}"))
}

/// Run the engine over the aligned sources into a float WAV at `path`,
/// reporting progress as the percentage changes and stopping between blocks
/// on a cancel. A stopped merge leaves `path` for its owner to remove.
fn stream_to_wav<R: SampleReader>(
    strategy: MergeStrategy,
    sources: &mut [AlignedSource<R>],
    path: &Path,
    cancel: &MergeCancel,
    progress: &ProgressFn,
) -> Result<u64, String> {
    let mut writer = wav_writer(path, MERGE_SAMPLE_RATE)?;
    let mut sink = |block: &[f32]| {
        for &sample in block {
            writer.write_sample(sample).map_err(|e| format!("Write error: {e}"))?;
        }
        Ok(())
    };
    let mut last = STAGE_MERGING.1;
    let mut tick = |done: u64, total: u64| {
        cancel.check()?;
        let percent = merging_percent(done, total);
        if percent != last {
            last = percent;
            progress(MergeProgress {
                stage: STAGE_MERGING.0,
                percent,
            });
        }
        Ok(())
    };
    let written = merge_engine::merge_stream(strategy, sources, MERGE_SAMPLE_RATE as usize, &mut sink, &mut tick)?;
    writer.finalize().map_err(|e| format!("Finalize error: {e}"))?;
    Ok(written)
}

/// FFmpeg arguments that encode the intermediate WAV to the chosen output,
/// with the converter's own codec settings for each format.
fn encode_args(input: &Path, format: &str, rate: &str, output: &Path) -> Vec<String> {
    let mut args: Vec<String> = vec![
        "-nostdin".into(),
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-protocol_whitelist".into(),
        "file".into(),
        "-i".into(),
        input.to_string_lossy().to_string(),
    ];
    args.extend(output_encoder_args(format, rate));
    args.extend(["-y".into(), output.to_string_lossy().to_string()]);
    args
}

/// The encoder part of `encode_args`, which the export record states.
fn output_encoder_args(format: &str, rate: &str) -> Vec<String> {
    // The intermediate is a one-channel float WAV whose header names the
    // channel front-left, not mono. Without -ac 1, LAME writes it as stereo
    // and FFmpeg's AAC encoder refuses the layout.
    let mut args: Vec<String> = vec!["-ac".into(), "1".into()];
    args.extend(crate::helpers::output_args(format, rate, 192));
    args
}

fn wav_writer(path: &Path, rate: u32) -> Result<hound::WavWriter<std::io::BufWriter<std::fs::File>>, String> {
    let spec = hound::WavSpec {
        channels: 1,
        sample_rate: rate,
        bits_per_sample: 32,
        sample_format: hound::SampleFormat::Float,
    };
    hound::WavWriter::create(path, spec).map_err(|e| format!("WAV write error: {}", e))
}

/// The output and its export record, both claimed as empty files before
/// encoding. Both are removed on drop unless `keep` is set.
struct ReservedOutput {
    path: PathBuf,
    manifest: PathBuf,
    keep: bool,
}

impl Drop for ReservedOutput {
    fn drop(&mut self) {
        if !self.keep {
            let _ = std::fs::remove_file(&self.path);
            let _ = std::fs::remove_file(&self.manifest);
        }
    }
}

fn reserve_output(out_dir: &Path, name: &str, ext: &str) -> Result<ReservedOutput, String> {
    let requested = out_dir.join(format!("{name}{ext}"));
    let (path, manifest) = manifest::reserve_output_and_manifest(&requested)?;
    Ok(ReservedOutput {
        path,
        manifest,
        keep: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    fn test_dir(label: &str) -> PathBuf {
        std::env::temp_dir().join(format!("depoaudio_merge_{label}_{}", Uuid::new_v4().simple()))
    }

    #[test]
    fn decoded_wavs_stream_through_the_engine_into_a_wav() {
        // Two decoded sources as the merge writes them, the second placed
        // three samples later: the engine reads them in blocks and the
        // intermediate WAV holds their average where both play.
        let dir = test_dir("engine_wav");
        std::fs::create_dir_all(&dir).unwrap();
        let write = |name: &str, samples: &[f32]| {
            let path = dir.join(name);
            let mut writer = wav_writer(&path, MERGE_SAMPLE_RATE).unwrap();
            for &s in samples {
                writer.write_sample(s).unwrap();
            }
            writer.finalize().unwrap();
            path
        };
        let a = write("a.wav", &[1.0; 8]);
        let b = write("b.wav", &[3.0; 8]);
        let mut sources = vec![
            AlignedSource::new(WavSampleReader::open(&a).unwrap(), 0, 8),
            AlignedSource::new(WavSampleReader::open(&b).unwrap(), 3, 8),
        ];
        let out = dir.join("merged.wav");
        let mut writer = wav_writer(&out, MERGE_SAMPLE_RATE).unwrap();
        let mut sink = |block: &[f32]| {
            block
                .iter()
                .try_for_each(|&s| writer.write_sample(s).map_err(|e| e.to_string()))
        };
        let written = merge_engine::merge_stream(
            MergeStrategy::MixAll,
            &mut sources,
            MERGE_SAMPLE_RATE as usize,
            &mut sink,
            &mut |_, _| Ok(()),
        )
        .unwrap();
        writer.finalize().unwrap();
        assert_eq!(written, 11);
        let merged = read_wav_samples(&out, 100).unwrap();
        assert_eq!(merged, vec![1.0, 1.0, 1.0, 2.0, 2.0, 2.0, 2.0, 2.0, 3.0, 3.0, 3.0]);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn strategy_keys_are_mix_all_and_loudest_with_the_old_name_kept() {
        assert_eq!(parse_strategy("mix_all").unwrap(), MergeStrategy::MixAll);
        assert_eq!(parse_strategy("loudest").unwrap(), MergeStrategy::Loudest);
        assert_eq!(parse_strategy("best_quality").unwrap(), MergeStrategy::Loudest);
        for unknown in ["", "best", "Loudest", "mix all"] {
            assert!(parse_strategy(unknown).is_err(), "accepted {unknown:?}");
        }
    }

    #[test]
    fn the_screen_and_the_job_offer_the_same_formats() {
        let screen: Vec<String> = serde_json::from_str(include_str!("../../src/mergeFormats.json")).unwrap();
        assert_eq!(screen, MERGE_FORMATS, "src/mergeFormats.json and MERGE_FORMATS differ");
    }

    /// FFmpeg and ffprobe from PATH (CI installs them); without them the
    /// test is skipped, unless DEPOAUDIO_REQUIRE_FFMPEG_TESTS=1.
    fn system_ffmpeg_available() -> bool {
        let found = std::process::Command::new("ffmpeg").arg("-version").output().is_ok()
            && std::process::Command::new("ffprobe").arg("-version").output().is_ok();
        if !found {
            assert!(
                std::env::var_os("DEPOAUDIO_REQUIRE_FFMPEG_TESTS").is_none_or(|value| value != "1"),
                "DEPOAUDIO_REQUIRE_FFMPEG_TESTS=1, but ffmpeg/ffprobe is not on PATH"
            );
            eprintln!("skipping: ffmpeg/ffprobe not on PATH");
        }
        found
    }

    #[test]
    fn every_offered_format_encodes_at_the_right_length_and_rate() {
        if !system_ffmpeg_available() {
            return;
        }
        let dir = test_dir("formats");
        std::fs::create_dir_all(&dir).unwrap();
        // Two seconds of a synthetic 440 Hz tone, as the merge's intermediate.
        let input = dir.join("intermediate.wav");
        let mut writer = wav_writer(&input, MERGE_SAMPLE_RATE).unwrap();
        for i in 0..2 * MERGE_SAMPLE_RATE {
            let t = i as f32 / MERGE_SAMPLE_RATE as f32;
            writer
                .write_sample(0.3 * (std::f32::consts::TAU * 440.0 * t).sin())
                .unwrap();
        }
        writer.finalize().unwrap();

        for &format in MERGE_FORMATS {
            let output = dir.join(format!("merged{}", crate::helpers::output_ext(format)));
            let run = std::process::Command::new("ffmpeg")
                .args(encode_args(&input, format, "48000", &output))
                .output()
                .unwrap();
            assert!(
                run.status.success(),
                "{format}: {}",
                String::from_utf8_lossy(&run.stderr)
            );
            let probe = std::process::Command::new("ffprobe")
                .args([
                    "-v",
                    "error",
                    "-show_entries",
                    "stream=sample_rate,channels:format=duration",
                    "-of",
                    "default=noprint_wrappers=1",
                ])
                .arg(&output)
                .output()
                .unwrap();
            let text = String::from_utf8_lossy(&probe.stdout);
            let field = |key: &str| {
                text.lines()
                    .find_map(|line| line.strip_prefix(&format!("{key}=")))
                    .unwrap_or_else(|| panic!("{format}: no {key} in {text}"))
                    .to_string()
            };
            assert_eq!(field("sample_rate"), "48000", "{format}");
            assert_eq!(field("channels"), "1", "{format}");
            let duration: f64 = field("duration").parse().unwrap();
            assert!((duration - 2.0).abs() < 0.06, "{format}: {duration} s");
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    /// A 16-bit WAV with one click per channel, channel `c` at sample
    /// `click_at(c)`. `plain` writes the header recorders use for any channel
    /// count, which names no speaker positions; otherwise the header names
    /// them, as audio editors do.
    fn write_clicks(path: &Path, channels: u16, plain: bool) {
        let frames = click_at(channels as usize) + 480;
        let mut samples = vec![0i16; frames * channels as usize];
        for c in 0..channels as usize {
            samples[click_at(c) * channels as usize + c] = CLICK;
        }
        if !plain {
            let spec = hound::WavSpec {
                channels,
                sample_rate: MERGE_SAMPLE_RATE,
                bits_per_sample: 16,
                sample_format: hound::SampleFormat::Int,
            };
            let mut writer = hound::WavWriter::create(path, spec).unwrap();
            for sample in samples {
                writer.write_sample(sample).unwrap();
            }
            writer.finalize().unwrap();
            return;
        }
        let data: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
        let frame_bytes = channels * 2;
        let mut wav = Vec::with_capacity(44 + data.len());
        wav.extend(b"RIFF");
        wav.extend((36 + data.len() as u32).to_le_bytes());
        wav.extend(b"WAVEfmt ");
        wav.extend(16u32.to_le_bytes());
        wav.extend(1u16.to_le_bytes());
        wav.extend(channels.to_le_bytes());
        wav.extend(MERGE_SAMPLE_RATE.to_le_bytes());
        wav.extend((MERGE_SAMPLE_RATE * u32::from(frame_bytes)).to_le_bytes());
        wav.extend(frame_bytes.to_le_bytes());
        wav.extend(16u16.to_le_bytes());
        wav.extend(b"data");
        wav.extend((data.len() as u32).to_le_bytes());
        wav.extend(data);
        std::fs::write(path, wav).unwrap();
    }

    const CLICK: i16 = 16_384;

    fn click_at(channel: usize) -> usize {
        480 * (channel + 1)
    }

    /// Every microphone of a source reaches the merge, at the same level and
    /// at its own sample, whatever the channel count and header.
    #[test]
    fn every_microphone_reaches_the_merge_in_place() {
        if !system_ffmpeg_available() {
            return;
        }
        let dir = test_dir("mics");
        std::fs::create_dir_all(&dir).unwrap();
        let mut wrong = Vec::new();
        for plain in [true, false] {
            for channels in 1..=16u16 {
                let source = dir.join(format!("{channels}_{plain}.wav"));
                write_clicks(&source, channels, plain);
                let out = dir.join("mono.wav");
                let feed = AudioFeed::plain(source);
                let run = std::process::Command::new("ffmpeg")
                    .args(decode_args(&feed, u32::from(channels), MERGE_SAMPLE_RATE, 10, &out))
                    .output()
                    .unwrap();
                if !run.status.success() {
                    wrong.push(format!("{channels} mics, plain {plain}: refused"));
                    continue;
                }
                let mono = read_wav_samples(&out, 1_000_000).unwrap();
                assert_eq!(mono.len(), click_at(channels as usize) + 480, "{channels} mics");
                // Mono and stereo keep the level they always had.
                let level = 0.5 / f32::from(channels).sqrt();
                for c in 0..channels as usize {
                    let heard = mono[click_at(c)];
                    if (heard - level).abs() > 0.001 {
                        wrong.push(format!(
                            "{channels} mics, plain {plain}: mic {} at {heard}, not {level}",
                            c + 1
                        ));
                    }
                }
                let silent = mono.iter().filter(|s| s.abs() > 0.001).count();
                if silent > channels as usize {
                    wrong.push(format!("{channels} mics, plain {plain}: extra samples"));
                }
            }
        }
        let _ = std::fs::remove_dir_all(dir);
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    }

    /// Two MP3s joined end to end, mono then stereo: ffprobe reports one
    /// channel, and speech only on the later right channel is still merged.
    #[test]
    fn a_microphone_that_appears_part_way_is_merged() {
        if !system_ffmpeg_available() {
            return;
        }
        let dir = test_dir("late_mic");
        std::fs::create_dir_all(&dir).unwrap();
        let mut joined = Vec::new();
        for (name, source) in [
            ("mono", "aevalsrc=0:d=1:s=44100"),
            ("stereo", "aevalsrc=0|0.5*sin(2*PI*440*t):d=1:s=44100"),
        ] {
            let part = dir.join(format!("{name}.mp3"));
            let args = [
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                source,
                "-write_xing",
                "0",
                "-id3v2_version",
                "0",
            ];
            let args: Vec<String> = args.iter().map(|arg| arg.to_string()).collect();
            run_tool("ffmpeg", &[args, vec![part.to_string_lossy().into_owned()]].concat());
            joined.extend(std::fs::read(part).unwrap());
        }
        let source = dir.join("joined.mp3");
        std::fs::write(&source, joined).unwrap();
        let out = dir.join("out.wav");
        run_tool(
            "ffmpeg",
            &decode_args(&AudioFeed::plain(source), 1, MERGE_SAMPLE_RATE, 10, &out),
        );
        let samples = read_wav_samples(&out, 10 * MERGE_SAMPLE_RATE as usize).unwrap();
        let loudest = samples.iter().fold(0.0f32, |peak, sample| peak.max(sample.abs()));
        assert!(loudest > 0.3, "the later microphone peaks at {loudest}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_short_decoded_wav_is_an_error_not_silence() {
        let dir = test_dir("engine_short");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("short.wav");
        let mut writer = wav_writer(&path, MERGE_SAMPLE_RATE).unwrap();
        writer.write_sample(0.5f32).unwrap();
        writer.finalize().unwrap();
        let mut reader = WavSampleReader::open(&path).unwrap();
        let mut out = [0.0f32; 2];
        assert!(reader.read_exact_into(&mut out).is_err());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn output_name_rejects_path_traversal_and_absolute_forms() {
        for name in [
            "..",
            "../outside",
            "..\\outside",
            "/tmp/out",
            "C:\\temp\\out",
            "out.wav:stream",
        ] {
            assert!(validate_output_name(name).is_err(), "accepted {name:?}");
        }
        assert_eq!(validate_output_name("  merged session  ").unwrap(), "merged session");
    }

    #[test]
    fn duplicate_sources_are_rejected_after_canonicalization() {
        let dir = test_dir("duplicates");
        std::fs::create_dir_all(&dir).unwrap();
        let source = dir.join("recording.wav");
        std::fs::write(&source, b"not empty").unwrap();
        let source = source.to_string_lossy().to_string();
        let job = MergeJob {
            sources: vec![source.clone(), source],
            out_dir: String::new(),
            out_name: "merged".into(),
            format: "wav".into(),
            rate: "48000".into(),
            strategy: "mix_all".into(),
        };
        assert!(validate_merge_job(&job).unwrap_err().contains("twice"));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn each_bad_job_is_refused_with_its_own_message() {
        let dir = test_dir("refusals");
        std::fs::create_dir_all(&dir).unwrap();
        let make = |name: &str, len: u64| {
            let path = dir.join(name);
            // Sparse where the file system allows, so no gigabytes are written.
            std::fs::File::create(&path).unwrap().set_len(len).unwrap();
            path.to_string_lossy().to_string()
        };
        let small: Vec<String> = (0..5).map(|i| make(&format!("small{i}.wav"), 64)).collect();
        let job = |sources: Vec<String>, out_name: &str| MergeJob {
            sources,
            out_dir: String::new(),
            out_name: out_name.into(),
            format: "wav".into(),
            rate: "48000".into(),
            strategy: "loudest".into(),
        };
        let refusal = |job: MergeJob| validate_merge_job(&job).expect_err("refused");

        let counts = "Merge requires 2 to 4 source files";
        assert_eq!(refusal(job(small[..1].to_vec(), "merged")), counts);
        assert_eq!(refusal(job(small.clone(), "merged")), counts);
        assert!(refusal(job(vec![small[0].clone(), small[0].clone()], "merged")).contains("twice"));
        assert!(refusal(job(small[..2].to_vec(), "../outside")).starts_with("Output name"));

        let huge = make("huge.wav", MAX_MERGE_SOURCE_BYTES + 1);
        assert!(refusal(job(vec![small[0].clone(), huge], "merged")).contains("too large"));

        let big: Vec<String> = (0..3)
            .map(|i| make(&format!("big{i}.wav"), 3 * MAX_MERGE_SOURCE_BYTES / 4))
            .collect();
        assert!(refusal(job(big, "merged")).starts_with("Combined merge sources exceed"));

        assert!(validate_merge_job(&job(small[..4].to_vec(), "merged")).is_ok());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn one_merge_runs_at_a_time_and_cancel_reaches_it() {
        let slot = MergeSlot::default();
        assert!(!slot.cancel(), "nothing to cancel yet");
        let run = slot.start().unwrap();
        assert_eq!(slot.start().err().unwrap(), MERGE_BUSY_MESSAGE);
        assert!(slot.cancel());
        assert!(run.cancel.is_cancelled());
        drop(run);
        assert!(!slot.cancel(), "the slot is free once the run ends");
        let again = slot.start().unwrap();
        assert!(!again.cancel.is_cancelled(), "a new run starts uncancelled");
    }

    /// A decoded source of one repeated value, for stream tests.
    struct Constant(f32);

    impl SampleReader for Constant {
        fn read_exact_into(&mut self, out: &mut [f32]) -> Result<(), String> {
            out.fill(self.0);
            Ok(())
        }
    }

    #[test]
    fn a_cancel_mid_merge_stops_it_and_leaves_no_intermediate() {
        let cancel = MergeCancel::default();
        let seen = Arc::new(std::sync::Mutex::new(Vec::new()));
        let record = seen.clone();
        let flag = cancel.clone();
        let progress: ProgressFn = Arc::new(move |update: MergeProgress| {
            record.lock().unwrap().push(update.percent);
            if update.percent >= 60 {
                flag.cancel();
            }
        });
        let len = 60 * MERGE_SAMPLE_RATE as u64;
        let mut sources = vec![
            AlignedSource::new(Constant(0.25), 0, len),
            AlignedSource::new(Constant(0.5), MERGE_SAMPLE_RATE as u64, len),
        ];
        let tmp = crate::workdir::new_temp_path("depoaudio_merged_", "wav").unwrap();
        let path = tmp.path.clone();
        let error = stream_to_wav(MergeStrategy::MixAll, &mut sources, &path, &cancel, &progress).unwrap_err();
        assert_eq!(error, MERGE_CANCELLED_MESSAGE);
        let percents = seen.lock().unwrap().clone();
        assert!(percents.windows(2).all(|pair| pair[0] < pair[1]), "{percents:?}");
        assert!(percents
            .iter()
            .all(|p| (STAGE_MERGING.1..=STAGE_ENCODING.1).contains(p)));
        assert!(*percents.last().unwrap() < STAGE_ENCODING.1, "stopped before the end");
        drop(tmp);
        assert!(!path.exists(), "the intermediate goes with its guard");
    }

    #[test]
    fn merging_progress_fills_its_band() {
        assert_eq!(merging_percent(0, 100), STAGE_MERGING.1);
        assert_eq!(merging_percent(100, 100), STAGE_ENCODING.1);
        assert_eq!(merging_percent(150, 100), STAGE_ENCODING.1);
        assert_eq!(merging_percent(0, 0), STAGE_ENCODING.1);
        assert!(merging_percent(50, 100) > STAGE_MERGING.1);
    }

    #[test]
    fn output_reservation_is_no_clobber_and_cleans_failed_candidate() {
        let dir = test_dir("reserve");
        std::fs::create_dir_all(&dir).unwrap();
        let existing = dir.join("merged.wav");
        std::fs::write(&existing, b"keep me").unwrap();
        let reserved_path;
        {
            let reserved = reserve_output(&dir, "merged", ".wav").unwrap();
            reserved_path = reserved.path.clone();
            assert_ne!(reserved.path, existing);
            assert!(reserved.path.exists());
            assert!(reserved.manifest.exists());
        }
        assert!(!reserved_path.exists());
        assert!(!manifest::manifest_path_for(&reserved_path).exists());
        assert_eq!(std::fs::read(existing).unwrap(), b"keep me");
        let _ = std::fs::remove_dir_all(dir);
    }

    fn source_record(name: &str) -> MergeSourceRecord {
        MergeSourceRecord {
            file_name: name.into(),
            sha256: "a".repeat(64),
            size_bytes: 1,
            offset_seconds: 0.0,
            placed_at_sample: 0,
        }
    }

    fn finish(reserved: ReservedOutput, cancel: &MergeCancel) -> Result<u64, String> {
        let sources = vec![source_record("a.wav"), source_record("b.wav")];
        finish_output(reserved, sources, MergeStrategy::MixAll, 48, "flac", "48000", cancel)
    }

    #[test]
    fn a_failed_record_or_a_cancel_leaves_neither_file() {
        let dir = test_dir("record");
        std::fs::create_dir_all(&dir).unwrap();
        let files = || std::fs::read_dir(&dir).unwrap().count();

        // Another program filled the record's place: the merge fails.
        let reserved = reserve_output(&dir, "merged", ".flac").unwrap();
        std::fs::write(&reserved.path, b"audio").unwrap();
        std::fs::write(&reserved.manifest, b"taken").unwrap();
        let error = finish(reserved, &MergeCancel::default()).unwrap_err();
        assert!(error.contains("export record could not be saved"), "{error}");
        assert_eq!(files(), 0);

        let cancel = MergeCancel::default();
        cancel.cancel();
        let reserved = reserve_output(&dir, "merged", ".flac").unwrap();
        std::fs::write(&reserved.path, b"audio").unwrap();
        assert_eq!(finish(reserved, &cancel).unwrap_err(), MERGE_CANCELLED_MESSAGE);
        assert_eq!(files(), 0);

        let reserved = reserve_output(&dir, "merged", ".flac").unwrap();
        assert_eq!(
            finish(reserved, &MergeCancel::default()).unwrap_err(),
            "Merged output is empty"
        );
        assert_eq!(files(), 0);

        // The same job with nothing in the way keeps both.
        let reserved = reserve_output(&dir, "merged", ".flac").unwrap();
        std::fs::write(&reserved.path, b"audio").unwrap();
        assert_eq!(finish(reserved, &MergeCancel::default()).unwrap(), 5);
        assert_eq!(files(), 2);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn the_earliest_source_is_placed_at_zero() {
        assert_eq!(placements(&[0.0, 1.25, -0.5]), [24_000, 84_000, 0]);
    }

    #[test]
    fn the_cancel_flag_is_shared_and_stops_source_preparation() {
        let cancel = MergeCancel::default();
        let held_by_command = cancel.clone();
        assert!(!cancel.is_cancelled());
        assert!(cancel.check().is_ok());
        assert!(!(cancel.predicate())());

        // A Direct Audio SGMCA needs a temporary concat script over its
        // sessions; with the flag set before the merge reaches it, no script
        // is written and the merge stops.
        let dir = test_dir("cancel");
        std::fs::create_dir_all(&dir).unwrap();
        let source = dir.join("session.sgmca");
        let bytes = crate::sgmca::fixtures::synthetic_direct(5, 312, 0, |_| 30);
        std::fs::write(&source, &bytes).unwrap();

        let options = crate::helpers::FeedOptions::default();
        let prepared = tauri::async_runtime::block_on(prepare_merge_feed(source.clone(), options, &cancel)).unwrap();
        let script = prepared.path().to_path_buf();
        assert_ne!(script, source, "uncancelled: the script is written");
        assert!(script.starts_with(crate::workdir::tests::test_root()));
        drop(prepared);
        assert!(!script.exists(), "the script goes with its guard");

        held_by_command.cancel();
        assert!(cancel.is_cancelled());
        assert!((cancel.predicate())());
        let error = tauri::async_runtime::block_on(prepare_merge_feed(source.clone(), options, &cancel)).unwrap_err();
        assert_eq!(error, MERGE_CANCELLED_MESSAGE);
        assert_eq!(std::fs::read(&source).unwrap(), bytes, "the source is only read");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_cancel_while_reading_the_sessions_leaves_no_temporary_file() {
        let cancel = MergeCancel::default();
        let dir = test_dir("cancel_copy");
        std::fs::create_dir_all(&dir).unwrap();
        let source = dir.join("large.sgmca");
        let bytes = crate::sgmca::fixtures::synthetic_direct(20_000, 312, 0, |_| 30);
        std::fs::write(&source, &bytes).unwrap();
        // The page walk runs on a blocking worker; set the flag from its
        // predicate after a few checks so the cancel lands mid-walk.
        let checks = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let counter = checks.clone();
        let flag = cancel.clone();
        let predicate = Arc::new(move || {
            if counter.fetch_add(1, Ordering::Relaxed) >= 6 {
                flag.cancel();
            }
            flag.is_cancelled()
        });
        let feed = crate::helpers::prepare_audio_feed_with_cancel(
            &source,
            crate::helpers::FeedOptions::default(),
            Some(predicate.as_ref()),
        );
        assert!(feed.is_err(), "the preparation was cancelled");
        assert!(cancel.is_cancelled());
        assert!(
            crate::workdir::tests::thread_run_files().is_empty(),
            "no temporary file is left"
        );
        assert_eq!(std::fs::read(&source).unwrap(), bytes, "the source is only read");
        let _ = std::fs::remove_dir_all(dir);
    }

    /// A recording Merge must refuse, or accept, for what its reader found.
    fn prepare_named(dir: &Path, name: &str, bytes: &[u8]) -> Result<AudioFeed, String> {
        let path = dir.join(name);
        std::fs::write(&path, bytes).unwrap();
        let options = crate::helpers::FeedOptions::default();
        tauri::async_runtime::block_on(prepare_merge_feed(path, options, &MergeCancel::default()))
    }

    /// One second of 8 kHz mono DCR audio; `seal` password-protects its
    /// second half and `tag` redacts 0.25 to 0.5 s with that playback tag.
    fn dcr_bytes(seal: bool, tag: Option<&str>) -> Vec<u8> {
        use crate::dcr::tests::{pcm16_format, DcrBuilder};
        let mut dcr = DcrBuilder::new(pcm16_format(8_000), 0b1, &["Judge"]);
        dcr.marker(b"audi#mrk");
        for frame in 0..8_000i16 {
            if seal && frame == 4_000 {
                dcr.marker(b"audi#crp");
            }
            dcr.atom(&[&frame.to_le_bytes()]);
        }
        if let Some(tag) = tag {
            dcr.begin_redaction(Some(2_000), tag).end_redaction(Some(4_000));
        }
        dcr.bytes()
    }

    #[test]
    fn redacted_and_sealed_recordings_are_refused_by_name() {
        let dir = test_dir("redacted");
        std::fs::create_dir_all(&dir).unwrap();
        for (seal, tag) in [
            (true, None),
            (false, Some("<play_black>")),
            (false, Some("<play_dist>")),
            (false, Some("<play_skip>")),
            (false, Some("")),
        ] {
            let error = prepare_named(&dir, "hearing.dcr", &dcr_bytes(seal, tag))
                .expect_err(&format!("accepted seal {seal}, tag {tag:?}"));
            assert!(error.starts_with("\"hearing.dcr\" has redacted"), "{error}");
        }
        // Nothing hidden: no redaction, or one marked to be played.
        for tag in [None, Some("<play_play>")] {
            prepare_named(&dir, "hearing.dcr", &dcr_bytes(false, tag)).unwrap();
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn paused_recordings_are_refused_by_name() {
        use crate::dm::tests::{dm_bytes, pcm_format};
        use crate::sgmca::fixtures::{direct_audio, synthetic};
        let dir = test_dir("paused");
        std::fs::create_dir_all(&dir).unwrap();
        let session = synthetic(50, 312, 0, |_| 30);
        let start = "2026-11-22T10:15:30-0500";
        prepare_named(&dir, "one.sgmca", &direct_audio(&[(start, &session)])).unwrap();
        let two = direct_audio(&[(start, &session), ("2026-11-22T11:02:05-0500", &session)]);
        let error = prepare_named(&dir, "two.sgmca", &two).unwrap_err();
        assert!(error.starts_with("\"two.sgmca\" was paused"), "{error}");

        const T0: u32 = 1_763_800_000;
        let block = vec![1u8; 16_000];
        let dm = |stamps: &[u32]| {
            let blocks: Vec<(u32, &[u8])> = stamps.iter().map(|&stamp| (stamp, &block[..])).collect();
            dm_bytes(&pcm_format(8_000), 16_000, &blocks)
        };
        prepare_named(&dir, "steady.dm", &dm(&[T0, T0 + 1, T0 + 2])).unwrap();
        for (what, stamps) in [
            ("a pause", [T0, T0 + 60, T0 + 61]),
            ("a clock set back", [T0, T0 + 1, T0 - 100]),
            // Skipping one erased one-second block moves the stamps by two
            // seconds, which alone does not start a new segment.
            ("a recorded-over block", [T0, 0, T0 + 2]),
        ] {
            let error = prepare_named(&dir, "paused.dm", &dm(&stamps)).expect_err(what);
            assert!(error.starts_with("\"paused.dm\" was paused"), "{what}: {error}");
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn an_ftr_recording_with_a_lost_stretch_is_refused_by_name() {
        use crate::trm::tests::{
            audio_chunk_offsets, build_avi, fake_frames, ftr_frame_stream, round_packets, splice_movi, AviSpec,
        };
        let dir = test_dir("lost");
        std::fs::create_dir_all(&dir).unwrap();
        let (stream, lengths) = ftr_frame_stream(&fake_frames(2, 8));
        let mut avi = build_avi(&AviSpec::closed(2), &round_packets(&stream, &lengths, 2, 1));
        prepare_named(&dir, "whole.trm", &avi).unwrap();
        let third = audio_chunk_offsets(&avi)[2];
        splice_movi(&mut avi, third, 0, &[0xAB; 50]);
        let error = prepare_named(&dir, "damaged.trm", &avi).unwrap_err();
        assert!(error.starts_with("\"damaged.trm\" has a damaged stretch"), "{error}");
        let _ = std::fs::remove_dir_all(dir);
    }

    /// FFmpeg and ffprobe for the two-recording smoke test: the bundled
    /// sidecars when the release build sets DEPOAUDIO_MERGE_SMOKE_FFMPEG and
    /// DEPOAUDIO_MERGE_SMOKE_FFPROBE, otherwise the ones on PATH.
    fn smoke_tools() -> Option<(String, String)> {
        let ffmpeg = std::env::var("DEPOAUDIO_MERGE_SMOKE_FFMPEG").ok();
        let ffprobe = std::env::var("DEPOAUDIO_MERGE_SMOKE_FFPROBE").ok();
        match (ffmpeg, ffprobe) {
            (Some(ffmpeg), Some(ffprobe)) => Some((ffmpeg, ffprobe)),
            (None, None) => system_ffmpeg_available().then(|| ("ffmpeg".to_string(), "ffprobe".to_string())),
            _ => panic!("set both DEPOAUDIO_MERGE_SMOKE_FFMPEG and DEPOAUDIO_MERGE_SMOKE_FFPROBE"),
        }
    }

    /// A speech-like event: bursts of filtered noise 80 to 300 ms long with
    /// short gaps, from a fixed seed, so two "microphones" share its shape.
    fn speech_like_event(secs: f64, rate: usize) -> Vec<f32> {
        let mut seed: u64 = 0x2545_F491_4F6C_DD1D;
        let mut next = move || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            (seed >> 11) as f64 / (1u64 << 53) as f64
        };
        let total = (secs * rate as f64) as usize;
        let mut out = Vec::with_capacity(total);
        let mut low = 0.0f64;
        while out.len() < total {
            let burst = ((0.08 + 0.22 * next()) * rate as f64) as usize;
            let gap = ((0.03 + 0.12 * next()) * rate as f64) as usize;
            let level = 0.2 + 0.5 * next();
            for _ in 0..burst {
                low = 0.7 * low + 0.3 * (next() * 2.0 - 1.0);
                out.push((level * low) as f32);
            }
            out.extend(std::iter::repeat_n(0.0, gap));
        }
        out.truncate(total);
        out
    }

    fn run_tool(tool: &str, args: &[String]) -> String {
        let run = std::process::Command::new(tool).args(args).output().unwrap();
        assert!(
            run.status.success(),
            "{tool} {args:?}: {}",
            String::from_utf8_lossy(&run.stderr)
        );
        String::from_utf8_lossy(&run.stdout).into_owned()
    }

    fn probed_duration(ffprobe: &str, path: &Path) -> f64 {
        let args = [
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
        ]
        .iter()
        .map(|arg| arg.to_string())
        .chain([path.to_string_lossy().into_owned()])
        .collect::<Vec<_>>();
        run_tool(ffprobe, &args).trim().parse().unwrap()
    }

    /// The release smoke for Merge: two recordings of one event, the second
    /// starting 1.25 s later, go through the same FFmpeg arguments, sync,
    /// engine and encoder as a merge in the app, and the offset and output
    /// length come out as made.
    #[test]
    fn two_recordings_merge_at_a_known_offset_through_ffmpeg() {
        let Some((ffmpeg, ffprobe)) = smoke_tools() else {
            return;
        };
        let rate = MERGE_SAMPLE_RATE as usize;
        let dir = test_dir("smoke");
        std::fs::create_dir_all(&dir).unwrap();

        // The reference mic hears 0 to 10 s of the event; the second, quieter
        // recorder hears 1.25 to 11.25 s.
        let offset_secs = 1.25;
        let event = speech_like_event(11.25, rate);
        let start_b = (offset_secs * rate as f64) as usize;
        let tracks = [
            ("reference", event[..10 * rate].to_vec(), "flac"),
            (
                "backup",
                event[start_b..start_b + 10 * rate].iter().map(|v| v * 0.6).collect(),
                "m4a",
            ),
        ];
        let mut sources = Vec::new();
        for (name, samples, format) in tracks {
            let wav = dir.join(format!("{name}.wav"));
            let mut writer = wav_writer(&wav, MERGE_SAMPLE_RATE).unwrap();
            for sample in samples {
                writer.write_sample(sample).unwrap();
            }
            writer.finalize().unwrap();
            let encoded = dir.join(format!("{name}{}", crate::helpers::output_ext(format)));
            run_tool(&ffmpeg, &encode_args(&wav, format, "48000", &encoded));
            let duration = probed_duration(&ffprobe, &encoded);
            merge_engine::check_source_duration(name, Some(duration)).unwrap();
            sources.push(AudioFeed::plain(encoded));
        }

        let decode = |feed: &AudioFeed, rate: u32, secs: u32, label: &str| {
            let out = dir.join(format!("{label}.wav"));
            run_tool(&ffmpeg, &decode_args(feed, 1, rate, secs, &out));
            out
        };
        let max_sync = SYNC_SAMPLE_RATE as usize * SYNC_DECODE_SECS as usize + 1;
        let sync_a = read_wav_samples(
            &decode(&sources[0], SYNC_SAMPLE_RATE, SYNC_DECODE_SECS, "sync_a"),
            max_sync,
        )
        .unwrap();
        let sync_b = read_wav_samples(
            &decode(&sources[1], SYNC_SAMPLE_RATE, SYNC_DECODE_SECS, "sync_b"),
            max_sync,
        )
        .unwrap();
        let sync = merge_engine::detect_sync_samples(&sync_a, &sync_b, SYNC_SAMPLE_RATE as usize).unwrap();
        assert!(sync.is_same_event, "confidence {}", sync.confidence);
        assert!(
            (sync.offset_seconds - offset_secs).abs() < 0.005,
            "offset {} s, made {offset_secs} s",
            sync.offset_seconds
        );

        let mut aligned = Vec::new();
        let offsets = [0.0, sync.offset_seconds];
        let placed = placements(&offsets);
        for (i, (feed, &start)) in sources.iter().zip(&placed).enumerate() {
            let decoded = decode(
                feed,
                MERGE_SAMPLE_RATE,
                MAX_MERGE_DURATION_SECS + 1,
                &format!("decoded_{i}"),
            );
            let reader = WavSampleReader::open(&decoded).unwrap();
            let len = reader.len;
            aligned.push(AlignedSource::new(reader, start, len));
        }
        let merged = dir.join("merged_intermediate.wav");
        let progress: ProgressFn = Arc::new(|_: MergeProgress| {});
        let written = stream_to_wav(
            MergeStrategy::Loudest,
            &mut aligned,
            &merged,
            &MergeCancel::default(),
            &progress,
        )
        .unwrap();
        let expected = offset_secs + 10.0;
        let written_secs = written as f64 / rate as f64;
        assert!((written_secs - expected).abs() < 0.03, "merged {written_secs} s");

        let reserved = reserve_output(&dir, "merged", ".wav").unwrap();
        let output = reserved.path.clone();
        run_tool(&ffmpeg, &encode_args(&merged, "wav", "48000", &output));
        let records = sources
            .iter()
            .zip(offsets.iter().zip(&placed))
            .map(|(feed, (&offset_seconds, &placed_at_sample))| {
                let (sha256, size_bytes) = manifest::sha256_file(feed.path(), &|| false).unwrap();
                MergeSourceRecord {
                    file_name: crate::helpers::basename(&feed.path().to_string_lossy()),
                    sha256,
                    size_bytes,
                    offset_seconds,
                    placed_at_sample,
                }
            })
            .collect();
        finish_output(
            reserved,
            records,
            MergeStrategy::Loudest,
            written,
            "wav",
            "48000",
            &MergeCancel::default(),
        )
        .unwrap();
        let text = std::fs::read_to_string(manifest::manifest_path_for(&output)).unwrap();
        assert!(!text.contains(&*dir.to_string_lossy()), "no folder in the record");
        let record: serde_json::Value = serde_json::from_str(&text).unwrap();
        let errors = manifest::tests::merge_schema_errors_for_value(&record);
        assert!(errors.is_empty(), "{errors:#?}");
        // A Convert record's schema does not accept it, so neither is misread.
        assert!(!manifest::tests::schema_errors_for_value(&record).is_empty());
        let sha = |path: &Path| manifest::sha256_file(path, &|| false).unwrap().0;
        assert_eq!(record["sources"].as_array().unwrap().len(), 2);
        for (feed, source) in sources.iter().zip(record["sources"].as_array().unwrap()) {
            assert_eq!(source["sha256"], sha(feed.path()));
        }
        let recorded = record["sources"][1]["offsetSeconds"].as_f64().unwrap();
        assert!((recorded - offset_secs).abs() < 0.005, "recorded {recorded} s");
        assert_eq!(record["sources"][1]["placedAtSample"], placed[1]);
        assert_eq!(record["merge"]["method"], "loudest");
        assert_eq!(record["merge"]["mergedSamples"], written);
        assert_eq!(record["output"]["sha256"], sha(&output));
        assert_eq!(record["output"]["wavHeader"], "riff");
        let duration = probed_duration(&ffprobe, &output);
        assert!(
            (duration - expected).abs() < 0.06,
            "output {duration} s, expected {expected} s"
        );
        let _ = std::fs::remove_dir_all(dir);
    }
}
