use std::sync::Mutex;

use serde::{Deserialize, Serialize};

// ── Conversion types ─────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FormatInfo {
    pub key: String,
    pub name: String,
    pub vendor: String,
    pub status: String,
    pub handler: String,
    pub channels: Option<String>,
    pub note: Option<String>,
    /// Lower-case file extensions, without the dot, that name this format.
    pub extensions: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConvertJob {
    pub id: String,
    /// Generation returned by `begin_conversion_batch_cmd`. A cancel bumps the
    /// backend epoch, making every command from the old batch fail closed even
    /// if it was already queued in the IPC runtime.
    #[serde(default)]
    pub cancel_generation: u64,
    pub src_path: String,
    pub out_dir: String,
    pub mode: String,
    pub format: String,
    /// Output sample rate in Hz, or "source" (WAV and FLAC only) for the
    /// recording's own rate.
    pub rate: String,
    /// MP3 encoding bitrate in kbps (128, 192, or 320). Ignored for non-MP3 output.
    #[serde(default = "default_mp3_bitrate")]
    pub mp3_bitrate: u32,
    /// WAV bit depth, 16 or 24. Ignored for other formats.
    #[serde(default = "default_wav_bits")]
    pub wav_bits: u32,
    pub labels: Vec<String>,
    pub chan_vols: Vec<f64>,
    pub normalize: bool,
    pub trim: bool,
    pub fade: bool,
    pub fade_dur: f64,
    pub hpf: bool,
    pub case_name: Option<String>,
    // Retired learned-model fields remain on the wire so old preferences and
    // queued jobs deserialize safely. DepoAudio forces them false and rejects a
    // request that attempts to enable one.
    #[serde(default)]
    pub denoise: bool,
    /// Historical selector retained for preference compatibility only.
    #[serde(default = "default_denoise_quality")]
    pub denoise_quality: String,
    #[serde(default)]
    pub auto_level: bool,
    #[serde(default)]
    pub declip: bool,
    #[serde(default)]
    pub enhance: bool,
    #[serde(default)]
    pub dereverb: bool,
    // Advanced processing settings (from Settings panel)
    #[serde(default = "default_hpf_cutoff")]
    pub hpf_cutoff: f64,
    #[serde(default = "default_normalize_lufs")]
    pub normalize_lufs: f64,
    #[serde(default = "default_normalize_tp")]
    pub normalize_tp: f64,
    #[serde(default = "default_silence_thresh")]
    pub silence_thresh: f64,
    #[serde(default = "default_ffmpeg_timeout")]
    pub ffmpeg_timeout: u32,
    #[serde(default = "default_max_file_size_gb")]
    pub max_file_size_gb: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OutputFile {
    pub name: String,
    pub path: String,
    pub size: u64,
}

/// Stable internal sentinel used to distinguish an intentional user cancel
/// from a conversion failure. The command layer maps it to the dedicated
/// `convert:cancelled` event rather than presenting it as an error.
pub(crate) const CONVERSION_CANCELLED_MESSAGE: &str = "Conversion cancelled";

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    pub id: String,
    pub seconds: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phase: Option<String>,
    /// Source duration in seconds, when known — lets the UI render a real
    /// percentage instead of an indeterminate bar during encoding.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<f64>,
}

