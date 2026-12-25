use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};

use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

use crate::analysis;
use crate::catdetect;
use crate::conversion::{commit_conversion, do_convert, ConversionCancel, ConversionCommit};
use crate::helpers::{detect_format_blocking, get_formats, infer_case_name};
use crate::models;
use crate::persistence::{library_ready, mutate_library, prefs_path, prefs_ready, save_to_library};
use crate::types::*;

// ── Health check ─────────────────────────────────────────────────────────────

async fn sidecar_version(app: &AppHandle, bin: &str) -> Option<Option<String>> {
    match crate::ffmpeg::sidecar_output_opt(app, bin, vec!["-version".into()], 10).await {
        Some(output) if output.success => Some(diagnostic_ffmpeg_version(&output.stdout)),
        _ => None,
    }
}

/// The version token from the first line of `ffmpeg -version`
/// ("ffmpeg version <token> Copyright ..."), for "Copy diagnostics" (DA-09).
/// Only that token is kept: later lines carry build configuration and can
/// include folder paths. A token that is long or contains anything other
/// than letters, digits and `.+-_~` is dropped rather than shown.
pub(crate) fn diagnostic_ffmpeg_version(stdout: &[u8]) -> Option<String> {
    let text = String::from_utf8_lossy(stdout);
    let first = text.lines().next()?.trim();
    let token = first.strip_prefix("ffmpeg version ")?.split_whitespace().next()?;
    let allowed = |c: char| c.is_ascii_alphanumeric() || ".+-_~".contains(c);
    (token.len() <= 64 && token.chars().all(allowed)).then(|| token.to_string())
}

#[tauri::command]
pub async fn health_check(app: AppHandle) -> Result<serde_json::Value, String> {
    // Actually execute the sidecars — constructing the command alone does not
    // verify the binary exists or runs.
    let ffmpeg_version = sidecar_version(&app, crate::helpers::ffmpeg_bin_name()).await;
    let ffmpeg_ok = ffmpeg_version.is_some();
    let ffprobe_ok = sidecar_version(&app, crate::helpers::ffprobe_bin_name())
        .await
        .is_some();
    let ftr_decoder = if ffmpeg_ok {
        crate::ffmpeg::ftr_decoder_available(&app).await.unwrap_or(false)
    } else {
        false
    };

    Ok(serde_json::json!({
        "ffmpeg": ffmpeg_ok,
        "ffprobe": ffprobe_ok,
        "ftrDecoder": ftr_decoder,
        // Diagnostics only (DA-09): never paths, user names or file names.
        "ffmpegVersion": ffmpeg_version.flatten(),
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
    }))
}

// ── Format commands ───────────────────────────────────────────────────────────

/// Read an SGMCA (or any Ogg Opus) recording's layout without decoding it:
/// channel count, mapping family, pre-skip, tags and exact duration. Every
/// page's checksum is verified, so a damaged file is named with the page
/// where the damage is.
#[tauri::command]
pub async fn sgmca_inspect_cmd(path: String) -> Result<crate::sgmca::SgmcaInfo, String> {
    let src = std::path::PathBuf::from(&path);
    crate::safety::check_file_safe(&src)?;
    tauri::async_runtime::spawn_blocking(move || crate::sgmca::inspect(&src, None))
        .await
        .map_err(|error| format!("SGMCA inspection task failed: {error}"))?
}

#[tauri::command]
pub fn get_formats_list() -> Vec<FormatInfo> {
    get_formats()
}

/// Async so the content checks in `detect_format_for_path` (a few bytes of a
/// .dcr or .ts) run on a blocking thread, not the main thread: a file on a
/// stalled network share must not freeze the window while files are added.
#[tauri::command]
pub async fn detect_format(path: String) -> Option<FormatInfo> {
    detect_format_blocking(path).await
}

