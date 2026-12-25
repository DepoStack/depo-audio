//! What the Player remembers about files between runs, and what it reads from
//! an export record.
//!
//! The web view may read only files the person opened, and that permission ends
//! with the app. `player.json` in the app data folder lists the playlist's
//! paths so the permission can be given back after a restart. The list is kept
//! here, not in the web view: a path is added only while the web view may
//! already read it, so a page can never use the list to reach another file.

use std::collections::HashSet;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::manifest::{manifest_path_for, MANIFEST_KIND};
use crate::types::AppState;

pub(crate) const PLAYER_FILE: &str = "player.json";
const MAX_PLAYER_BYTES: u64 = 4 * 1024 * 1024;
const MAX_PATHS: usize = 2000;
const MAX_RECORD_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Debug, Default, Serialize, Deserialize, PartialEq)]
struct PlayerFiles {
    paths: Vec<String>,
}

fn load(dir: &Path) -> Result<PlayerFiles, String> {
    crate::persistence::read_json_or_default(&dir.join(PLAYER_FILE), "Playlist", MAX_PLAYER_BYTES)
}

fn save(dir: &Path, paths: Vec<String>) -> Result<(), String> {
    let file = dir.join(PLAYER_FILE);
    // An empty playlist keeps no file: its paths can name a case.
    if paths.is_empty() {
        return match fs::remove_file(&file) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
                Err(format!("The saved playlist could not be removed: {}", error.kind()))
            }
            _ => Ok(()),
        };
    }
    let json = serde_json::to_vec(&PlayerFiles { paths }).map_err(|error| error.to_string())?;
    crate::persistence::atomic_write(&file, &json)
}

/// Replace the saved list with the paths `may_read` accepts.
fn remember_in(dir: &Path, paths: Vec<String>, may_read: impl Fn(&str) -> bool) -> Result<(), String> {
    let mut seen = HashSet::new();
    let kept = paths
        .into_iter()
        .filter(|path| seen.insert(path.clone()) && may_read(path))
        .take(MAX_PATHS)
        .collect();
    save(dir, kept)
}

/// The file a saved path leads to, when the Player may open it: a regular file
/// with an audio extension once symlinks are followed. `.bwf` is a WAV that
/// the Player opens and the Library does not.
fn resolve_player_file(path: &str) -> Option<PathBuf> {
    crate::localdata::resolve_playable_file(Path::new(path)).or_else(|| {
        let file = fs::canonicalize(path).ok()?;
        let bwf = file.extension()?.eq_ignore_ascii_case("bwf");
        (bwf && fs::metadata(&file).ok()?.is_file()).then_some(file)
    })
}

/// Allow each saved file that is still there, and return the paths that work.
fn restore_in(dir: &Path, allow: impl Fn(&Path) -> bool) -> Result<Vec<String>, String> {
    Ok(load(dir)?
        .paths
        .into_iter()
        .filter(|path| resolve_player_file(path).is_some_and(|file| allow(&file)))
        .collect())
}

fn forget_in(dir: &Path, removed: &[String]) -> Result<(), String> {
    let mut files = load(dir)?;
    let before = files.paths.len();
    let real = |path: &str| fs::canonicalize(path).unwrap_or_else(|_| PathBuf::from(path));
    let removed: HashSet<PathBuf> = removed.iter().map(|path| real(path)).collect();
    files.paths.retain(|path| !removed.contains(&real(path)));
    if files.paths.len() == before {
        return Ok(());
    }
    save(dir, files.paths)
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|error| format!("Cannot resolve app data directory: {error}"))
}

/// Take files removed from the Library off the saved playlist. The caller
/// holds `library_asset_commit`.
pub(crate) fn forget(app: &AppHandle, removed: &[String]) -> Result<(), String> {
    forget_in(&data_dir(app)?, removed)
}

#[tauri::command]
pub fn player_files_remember_cmd(app: AppHandle, state: State<'_, AppState>, paths: Vec<String>) -> Result<(), String> {
    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    let scope = app.asset_protocol_scope();
    remember_in(&data_dir(&app)?, paths, |path| scope.is_allowed(path))
}

#[tauri::command]
pub fn player_files_restore_cmd(app: AppHandle, state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let _asset_commit = state.library_asset_commit.lock().unwrap_or_else(|e| e.into_inner());
    let scope = app.asset_protocol_scope();
    // `is_allowed` last: a file removed from the Library in this run stays
    // forbidden even after `allow_file`.
    restore_in(&data_dir(&app)?, |file| {
        scope.allow_file(file).is_ok() && scope.is_allowed(file)
    })
}