// ── Scan types ───────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisResult {
    pub channels: u32,
    pub duration: f64,
    pub sample_rate: u32,
    pub per_channel_lufs: Vec<f64>,
    pub per_channel_peak: Vec<f64>,
    pub has_clipping: bool,
    pub needs_leveling: bool,
    pub needs_denoise: bool,
    pub is_narrowband: bool,
    pub channel_gains: Vec<f64>,
    pub recommendations: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DoneEvent {
    pub id: String,
    pub files: Vec<OutputFile>,
    /// Non-fatal post-conversion issue, such as protected/read-only library
    /// storage. The audio files remain valid and must still be surfaced.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warning: Option<String>,
    /// Lets the frontend route storage warnings to its persistent protection
    /// banner without misclassifying a playback-scope warning as corruption.
    #[serde(default)]
    pub library_warning: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ErrorEvent {
    pub id: String,
    pub message: String,
}

// ── Library types ─────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibFile {
    pub path: String,
    pub format: String,
    pub size: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Participant {
    pub label: String,
    pub files: Vec<LibFile>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub date: String,
    pub source_file: String,
    pub source_name: String,
    pub participants: Vec<Participant>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Case {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub archived: bool,
    pub sessions: Vec<Session>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct Library {
    pub version: u32,
    pub cases: Vec<Case>,
}

// ── Prefs ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Prefs {
    pub theme: String,
    pub mode: String,
    pub format: String,
    pub rate: String,
    #[serde(default = "default_mp3_bitrate")]
    pub mp3_bitrate: u32,
    #[serde(default = "default_wav_bits")]
    pub wav_bits: u32,
    pub out_dir: String,
    pub labels: Vec<String>,
    pub chan_vols: Vec<f64>,
    pub normalize: bool,
    pub trim: bool,
    pub fade: bool,
    pub fade_dur: f64,
    pub hpf: bool,
    // Retired learned-model preferences retained for safe migration only.
    #[serde(default)]
    pub denoise: bool,
    #[serde(default = "default_denoise_quality")]
    pub denoise_quality: String,
    #[serde(default)]
    pub auto_level: bool,
    #[serde(default)]
    pub declip: bool,
    #[serde(default)]
    pub enhance: bool,
    #[serde(default)]
    pub dereverb: bool,
    // Advanced settings
    #[serde(default = "default_hpf_cutoff")]
    pub hpf_cutoff: f64,
    #[serde(default = "default_normalize_lufs")]
    pub normalize_lufs: f64,
    #[serde(default = "default_normalize_tp")]
    pub normalize_tp: f64,
    #[serde(default = "default_silence_thresh")]
    pub silence_thresh: f64,
    #[serde(default = "default_fade_dur_setting")]
    pub default_fade_dur: f64,
    #[serde(default = "default_ffmpeg_timeout")]
    pub ffmpeg_timeout: u32,
    #[serde(default = "default_max_scan_depth")]
    pub max_scan_depth: u32,
    #[serde(default = "default_max_file_size_gb")]
    pub max_file_size_gb: f64,
    /// Startup output format; empty string means "remember last used".
    #[serde(default)]
    pub default_output_format: String,
    /// Startup output mode; empty string means "remember last used".
    #[serde(default)]
    pub default_output_mode: String,
    /// System-wide Player keys ("Playback keys while typing elsewhere").
    /// Off by default; a preferences file from an earlier version loads off.
    #[serde(default)]
    pub playback_keys: PlaybackKeysPrefs,
}

/// Which keys control the Player while another app has focus. The frontend
/// validates keys before saving and again after loading; this side only keeps
/// the shape, so an old or hand-edited file can never turn the keys on by
/// accident (missing or non-true `enabled` stays off).
#[derive(Debug, Serialize, Deserialize, Clone, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct PlaybackKeysPrefs {
    pub enabled: bool,
    pub hold_to_play: bool,
    /// Action id ("back", "playPause", "forward", "slower", "faster") to a
    /// global-shortcut accelerator such as "F14" or "Control+Alt+KeyP".
    pub bindings: std::collections::BTreeMap<String, String>,
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            theme: "system".into(),
            mode: "stereo".into(),
            format: "wav".into(),
            rate: "48000".into(),
            mp3_bitrate: 192,
            wav_bits: default_wav_bits(),
            out_dir: "".into(),
            labels: vec![
                "Microphone 1".into(),
                "Microphone 2".into(),
                "Microphone 3".into(),
                "Microphone 4".into(),
            ],
            chan_vols: vec![1.0, 1.0, 1.0, 1.0],
            normalize: false,
            trim: false,
            fade: false,
            fade_dur: 0.5,
            hpf: false,
            denoise: false,
            denoise_quality: "fast".into(),
            auto_level: false,
            declip: false,
            enhance: false,
            dereverb: false,
            hpf_cutoff: 80.0,
            normalize_lufs: -16.0,
            normalize_tp: -1.5,
            silence_thresh: -50.0,
            default_fade_dur: 0.5,
            ffmpeg_timeout: 300,
            max_scan_depth: 5,
            max_file_size_gb: 2.0,
            default_output_format: "".into(),
            default_output_mode: "".into(),
            playback_keys: PlaybackKeysPrefs::default(),
        }
    }
}

fn default_denoise_quality() -> String {
    "fast".into()
}
/// Default MP3 bitrate (kbps). Matches the historical fixed 192 kbps output.
fn default_mp3_bitrate() -> u32 {
    192
}
/// Default WAV bit depth: what every earlier version wrote.
fn default_wav_bits() -> u32 {
    16
}
fn default_hpf_cutoff() -> f64 {
    80.0
}
fn default_normalize_lufs() -> f64 {
    -16.0
}
fn default_normalize_tp() -> f64 {
    -1.5
}
fn default_silence_thresh() -> f64 {
    -50.0
}
fn default_fade_dur_setting() -> f64 {
    0.5
}
fn default_ffmpeg_timeout() -> u32 {
    300
}
fn default_max_scan_depth() -> u32 {
    5
}
fn default_max_file_size_gb() -> f64 {
    2.0
}