/// The audio streams of a queued file, for the Convert queue's multi-track
/// notice, the FTR and recording-session notices and the WAV size estimate.
/// Read-only: one ffprobe of the original file, one read of an FTR
/// recording, or for an SGMCA a walk of its own headers and pages (ffprobe
/// cannot read the Direct Audio layout). A `.dm` is answered from its own
/// header and block headers (no FFmpeg), with what was recorded over, and a
/// Liberty / BIS DCR by DepoAudio's own reader
/// (`crate::dcr::queue_streams_info`). Returns None for a rejected format, or
/// an SGMCA that cannot be read (conversion then gives the reason).
#[tauri::command]
pub async fn probe_audio_streams_cmd(
    app: AppHandle,
    path: String,
) -> Result<Option<crate::manifest::AudioStreamsInfo>, String> {
    let source = Path::new(&path);
    crate::safety::check_file_safe(source)?;
    match detect_format_blocking(path.clone()).await {
        Some(format) if format.key == "sgmca" => {
            let src = source.to_path_buf();
            let info = tauri::async_runtime::spawn_blocking(move || crate::sgmca::inspect(&src, None))
                .await
                .map_err(|error| format!("SGMCA inspection task failed: {error}"))?;
            Ok(info.ok().map(|info| crate::manifest::sgmca_audio_streams(&info)))
        }
        Some(format) if format.handler == "rejected" => Ok(None),
        // An FTR recording is read through (never changed) for its channel
        // count, the duration of the audio actually written, its session
        // flags and the decode route; ffprobe would take an unclosed
        // recording's placeholder length for its duration.
        Some(format) if format.handler == "ftr" => {
            let options = crate::ffmpeg::feed_options(&app, source).await;
            let trm_path = source.to_path_buf();
            let inspected = tauri::async_runtime::spawn_blocking(move || crate::trm::inspect_trm(&trm_path))
                .await
                .map_err(|error| format!("FTR inspection task failed: {error}"))?;
            match inspected {
                Ok(info) => {
                    let (decode_path, route_reasons) = crate::trm::choose_route(&info, options);
                    let route = crate::trm::TrmRoute::new(info, decode_path, route_reasons);
                    if decode_path == crate::trm::DecodePath::Plain {
                        // MP2, MP3 or WMA: what FFmpeg reads, plus what the
                        // FTR header chunks say.
                        return Ok(crate::ffmpeg::probe_audio_streams(&app, source).await.map(|streams| {
                            crate::manifest::AudioStreamsInfo {
                                trm: Some(route),
                                ..streams
                            }
                        }));
                    }
                    Ok(Some(crate::manifest::trm_audio_streams(route)))
                }
                Err(error) if crate::trm::is_refusal(&error) => Ok(Some(crate::manifest::trm_refused_streams(error))),
                // DepoAudio could not read the layout; a conversion then
                // hands the file to FFmpeg's native decoder as it is, so the
                // queue shows what ffprobe reads, as it did before.
                Err(_) if options.native_ftr => Ok(crate::ffmpeg::probe_audio_streams(&app, source).await),
                Err(_) => Ok(None),
            }
        }
        Some(format) if format.handler == "dcr" => {
            let source = source.to_path_buf();
            tauri::async_runtime::spawn_blocking(move || crate::dcr::queue_streams_info(&source))
                .await
                .map(Some)
                .map_err(|error| format!("Could not inspect the recording: {error}"))
        }
        // FFmpeg cannot read a .dm; its own header answers instead.
        Some(format) if format.key == "digitalcat" => {
            let source = source.to_path_buf();
            Ok(
                tauri::async_runtime::spawn_blocking(move || crate::dm::streams_info(&source))
                    .await
                    .ok()
                    .flatten(),
            )
        }
        Some(_) => Ok(crate::ffmpeg::probe_audio_streams(&app, source).await),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn infer_case_name_cmd(filename: String) -> String {
    infer_case_name(&filename)
}

// ── Analysis command ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn analyze_audio_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<crate::types::AnalysisResult, String> {
    // ScanCtx gives the frontend within-file progress events and makes this
    // scan cancellable via cancel_scan_cmd.
    let ctx = analysis::ScanCtx::new(app.clone(), path.clone(), state.scan_epoch.clone());
    analysis::analyze_audio(&app, &path, Some(&ctx)).await
}

/// Cancel all in-flight scans: bumps the scan epoch, which every running
/// analysis (including its source preparation) checks between steps.
#[tauri::command]
pub fn cancel_scan_cmd(state: State<'_, AppState>) {
    state.scan_epoch.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
}

// ── Model management commands ──────────────────────────────────────────────

#[tauri::command]
pub fn legacy_model_cleanup_catalog_cmd(app: AppHandle) -> Vec<models::LegacyModelInfo> {
    models::legacy_model_cleanup_catalog(&app)
}

#[tauri::command]
pub fn delete_legacy_model_cmd(app: AppHandle, filename: String) -> Result<(), String> {
    models::delete_legacy_model(&app, &filename)
}

// ── VAD command ─────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn waveform_peaks_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    request_id: String,
) -> Result<Vec<crate::waveform::WaveformPeak>, String> {
    crate::waveform::request_waveform(&app, &state.waveform, path, request_id).await
}

#[tauri::command]
pub fn cancel_waveform_cmd(state: State<'_, AppState>, request_id: String) -> Result<bool, String> {
    state.waveform.cancel(&request_id)
}

// ── CAT software detection commands ──────────────────────────────────────────

#[tauri::command]
pub async fn detect_cat_software_cmd(max_depth: Option<u32>) -> Result<Vec<catdetect::CatSoftware>, String> {
    // Honor the user's "Folder Scan Depth" setting, bounded to sane limits
    let depth = max_depth.unwrap_or(catdetect::DEFAULT_SCAN_DEPTH as u32).clamp(1, 20) as usize;
    tauri::async_runtime::spawn_blocking(move || catdetect::detect_cat_software(depth))
        .await
        .map_err(|error| format!("CAT software scan failed: {error}"))
}

#[tauri::command]
pub async fn scan_cat_jobs_cmd(path: String, max_depth: Option<u32>) -> Result<Vec<catdetect::CatJob>, String> {
    let depth = max_depth.unwrap_or(catdetect::DEFAULT_SCAN_DEPTH as u32).clamp(1, 20) as usize;
    tauri::async_runtime::spawn_blocking(move || catdetect::scan_cat_jobs(&path, depth))
        .await
        .map_err(|error| format!("CAT job scan failed: {error}"))
}