// ── Channel names from an export record ──────────────────────────────────────

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecordedOutput {
    file_name: String,
    size_bytes: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecordedChannels {
    output: String,
    source_channel_count: Option<u32>,
    labels: Vec<String>,
}

#[derive(Deserialize)]
struct Record {
    kind: String,
    output: RecordedOutput,
    channel: RecordedChannels,
}

/// A label DepoAudio filled in, which names no one.
fn is_default_label(label: &str) -> bool {
    ["Microphone ", "Ch "].iter().any(|prefix| {
        label
            .strip_prefix(prefix)
            .is_some_and(|number| !number.is_empty() && number.chars().all(|c| c.is_ascii_digit()))
    })
}

/// The channel names in the export record beside `audio`, one per channel and
/// empty where the record has none. Empty when the record is missing, is for
/// another file, or is for an output that does not keep the source's channels.
fn recorded_channel_names(audio: &Path) -> Vec<String> {
    let read = || -> Option<Vec<String>> {
        let size = fs::metadata(audio).ok()?.len();
        let record_path = manifest_path_for(audio);
        if !fs::metadata(&record_path).ok()?.is_file() {
            return None;
        }
        let mut text = String::new();
        fs::File::open(record_path)
            .ok()?
            .take(MAX_RECORD_BYTES)
            .read_to_string(&mut text)
            .ok()?;
        let record: Record = serde_json::from_str(&text).ok()?;
        let labels = record.channel.labels;
        let ours = record.kind == MANIFEST_KIND
            && Some(record.output.file_name.as_str()) == audio.file_name()?.to_str()
            && record.output.size_bytes == size
            && record.channel.output == "all-channels"
            && record.channel.source_channel_count.map(|count| count as usize) == Some(labels.len());
        ours.then(|| {
            labels
                .into_iter()
                .map(|label| if is_default_label(&label) { String::new() } else { label })
                .collect()
        })
    };
    read().unwrap_or_default()
}

#[tauri::command]
pub fn recorded_channel_names_cmd(app: AppHandle, path: String) -> Vec<String> {
    if !app.asset_protocol_scope().is_allowed(&path) {
        return Vec::new();
    }
    recorded_channel_names(Path::new(&path))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    struct Dir(PathBuf);
    impl Dir {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!("depoaudio-player-{}", uuid::Uuid::new_v4().simple()));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
        fn file(&self, name: &str) -> String {
            let path = self.0.join(name);
            fs::write(&path, b"audio").unwrap();
            path.to_string_lossy().into_owned()
        }
    }
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn only_paths_the_web_view_may_already_read_are_remembered() {
        let dir = Dir::new();
        let (opened, never_opened) = (dir.file("opened.wav"), dir.file("private.wav"));
        remember_in(
            &dir.0,
            vec![opened.clone(), never_opened.clone(), opened.clone()],
            |path| path == opened,
        )
        .unwrap();
        assert_eq!(load(&dir.0).unwrap().paths, vec![opened.clone()]);
        assert_eq!(restore_in(&dir.0, |_| true).unwrap(), vec![opened]);
    }

    #[test]
    fn restore_allows_only_audio_files_that_are_still_there() {
        let dir = Dir::new();
        let (wav, bwf, text) = (dir.file("a.wav"), dir.file("b.BWF"), dir.file("notes.txt"));
        let gone = dir.0.join("gone.wav").to_string_lossy().into_owned();
        let folder = dir.0.join("folder.wav");
        fs::create_dir(&folder).unwrap();
        let all = vec![
            wav.clone(),
            text,
            gone,
            bwf.clone(),
            folder.to_string_lossy().into_owned(),
        ];
        remember_in(&dir.0, all, |_| true).unwrap();
        assert_eq!(restore_in(&dir.0, |_| true).unwrap(), vec![wav, bwf]);
        assert!(restore_in(&dir.0, |_| false).unwrap().is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn restore_refuses_an_audio_name_that_leads_to_another_kind_of_file() {
        let dir = Dir::new();
        let secret = dir.file("secret.txt");
        for name in ["link.wav", "link.bwf"] {
            let link = dir.0.join(name);
            std::os::unix::fs::symlink(&secret, &link).unwrap();
            remember_in(&dir.0, vec![link.to_string_lossy().into_owned()], |_| true).unwrap();
            assert!(restore_in(&dir.0, |_| true).unwrap().is_empty());
        }
    }

    #[test]
    fn an_empty_playlist_and_a_removed_library_file_leave_nothing_behind() {
        let dir = Dir::new();
        let (a, b) = (dir.file("a.wav"), dir.file("b.wav"));
        remember_in(&dir.0, vec![a.clone(), b.clone()], |_| true).unwrap();
        forget_in(&dir.0, std::slice::from_ref(&a)).unwrap();
        assert_eq!(load(&dir.0).unwrap().paths, vec![b.clone()]);
        forget_in(&dir.0, &[b]).unwrap();
        assert!(!dir.0.join(PLAYER_FILE).exists());
        remember_in(&dir.0, Vec::new(), |_| true).unwrap();
        assert!(restore_in(&dir.0, |_| true).unwrap().is_empty());
    }

    #[test]
    fn a_damaged_list_is_an_error_not_an_empty_playlist() {
        let dir = Dir::new();
        fs::write(dir.0.join(PLAYER_FILE), b"{not json").unwrap();
        assert!(restore_in(&dir.0, |_| true).is_err());
    }

    fn record(change: impl Fn(&mut serde_json::Value)) -> serde_json::Value {
        let mut value = json!({
            "kind": "depoaudio.export-manifest",
            "output": { "fileName": "a.wav", "sizeBytes": 5 },
            "channel": { "output": "all-channels", "sourceChannelCount": 3, "labels": ["Judge", "Microphone 2", "Ch 3"] },
        });
        change(&mut value);
        value
    }

    #[test]
    fn channel_names_come_only_from_this_files_own_record() {
        let dir = Dir::new();
        let audio = PathBuf::from(dir.file("a.wav"));
        assert!(recorded_channel_names(&audio).is_empty(), "no record");
        let names = |value: &serde_json::Value| {
            fs::write(manifest_path_for(&audio), value.to_string()).unwrap();
            recorded_channel_names(&audio)
        };
        assert_eq!(names(&record(|_| {})), ["Judge", "", ""]);
        assert!(names(&record(|r| r["output"]["sizeBytes"] = json!(6))).is_empty());
        assert!(names(&record(|r| r["output"]["fileName"] = json!("b.wav"))).is_empty());
        assert!(names(&record(|r| r["channel"]["output"] = json!("stereo-mix"))).is_empty());
        assert!(names(&record(|r| r["channel"]["sourceChannelCount"] = json!(4))).is_empty());
        assert!(names(&record(|r| r["kind"] = json!("other"))).is_empty());
        fs::write(manifest_path_for(&audio), b"{").unwrap();
        assert!(recorded_channel_names(&audio).is_empty());
    }
}