// ── App state ─────────────────────────────────────────────────────────────────

pub struct AppState {
    pub library: Mutex<Library>,
    pub prefs: Mutex<Prefs>,
    /// Set until startup has loaded the on-disk library successfully. A real
    /// load error remains here so later mutations fail closed instead of
    /// overwriting the unreadable file with an empty default library.
    pub library_load_error: Mutex<Option<String>>,
    /// Same fail-closed guard for preferences. Without it, a corrupt prefs file
    /// is replaced by UI defaults as soon as the debounce fires.
    pub prefs_load_error: Mutex<Option<String>>,
    /// Scan cancellation epoch. A scan snapshots the value when it starts and
    /// aborts once it no longer matches; `cancel_scan_cmd` bumps it. Arc so
    /// each scan's context, and the cancel check it hands to source
    /// preparation, holds its own handle.
    pub scan_epoch: std::sync::Arc<std::sync::atomic::AtomicU64>,
    /// Conversion cancellation epoch. Each batch snapshots one generation;
    /// canceling advances the epoch so the active job and any stale queued IPC
    /// requests observe cancellation without sharing process handles.
    pub conversion_epoch: std::sync::Arc<std::sync::atomic::AtomicU64>,
    /// Serializes batch-generation changes with the final library/scope commit.
    /// Once a cancel command returns, no older conversion can still commit.
    pub conversion_commit: Mutex<()>,
    /// Serializes Library metadata changes that also alter asset-protocol
    /// authorization, preventing delete/re-import scope races.
    pub library_asset_commit: Mutex<()>,
    /// `convert` commands running now; "Clear all DepoAudio data" refuses
    /// while this is above zero.
    pub active_conversions: std::sync::atomic::AtomicUsize,
    /// Deduplicated, cancellable waveform requests and their bounded LRU.
    pub waveform: crate::waveform::WaveformState,
    /// The one merge or sync detection that may run, and its cancel flag.
    pub(crate) merge: crate::merge::MergeSlot,
    /// The one download from a link that may run at a time.
    pub(crate) url_import: crate::url_import::DownloadSlot,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            library: Mutex::new(Library::default()),
            prefs: Mutex::new(Prefs::default()),
            library_load_error: Mutex::new(Some("not initialized".into())),
            prefs_load_error: Mutex::new(Some("not initialized".into())),
            scan_epoch: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0)),
            conversion_epoch: std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0)),
            conversion_commit: Mutex::new(()),
            library_asset_commit: Mutex::new(()),
            active_conversions: std::sync::atomic::AtomicUsize::new(0),
            waveform: crate::waveform::WaveformState::default(),
            merge: crate::merge::MergeSlot::default(),
            url_import: crate::url_import::DownloadSlot::default(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Wire-contract characterization: the frontend sends camelCase JSON and
    // relies on these defaults for fields older frontends omit. Breaking
    // either breaks every installed client at IPC time.

    #[test]
    fn convert_job_fills_defaults_for_omitted_fields() {
        let j: ConvertJob = serde_json::from_value(serde_json::json!({
            "id": "t", "srcPath": "/in.wav", "outDir": "", "mode": "stereo",
            "format": "wav", "rate": "48000", "labels": [], "chanVols": [],
            "normalize": false, "trim": false, "fade": false, "fadeDur": 0.5,
            "hpf": false, "caseName": null,
        }))
        .expect("minimal job deserializes");
        assert_eq!(j.cancel_generation, 0);
        assert_eq!(j.mp3_bitrate, 192);
        assert_eq!(j.wav_bits, 16);
        assert_eq!(j.denoise_quality, "fast");
        assert!(!j.denoise && !j.auto_level && !j.declip && !j.enhance && !j.dereverb);
        assert_eq!(j.hpf_cutoff, 80.0);
        assert_eq!(j.normalize_lufs, -16.0);
        assert_eq!(j.normalize_tp, -1.5);
        assert_eq!(j.silence_thresh, -50.0);
        assert_eq!(j.ffmpeg_timeout, 300);
        assert_eq!(j.max_file_size_gb, 2.0);
    }

    #[test]
    fn prefs_defaults_are_the_documented_out_of_box_experience() {
        let p = Prefs::default();
        assert_eq!(p.theme, "system");
        assert_eq!(p.mode, "stereo");
        assert_eq!(p.format, "wav");
        assert_eq!(p.rate, "48000");
        assert_eq!(p.mp3_bitrate, 192);
        assert_eq!(p.wav_bits, 16);
        assert_eq!(
            p.labels,
            vec!["Microphone 1", "Microphone 2", "Microphone 3", "Microphone 4"]
        );
        assert_eq!(p.chan_vols, vec![1.0; 4]);
        // Empty string = "remember last used" sentinel for startup format/mode
        assert_eq!(p.default_output_format, "");
        assert_eq!(p.default_output_mode, "");
    }

    #[test]
    fn prefs_serialize_as_camel_case() {
        let v = serde_json::to_value(Prefs::default()).unwrap();
        // Spot-check the rename policy on multi-word fields
        assert!(v.get("mp3Bitrate").is_some());
        assert!(v.get("outDir").is_some());
        assert!(v.get("defaultOutputFormat").is_some());
        assert!(v.get("mp3_bitrate").is_none());
    }

    #[test]
    fn prefs_from_older_versions_still_load() {
        // A prefs.json written before the AI/advanced fields existed must
        // still deserialize (all newer fields have serde defaults)
        let p: Prefs = serde_json::from_value(serde_json::json!({
            "theme": "dark", "mode": "split", "format": "mp3", "rate": "44100",
            "outDir": "/out", "labels": ["A"], "chanVols": [1.0],
            "normalize": true, "trim": false, "fade": false, "fadeDur": 0.5, "hpf": false,
        }))
        .expect("v0.6-era prefs deserialize");
        assert_eq!(p.theme, "dark");
        assert_eq!(p.mp3_bitrate, 192);
        assert_eq!(p.max_scan_depth, 5);
    }

    #[test]
    fn scan_result_sends_only_what_scan_observes() {
        // The Scan result as the frontend receives it: level, peak, clipping,
        // sample-rate and gain observations, and nothing from the retired
        // learned-model analysis (turns, quality score, speaker count, speech
        // ratio), which was always empty.
        let observed: AnalysisResult = serde_json::from_value(serde_json::json!({
            "channels": 2, "duration": 12.5, "sampleRate": 8000,
            "perChannelLufs": [-20.0, -32.0], "perChannelPeak": [-1.0, 0.0],
            "hasClipping": true, "needsLeveling": true, "needsDenoise": false,
            "isNarrowband": true, "channelGains": [1.0, 2.0],
            "recommendations": ["12.0 dB spread across channels — auto-leveling recommended"],
        }))
        .expect("a Scan result made only of observations deserializes");
        let wire = serde_json::to_value(&observed).unwrap();
        let mut keys: Vec<&str> = wire.as_object().unwrap().keys().map(String::as_str).collect();
        keys.sort_unstable();
        assert_eq!(
            keys,
            [
                "channelGains",
                "channels",
                "duration",
                "hasClipping",
                "isNarrowband",
                "needsDenoise",
                "needsLeveling",
                "perChannelLufs",
                "perChannelPeak",
                "recommendations",
                "sampleRate",
            ]
        );
        assert_eq!(wire["perChannelLufs"], serde_json::json!([-20.0, -32.0]));
        assert_eq!(wire["channelGains"], serde_json::json!([1.0, 2.0]));
    }

    #[test]
    fn library_json_shape_is_stable() {
        // The on-disk library.json shape: snake-free camelCase for Session/Case,
        // plain fields for LibFile/Participant
        let lib: Library = serde_json::from_value(serde_json::json!({
            "version": 1,
            "cases": [{
                "id": "c1", "name": "Smith", "createdAt": "2025-01-01T00:00:00Z",
                "archived": false,
                "sessions": [{
                    "id": "s1", "date": "2025-01-01",
                    "sourceFile": "/a.wav", "sourceName": "a.wav",
                    "participants": [{ "label": "Original",
                        "files": [{ "path": "/a.mp3", "format": "mp3", "size": 5 }] }]
                }]
            }]
        }))
        .expect("library.json deserializes");
        assert_eq!(lib.cases[0].sessions[0].participants[0].files[0].size, 5);
        let back = serde_json::to_value(&lib).unwrap();
        assert!(back["cases"][0].get("createdAt").is_some());
        assert!(back["cases"][0]["sessions"][0].get("sourceFile").is_some());
    }
}