// ── Convert command ───────────────────────────────────────────────────────────

pub(crate) fn advance_conversion_epoch(epoch: &AtomicU64) -> u64 {
    epoch.fetch_add(1, Ordering::AcqRel).wrapping_add(1)
}

#[tauri::command]
pub fn begin_conversion_batch_cmd(state: State<'_, AppState>) -> u64 {
    let _commit = state.conversion_commit.lock().unwrap_or_else(|e| e.into_inner());
    advance_conversion_epoch(&state.conversion_epoch)
}

#[tauri::command]
pub fn cancel_conversion_cmd(state: State<'_, AppState>) -> u64 {
    let _commit = state.conversion_commit.lock().unwrap_or_else(|e| e.into_inner());
    advance_conversion_epoch(&state.conversion_epoch)
}

fn emit_conversion_cancelled(app: &AppHandle, id: String) -> Result<(), String> {
    app.emit(
        "convert:cancelled",
        ErrorEvent {
            id,
            message: CONVERSION_CANCELLED_MESSAGE.into(),
        },
    )
    .map_err(|error| format!("Conversion was cancelled, but cancellation could not be reported: {error}"))
}

/// Counts `convert` commands that are running. "Clear all DepoAudio data"
/// refuses while any is, because a conversion that finishes afterwards would
/// write its case and paths into a fresh library.json.
pub(crate) struct ActiveConversion<'a>(&'a AtomicUsize);

impl<'a> ActiveConversion<'a> {
    pub(crate) fn start(counter: &'a AtomicUsize) -> Self {
        counter.fetch_add(1, Ordering::AcqRel);
        Self(counter)
    }
}

impl Drop for ActiveConversion<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

pub(crate) const CLEAR_WHILE_CONVERTING: &str =
    "Clear all is not available while files are converting. Wait for them to finish or cancel them, then try again.";

pub(crate) fn refuse_clear_while_converting(active: &AtomicUsize) -> Result<(), String> {
    if active.load(Ordering::Acquire) > 0 {
        Err(CLEAR_WHILE_CONVERTING.into())
    } else {
        Ok(())
    }
}

#[tauri::command]
pub async fn convert(app: AppHandle, state: State<'_, AppState>, job: ConvertJob) -> Result<(), String> {
    let _active = ActiveConversion::start(&state.active_conversions);
    let id = job.id.clone();
    let cancel = ConversionCancel::new(state.conversion_epoch.clone(), job.cancel_generation);

    let result = do_convert(&app, &job, &cancel).await;
    match result {
        Ok(files) => {
            // Serialize this last generation check and every externally visible
            // commit with begin/cancel. If cancel returns first, this check sees
            // the new epoch; if this guard wins first, the conversion is fully
            // committed before cancel can return.
            let _commit = state.conversion_commit.lock().unwrap_or_else(|e| e.into_inner());
            let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
            // Honor a cancel racing the final encoder event before committing
            // anything to the persistent library.
            let filed = match commit_conversion(&cancel, &files, || save_to_library(&app, &state, &job, &files)) {
                ConversionCommit::Cancelled => return emit_conversion_cancelled(&app, id),
                ConversionCommit::Committed(filed) => filed,
            };

            let mut warning = filed
                .err()
                .map(|error| format!("The audio was converted, but the library could not be updated: {error}"));
            let library_warning = warning.is_some();

            let scope = app.asset_protocol_scope();
            let mut scope_failures = 0usize;
            let mut first_scope_error = None;
            for file in &files {
                if let Err(error) = scope.allow_file(&file.path) {
                    scope_failures += 1;
                    first_scope_error.get_or_insert_with(|| format!("{}: {error}", file.name));
                }
            }
            if scope_failures > 0 {
                let error = format!(
                    "Conversion finished, but {scope_failures} output file(s) could not be authorized for playback. Restart DepoAudio to rebuild access from the Library. First error: {}",
                    first_scope_error.unwrap_or_else(|| "unknown asset-scope error".into())
                );
                warning = Some(match warning {
                    Some(existing) => format!("{existing} {error}"),
                    None => error,
                });
            }
            app.emit(
                "convert:done",
                DoneEvent {
                    id,
                    files,
                    warning,
                    library_warning,
                },
            )
            .map_err(|error| format!("Conversion finished, but completion could not be reported: {error}"))?;
        }
        Err(msg) if msg == CONVERSION_CANCELLED_MESSAGE => emit_conversion_cancelled(&app, id)?,
        Err(msg) => {
            let invoke_error = msg.clone();
            if app.emit("convert:error", ErrorEvent { id, message: msg }).is_err() {
                return Err(invoke_error);
            }
        }
    }
    Ok(())
}

// ── Merge commands ────────────────────────────────────────────────────────────

/// Find how far `source_b` is from `source_a`. One merge or sync detection
/// runs at a time; `merge_cancel_cmd` stops it.
#[tauri::command]
pub async fn detect_sync_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    source_a: String,
    source_b: String,
) -> Result<crate::merge::SyncResult, String> {
    let run = state.merge.start()?;
    crate::merge::detect_sync(&app, &source_a, &source_b, &run.cancel).await
}

/// Merge 2 to 4 recordings of one event, emitting `merge:progress` as it
/// goes. A cancelled merge returns "Merge cancelled" and leaves no output.
#[tauri::command]
pub async fn merge_audio_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    job: crate::merge::MergeJob,
) -> Result<crate::merge::MergeResult, String> {
    let run = state.merge.start()?;
    let emitter = app.clone();
    let progress: crate::merge::ProgressFn = std::sync::Arc::new(move |update| {
        // Progress is best effort; the result is what the screen relies on.
        let _ = emitter.emit("merge:progress", update);
    });
    crate::merge::merge_audio(&app, &job, &run.cancel, progress).await
}

/// Cancel the running merge or sync detection. False when none was running.
#[tauri::command]
pub fn merge_cancel_cmd(state: State<'_, AppState>) -> bool {
    state.merge.cancel()
}

// ── Download from a link ─────────────────────────────────────────────────────

#[derive(serde::Serialize, Clone)]
struct UrlImportProgress {
    received: u64,
    total: Option<u64>,
}

/// Download one recording from a direct HTTPS link into `dest_dir` (the
/// Downloads folder when None), emitting `url-import:progress`, and return
/// where it was saved. The bytes are checked for audio before anything
/// appears in that folder.
#[tauri::command]
pub async fn url_import_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    url: String,
    dest_dir: Option<String>,
) -> Result<String, String> {
    use crate::url_import::{download, extension_for_container, save};

    let run = state.url_import.start()?;
    let dest = match dest_dir.filter(|dir| !dir.is_empty()) {
        Some(dir) => std::path::PathBuf::from(dir),
        None => app
            .path()
            .download_dir()
            .map_err(|_| "Choose a folder to save the recording in.")?,
    };
    if !dest.is_absolute() || !dest.is_dir() {
        return Err("The folder to save in could not be found. Choose another one.".into());
    }

    let events = app.clone();
    let downloaded = download(&url, &run.cancel, |received, total| {
        let _ = events.emit("url-import:progress", UrlImportProgress { received, total });
    })
    .await?;

    let mut name = downloaded.name.clone();
    if crate::helpers::detect_format_by_extension(&name).is_none() {
        let container = crate::ffmpeg::probe_container(&app, &downloaded.file).await;
        let ext = container
            .as_deref()
            .and_then(extension_for_container)
            .ok_or("DepoAudio could not find a recording it can read at that link. Nothing was saved.")?;
        let stem = Path::new(&name)
            .file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or("recording");
        name = format!("{stem}.{ext}");
    }

    // The readers go by extension as well as content, so check it under its name.
    let folder = crate::workdir::new_temp_dir("depoaudio_download_")?;
    let named = folder.path().join(&name);
    std::fs::rename(&downloaded.file, &named)
        .map_err(|error| format!("DepoAudio could not check the download: {}", error.kind()))?;
    let checked = named.to_string_lossy().to_string();
    if let Some(format) = detect_format_blocking(checked.clone()).await {
        if format.handler == "rejected" {
            return Err(format!(
                "{} Nothing was saved.",
                format
                    .note
                    .unwrap_or_else(|| "DepoAudio cannot open that kind of file.".into())
            ));
        }
    }
    let readable = probe_audio_streams_cmd(app.clone(), checked)
        .await?
        .is_some_and(|info| !info.streams.is_empty());
    if !readable {
        return Err("DepoAudio could not find a recording it can read at that link. Nothing was saved.".into());
    }
    run.cancel.check()?;

    let saved = tauri::async_runtime::spawn_blocking(move || save(&named, &dest, &name))
        .await
        .map_err(|_| "DepoAudio could not save the download.")??;
    Ok(saved.to_string_lossy().to_string())
}

/// Cancel the running download. False when none was running.
#[tauri::command]
pub fn url_import_cancel_cmd(state: State<'_, AppState>) -> bool {
    state.url_import.cancel()
}

// ── Library commands ──────────────────────────────────────────────────────────

#[tauri::command]
pub fn library_get(_app: AppHandle, state: State<'_, AppState>) -> Result<Vec<Case>, String> {
    library_ready(&state)?;
    let lib = state.library.lock().unwrap_or_else(|e| e.into_inner());
    Ok(lib.cases.clone())
}

#[tauri::command]
pub fn library_rename_case(
    app: AppHandle,
    state: State<'_, AppState>,
    case_id: String,
    name: String,
) -> Result<bool, String> {
    let name = crate::helpers::sanitize_case_name(&name)?;
    mutate_library(&app, &state, move |lib| {
        Ok(
            if let Some(case) = lib.cases.iter_mut().find(|case| case.id == case_id) {
                case.name = name;
                true
            } else {
                false
            },
        )
    })
}

#[tauri::command]
pub fn library_archive_case(
    app: AppHandle,
    state: State<'_, AppState>,
    case_id: String,
    archived: bool,
) -> Result<bool, String> {
    mutate_library(&app, &state, move |lib| {
        Ok(
            if let Some(case) = lib.cases.iter_mut().find(|case| case.id == case_id) {
                case.archived = archived;
                true
            } else {
                false
            },
        )
    })
}

#[tauri::command]
pub fn library_delete_case(
    app: AppHandle,
    state: State<'_, AppState>,
    case_id: String,
) -> Result<LibraryMutationResult, String> {
    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    let (removed, paths) = mutate_library(&app, &state, move |lib| {
        let Some(index) = lib.cases.iter().position(|case| case.id == case_id) else {
            return Ok((false, Vec::new()));
        };
        let removed_case = lib.cases.remove(index);
        let candidates = case_paths(&removed_case);
        Ok((true, unreferenced_paths(lib, candidates)))
    })?;
    Ok(LibraryMutationResult {
        changed: removed,
        warning: revoke_library_assets(&app, &paths),
    })
}

#[tauri::command]
pub fn library_delete_session(
    app: AppHandle,
    state: State<'_, AppState>,
    case_id: String,
    session_id: String,
) -> Result<LibraryMutationResult, String> {
    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    let (removed, paths) = mutate_library(&app, &state, move |lib| {
        let removed_session = {
            let Some(case) = lib.cases.iter_mut().find(|case| case.id == case_id) else {
                return Ok((false, Vec::new()));
            };
            let Some(index) = case.sessions.iter().position(|session| session.id == session_id) else {
                return Ok((false, Vec::new()));
            };
            case.sessions.remove(index)
        };
        let candidates = session_paths(&removed_session);
        Ok((true, unreferenced_paths(lib, candidates)))
    })?;
    Ok(LibraryMutationResult {
        changed: removed,
        warning: revoke_library_assets(&app, &paths),
    })
}

fn session_paths(session: &Session) -> Vec<String> {
    session
        .participants
        .iter()
        .flat_map(|participant| &participant.files)
        .map(|file| file.path.clone())
        .collect()
}

fn case_paths(case: &Case) -> Vec<String> {
    case.sessions.iter().flat_map(session_paths).collect()
}

fn unreferenced_paths(library: &Library, candidates: Vec<String>) -> Vec<String> {
    let referenced: HashSet<&str> = library
        .cases
        .iter()
        .flat_map(|case| &case.sessions)
        .flat_map(|session| &session.participants)
        .flat_map(|participant| &participant.files)
        .map(|file| file.path.as_str())
        .collect();
    let mut unique = HashSet::new();
    candidates
        .into_iter()
        .filter(|path| !referenced.contains(path.as_str()) && unique.insert(path.clone()))
        .collect()
}

fn revoke_library_assets(app: &AppHandle, paths: &[String]) -> Option<String> {
    // Otherwise the next launch would allow these files again.
    let forgotten = crate::player_files::forget(app, paths);
    let scope = app.asset_protocol_scope();
    let mut failures = 0usize;
    let mut first_error = None;
    for path in paths {
        if let Err(error) = scope.forbid_file(path) {
            failures += 1;
            first_error.get_or_insert_with(|| error.to_string());
        }
    }
    let playlist = forgotten.err().map(|error| {
        format!(
            "The Library entry was removed, but its files could not be taken off the Player's saved playlist: {error}"
        )
    });
    let access = (failures > 0).then(|| {
        format!(
            "The Library entry was removed, but playback access could not be revoked for {failures} file(s). Restart DepoAudio to reset access. First error: {}",
            first_error.as_deref().unwrap_or("unknown scope error")
        )
    });
    let warnings: Vec<String> = [access, playlist].into_iter().flatten().collect();
    (!warnings.is_empty()).then(|| warnings.join(" "))
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryMutationResult {
    pub changed: bool,
    pub warning: Option<String>,
}

pub(crate) fn playable_library_extension(path: &Path) -> Result<String, String> {
    let extension = path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "Library imports must have a supported audio extension".to_string())?;
    if matches!(
        extension.as_str(),
        "wav" | "mp3" | "flac" | "aac" | "ogg" | "opus" | "wma" | "m4a" | "aif" | "aiff"
    ) {
        Ok(extension)
    } else {
        Err(format!("Unsupported Library audio extension: {extension}"))
    }
}

#[tauri::command]
pub fn library_import_file(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    case_name: String,
    label: String,
) -> Result<LibraryMutationResult, String> {
    library_import_files_inner(&app, &state, vec![path], case_name, label)
}

/// Import a picker selection as one persistence transaction. Every source is
/// validated before the candidate library is mutated, and mutate_library only
/// publishes the candidate after its atomic disk write succeeds.
#[tauri::command]
pub fn library_import_files(
    app: AppHandle,
    state: State<'_, AppState>,
    paths: Vec<String>,
    case_name: String,
    label: String,
) -> Result<LibraryMutationResult, String> {
    library_import_files_inner(&app, &state, paths, case_name, label)
}

fn library_import_files_inner(
    app: &AppHandle,
    state: &State<'_, AppState>,
    paths: Vec<String>,
    case_name: String,
    label: String,
) -> Result<LibraryMutationResult, String> {
    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    if paths.is_empty() {
        return Err("Select at least one file".into());
    }
    if paths.len() > 1_000 {
        return Err("Too many files selected (maximum 1000)".into());
    }
    let sanitized_name = crate::helpers::sanitize_case_name(&case_name)?;
    let label_trimmed = label.trim().to_string();
    if label_trimmed.is_empty() {
        return Err("Label cannot be empty".into());
    }
    if label_trimmed.len() > 100 {
        return Err("Label is too long (max 100 characters)".into());
    }

    let scope = app.asset_protocol_scope();
    let sessions = paths
        .into_iter()
        .map(|path| {
            let canonical = fs::canonicalize(Path::new(&path))
                .map_err(|error| format!("Cannot resolve imported file: {error}"))?;
            crate::safety::check_file_safe(&canonical)?;
            if scope.is_forbidden(&canonical) {
                return Err(
                    "This path was removed from the Library during this app session and cannot be re-authorized. Copy the audio to a new path or restart DepoAudio before importing it again."
                        .into(),
                );
            }
            let extension = playable_library_extension(&canonical)?;
            let size = fs::metadata(&canonical)
                .map_err(|e| format!("Cannot inspect imported file: {e}"))?
                .len();
            let source_name = canonical
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("imported")
                .to_string();
            let path = canonical.to_string_lossy().to_string();
            Ok(Session {
                id: Uuid::new_v4().to_string(),
                date: crate::clock::date_ymd(&crate::clock::now_utc()),
                source_file: path.clone(),
                source_name,
                participants: vec![Participant {
                    label: label_trimmed.clone(),
                    files: vec![LibFile {
                        path,
                        format: extension,
                        size,
                    }],
                }],
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    let imported_paths: Vec<String> = sessions.iter().flat_map(session_paths).collect();

    mutate_library(app, state, move |lib| {
        let idx = crate::persistence::find_case_idx(&lib.cases, &sanitized_name);
        let case = if let Some(index) = idx {
            // Importing into an existing case re-activates it if archived —
            // the user is explicitly adding content, so it should be visible.
            lib.cases[index].archived = false;
            &mut lib.cases[index]
        } else {
            lib.cases.push(Case {
                id: Uuid::new_v4().to_string(),
                name: sanitized_name,
                created_at: crate::clock::rfc3339_library(&crate::clock::now_utc()),
                archived: false,
                sessions: vec![],
            });
            lib.cases
                .last_mut()
                .ok_or_else(|| "Failed to create library case".to_string())?
        };
        case.sessions.extend(sessions);
        Ok(())
    })?;

    let mut failures = 0usize;
    let mut first_error = None;
    for path in imported_paths {
        if let Err(error) = scope.allow_file(&path) {
            failures += 1;
            first_error.get_or_insert_with(|| error.to_string());
        }
    }
    Ok(LibraryMutationResult {
        changed: true,
        warning: (failures > 0).then(|| {
            format!(
                "The audio was imported, but {failures} file(s) could not be authorized for playback. Restart DepoAudio to rebuild access from the Library. First error: {}",
                first_error.unwrap_or_else(|| "unknown asset-scope error".into())
            )
        }),
    })
}

// ── Prefs commands ────────────────────────────────────────────────────────────

#[tauri::command]
pub fn prefs_get(_app: AppHandle, state: State<'_, AppState>) -> Result<Prefs, String> {
    prefs_ready(&state)?;
    let prefs = state.prefs.lock().unwrap_or_else(|e| e.into_inner());
    Ok(prefs.clone())
}

#[tauri::command]
pub fn prefs_set(app: AppHandle, state: State<'_, AppState>, patch: serde_json::Value) -> Result<bool, String> {
    prefs_ready(&state)?;
    let mut current = state.prefs.lock().unwrap_or_else(|e| e.into_inner());
    let candidate = crate::persistence::merge_prefs(&current, patch)?;
    let json = serde_json::to_string_pretty(&candidate).map_err(|e| format!("Failed to serialize preferences: {e}"))?;
    let path = prefs_path(&app)?;
    crate::persistence::atomic_write(&path, json.as_bytes())?;
    *current = candidate;
    Ok(true)
}

// ── Local data commands (DA-07) ──────────────────────────────────────────────

fn app_data_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("Cannot resolve the app data folder: {e}"))
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDataInfo {
    pub app_data_dir: String,
    pub items: Vec<crate::localdata::StoredItem>,
    /// Whether the library loaded. When it did not, export is unavailable but
    /// "Clear all DepoAudio data" still works and starts a fresh library.
    pub library_readable: bool,
}

/// Where DepoAudio keeps its files and which of them exist now. Paths are
/// shown in Settings so a person can find and check them.
#[tauri::command]
pub fn local_data_info_cmd(app: AppHandle, state: State<'_, AppState>) -> Result<LocalDataInfo, String> {
    let dir = app_data_dir(&app)?;
    Ok(LocalDataInfo {
        app_data_dir: dir.to_string_lossy().to_string(),
        items: crate::localdata::stored_items(&dir),
        library_readable: library_ready(&state).is_ok(),
    })
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDataClearResult {
    pub removed: usize,
    pub warning: Option<String>,
}

/// Remove DepoAudio's own files from app data (library, settings, unfinished
/// saves, legacy model files) and reset the in-memory library and settings.
/// Only exact DepoAudio file names are removed; no path recorded in the
/// library is ever deleted, so recordings, outputs and backups stay.
/// Leftover temporary audio copies are swept afterwards, off the main thread
/// and with no lock held, since a large or busy leftover can take a while.
#[tauri::command]
pub async fn local_data_clear_cmd(app: AppHandle, state: State<'_, AppState>) -> Result<LocalDataClearResult, String> {
    let ClearedAppData {
        removed,
        mut failed,
        warning: library_warning,
    } = clear_app_data_locked(&app, &state)?;
    // Leftover temporary audio copies from runs that are no longer open; this
    // run's own folder (a Scan or waveform may be using it) is kept.
    let sweep = tauri::async_runtime::spawn_blocking(crate::workdir::sweep_now)
        .await
        .map_err(|e| format!("Could not clear the temporary audio folder: {e}"))?;
    failed.extend(sweep.failed);

    let mut warning = library_warning;
    if !failed.is_empty() {
        let names: Vec<&str> = failed.iter().map(|(name, _)| name.as_str()).collect();
        let reason = &failed[0].1;
        let message = format!(
            "{} file(s) could not be removed ({}; first reason: {reason}). Close other programs that may have them open, then try again.",
            names.len(),
            names.join(", ")
        );
        warning = Some(match warning {
            Some(existing) => format!("{message} {existing}"),
            None => message,
        });
    }
    Ok(LocalDataClearResult { removed, warning })
}

struct ClearedAppData {
    removed: usize,
    /// (name, reason) for each file that could not be removed.
    failed: Vec<(String, String)>,
    /// A library access warning, if any.
    warning: Option<String>,
}

/// The part of "Clear all DepoAudio data" that runs under the conversion
/// commit, library and settings locks.
fn clear_app_data_locked(app: &AppHandle, state: &AppState) -> Result<ClearedAppData, String> {
    let dir = app_data_dir(app)?;
    // Same lock order as a conversion's commit. With both held, no conversion
    // can be committing; one still running is refused below, and advancing
    // the epoch cancels any job of an earlier batch that starts afterwards,
    // so nothing writes the old Library back after this clear.
    let _commit = state.conversion_commit.lock().unwrap_or_else(|e| e.into_inner());
    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    refuse_clear_while_converting(&state.active_conversions)?;
    advance_conversion_epoch(&state.conversion_epoch);
    let mut library = state.library.lock().unwrap_or_else(|e| e.into_inner());
    let mut prefs = state.prefs.lock().unwrap_or_else(|e| e.into_inner());

    let outcome = crate::localdata::clear_app_data_in(&dir);
    let failed = |name: &str| outcome.failed.iter().any(|(failed, _)| failed == name);

    let mut warning = None;
    if !failed("library.json") {
        let paths: Vec<String> = library.cases.iter().flat_map(case_paths).collect();
        *library = Library::default();
        *state.library_load_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
        warning = revoke_library_assets(app, &unreferenced_paths(&library, paths));
    }
    if !failed("prefs.json") {
        *prefs = Prefs::default();
        *state.prefs_load_error.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
    Ok(ClearedAppData {
        removed: outcome.removed.len(),
        failed: outcome.failed,
        warning,
    })
}

/// Write a backup zip of the library plus the transcripts and bookmarks the
/// frontend passes in. The zip is always a new file.
#[tauri::command]
pub fn local_data_export_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    transcripts: serde_json::Value,
    bookmarks: serde_json::Value,
) -> Result<crate::localdata::BackupCounts, String> {
    let path = std::path::PathBuf::from(path);
    if !crate::localdata::is_zip_path(&path) {
        return Err("Choose a file name that ends in .zip".into());
    }
    library_ready(&state)?;
    let library = state.library.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let (zip, counts) = crate::localdata::build_backup(
        &library,
        &transcripts,
        &bookmarks,
        &app.package_info().version.to_string(),
        &crate::clock::now_utc(),
    )?;
    crate::localdata::write_new_file(&path, &zip)?;
    Ok(counts)
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDataImportResult {
    #[serde(flatten)]
    pub report: crate::localdata::MergeReport,
    /// Imported Library files that are not on this computer, or are not a
    /// regular, playable audio file once symlinks are followed. Their entries
    /// are kept.
    pub files_unavailable: usize,
    /// Imported Library files that are on this computer but whose playback
    /// access was removed earlier in this app session (Clear all or a Library
    /// delete), or could not be granted. A restart restores playback.
    pub files_need_restart: usize,
    /// Returned for the frontend to restore into web view storage.
    pub transcripts: serde_json::Value,
    pub bookmarks: serde_json::Value,
}

/// Read a DepoAudio backup and add its cases and sessions to the library.
/// Nothing already in the library is removed or replaced.
#[tauri::command]
pub fn local_data_import_cmd(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<LocalDataImportResult, String> {
    let path = Path::new(&path);
    let size = fs::metadata(path)
        .map_err(|e| format!("Cannot read the backup file: {}", e.kind()))?
        .len();
    if size > crate::localdata::MAX_BACKUP_BYTES {
        return Err("This file is larger than any DepoAudio backup (64 MB).".into());
    }
    let bytes = fs::read(path).map_err(|e| format!("Cannot read the backup file: {}", e.kind()))?;
    let backup = crate::localdata::parse_backup(&bytes)?;

    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    let (report, added_paths) = mutate_library(&app, &state, move |lib| {
        crate::localdata::merge_library(lib, backup.library)
    })?;

    let scope = app.asset_protocol_scope();
    let access = crate::localdata::authorize_playback(
        added_paths,
        |path| scope.is_forbidden(path),
        |path| scope.allow_file(path).map_err(|error| error.to_string()),
    );
    Ok(LocalDataImportResult {
        report,
        files_unavailable: access.unavailable,
        files_need_restart: access.need_restart,
        transcripts: backup.transcripts,
        bookmarks: backup.bookmarks,
    })
}

// ── Shell / opener commands ───────────────────────────────────────────────────

#[tauri::command]
pub fn show_in_folder(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().reveal_item_in_dir(&path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn diagnostic_ffmpeg_version_keeps_only_the_version_token() {
        let output = b"ffmpeg version n7.1.1-20250301 Copyright (c) 2000-2025 the FFmpeg developers\n\
built with gcc 14\nconfiguration: --prefix=/Users/reporter/ffmpeg --enable-shared\n";
        assert_eq!(diagnostic_ffmpeg_version(output).as_deref(), Some("n7.1.1-20250301"));
        assert_eq!(
            diagnostic_ffmpeg_version(b"ffmpeg version 7.1.1 Copyright").as_deref(),
            Some("7.1.1")
        );
    }

    #[test]
    fn diagnostic_ffmpeg_version_never_returns_a_path() {
        for output in [
            &b"ffmpeg version /Users/reporter/Case 123/ffmpeg Copyright"[..],
            b"ffmpeg version C:\\Users\\reporter\\ffmpeg.exe Copyright",
            b"ffmpeg version 7.1:/opt/build Copyright",
            b"configuration: --prefix=/usr/local\nffmpeg version 7.1",
            b"",
        ] {
            let version = diagnostic_ffmpeg_version(output);
            assert!(
                version
                    .as_deref()
                    .is_none_or(|v| !v.contains('/') && !v.contains('\\') && !v.contains(':')),
                "{version:?}"
            );
        }
        let long = format!("ffmpeg version {} Copyright", "a".repeat(65));
        assert_eq!(diagnostic_ffmpeg_version(long.as_bytes()), None);
    }

    fn session(id: &str, path: &str) -> Session {
        Session {
            id: id.into(),
            date: String::new(),
            source_file: path.into(),
            source_name: path.into(),
            participants: vec![Participant {
                label: "Speaker".into(),
                files: vec![LibFile {
                    path: path.into(),
                    format: "wav".into(),
                    size: 1,
                }],
            }],
        }
    }

    #[test]
    fn clear_all_is_refused_while_a_conversion_runs() {
        let active = AtomicUsize::new(0);
        assert!(refuse_clear_while_converting(&active).is_ok());
        {
            let _first = ActiveConversion::start(&active);
            let _second = ActiveConversion::start(&active);
            assert_eq!(
                refuse_clear_while_converting(&active).unwrap_err(),
                CLEAR_WHILE_CONVERTING
            );
        }
        // Every way out of `convert` drops the guard, including an early
        // return or a panic.
        let _ = std::panic::catch_unwind(|| {
            let _guard = ActiveConversion::start(&active);
            panic!("conversion failed");
        });
        assert_eq!(active.load(Ordering::Acquire), 0);
        assert!(refuse_clear_while_converting(&active).is_ok());
    }

    #[test]
    fn library_import_extension_allowlist_is_audio_only() {
        for path in ["recording.wav", "recording.MP3", "recording.aiff", "recording.opus"] {
            assert!(playable_library_extension(Path::new(path)).is_ok(), "rejected {path}");
        }
        for path in ["secrets.txt", "library.json", "no-extension", "recording.ftr"] {
            assert!(playable_library_extension(Path::new(path)).is_err(), "accepted {path}");
        }
    }

    #[test]
    fn asset_revocation_keeps_paths_still_referenced_elsewhere() {
        let shared = "C:\\audio\\shared.wav";
        let unique = "C:\\audio\\unique.wav";
        let library = Library {
            version: 1,
            cases: vec![Case {
                id: "remaining".into(),
                name: "Remaining".into(),
                created_at: String::new(),
                archived: false,
                sessions: vec![session("s2", shared)],
            }],
        };

        assert_eq!(
            unreferenced_paths(&library, vec![shared.into(), unique.into(), unique.into()]),
            vec![unique.to_string()]
        );
    }
}
