//! "Check a file": does a file still have the SHA-256 its export record
//! states? Both files are only read. The record is untrusted input: its size
//! is limited, only the fields used here are read, and names from it are
//! cleaned before they are shown. It is not signed, so a match means only
//! that the file and the record agree.

use std::fs;
use std::io::{ErrorKind, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};

use crate::helpers::basename;
use crate::manifest::{self, MANIFEST_KIND, MANIFEST_VERSION, MERGE_MANIFEST_KIND, MERGE_MANIFEST_VERSION};

/// The largest record that is read. A real one is a few KB; a recording with
/// thousands of sessions stays well below this.
const MAX_RECORD_BYTES: u64 = 16 * 1024 * 1024;
const MAX_NAME_CHARS: usize = 255;
pub(crate) const CHECK_CANCELLED_MESSAGE: &str = "Check cancelled";

/// The newest check's cancel flag. A new check stops the one before it.
#[derive(Debug, Default)]
pub(crate) struct CheckSlot(Mutex<Arc<AtomicBool>>);

impl CheckSlot {
    pub(crate) fn start(&self) -> Arc<AtomicBool> {
        let flag = Arc::new(AtomicBool::new(false));
        let previous = std::mem::replace(&mut *self.0.lock().unwrap_or_else(|e| e.into_inner()), flag.clone());
        previous.store(true, Ordering::Relaxed);
        flag
    }

    pub(crate) fn cancel(&self) {
        self.0
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .store(true, Ordering::Relaxed);
    }
}

#[derive(Debug, Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum CheckOutcome {
    /// The file is the output the record describes.
    MatchesOutput,
    /// The file is a source the record says went into the output.
    MatchesSource,
    Different,
    NoRecord,
    /// Not readable as an export record, or a field in it is not valid.
    DamagedRecord,
    /// Written by a DepoAudio whose record version this one does not know.
    NewerRecord,
}

#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CheckResult {
    pub outcome: CheckOutcome,
    pub file_name: String,
    pub record_name: Option<String>,
    /// The name the record gives the matching file, or its output when
    /// nothing matched.
    pub recorded_name: Option<String>,
    /// The output's name in the record.
    pub output_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecordHeader {
    kind: String,
    manifest_version: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecordedFile {
    file_name: String,
    sha256: String,
}

#[derive(Deserialize)]
struct ConvertRecord {
    source: RecordedFile,
    output: RecordedFile,
}

#[derive(Deserialize)]
struct MergeRecord {
    sources: Vec<RecordedFile>,
    output: RecordedFile,
}

struct Record {
    output: RecordedFile,
    sources: Vec<RecordedFile>,
}

/// A name from a record, safe to show: no control or text-direction
/// characters, and no longer than a file name can be.
fn shown_name(name: &str) -> String {
    name.chars()
        .filter(|c| {
            !c.is_control()
                && !matches!(c, '\u{061C}' | '\u{200E}' | '\u{200F}' | '\u{2028}'..='\u{202E}' | '\u{2066}'..='\u{2069}')
        })
        .take(MAX_NAME_CHARS)
        .collect()
}

fn parse_record(bytes: &[u8]) -> Result<Record, CheckOutcome> {
    use CheckOutcome::{DamagedRecord, NewerRecord};
    let header: RecordHeader = serde_json::from_slice(bytes).map_err(|_| DamagedRecord)?;
    let known = match header.kind.as_str() {
        MANIFEST_KIND => MANIFEST_VERSION,
        MERGE_MANIFEST_KIND => MERGE_MANIFEST_VERSION,
        kind if kind.starts_with("depoaudio.") => return Err(NewerRecord),
        _ => return Err(DamagedRecord),
    };
    if header.manifest_version > u64::from(known) {
        return Err(NewerRecord);
    }
    if header.manifest_version != u64::from(known) {
        return Err(DamagedRecord);
    }
    let record = if header.kind == MANIFEST_KIND {
        serde_json::from_slice::<ConvertRecord>(bytes).map(|record| Record {
            output: record.output,
            sources: vec![record.source],
        })
    } else {
        serde_json::from_slice::<MergeRecord>(bytes).map(|record| Record {
            output: record.output,
            sources: record.sources,
        })
    }
    .map_err(|_| DamagedRecord)?;
    let valid = |file: &RecordedFile| {
        file.sha256.len() == 64 && file.sha256.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
    };
    if !valid(&record.output) || record.sources.is_empty() || !record.sources.iter().all(valid) {
        return Err(DamagedRecord);
    }
    Ok(record)
}

/// The outer error is a record that exists but could not be read, which says
/// nothing about whether it is damaged.
fn read_record(path: &Path) -> Result<Result<Record, CheckOutcome>, String> {
    use CheckOutcome::{DamagedRecord, NoRecord};
    let unreadable = |error: std::io::Error| format!("The export record could not be read: {error}");
    let info = match fs::metadata(path) {
        Ok(info) => info,
        // A long file name plus the record's ending can pass the system's
        // limit, so no such record can exist.
        Err(error) if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::InvalidFilename) => {
            return Ok(Err(NoRecord))
        }
        Err(error) => return Err(unreadable(error)),
    };
    // Checked before opening: opening a pipe or a device can wait forever.
    if !info.is_file() || info.len() > MAX_RECORD_BYTES {
        return Ok(Err(DamagedRecord));
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|file| file.take(MAX_RECORD_BYTES + 1).read_to_end(&mut bytes))
        .map_err(unreadable)?;
    if bytes.len() as u64 > MAX_RECORD_BYTES {
        return Ok(Err(DamagedRecord));
    }
    Ok(parse_record(&bytes))
}

/// Compare `path` with its export record: `record`, or the one beside it.
/// Err is for a file or a record that cannot be read, and for a cancel.
pub(crate) fn check_file(
    path: &Path,
    record: Option<PathBuf>,
    cancelled: &dyn Fn() -> bool,
    progress: &mut dyn FnMut(u8),
) -> Result<CheckResult, String> {
    let info = fs::metadata(path).map_err(|error| format!("The file could not be read: {error}"))?;
    if !info.is_file() {
        return Err("Choose a file, not a folder.".into());
    }
    let record_path = record.unwrap_or_else(|| manifest::manifest_path_for(path));
    let mut result = CheckResult {
        outcome: CheckOutcome::NoRecord,
        file_name: basename(&path.to_string_lossy()),
        record_name: None,
        recorded_name: None,
        output_name: None,
    };
    let record = match read_record(&record_path)? {
        Ok(record) => record,
        Err(outcome) => {
            result.outcome = outcome;
            if outcome != CheckOutcome::NoRecord {
                result.record_name = Some(basename(&record_path.to_string_lossy()));
            }
            return Ok(result);
        }
    };
    result.record_name = Some(basename(&record_path.to_string_lossy()));

    let mut last = None;
    let hashed = manifest::sha256_file_with(path, cancelled, &mut |done| {
        let percent = (done.saturating_mul(100) / info.len().max(1)).min(100) as u8;
        if last != Some(percent) {
            last = Some(percent);
            progress(percent);
        }
    });
    if cancelled() {
        return Err(CHECK_CANCELLED_MESSAGE.into());
    }
    let (sha256, _) = hashed?;
    let (outcome, matching) = if record.output.sha256 == sha256 {
        (CheckOutcome::MatchesOutput, &record.output)
    } else if let Some(source) = record.sources.iter().find(|source| source.sha256 == sha256) {
        (CheckOutcome::MatchesSource, source)
    } else {
        (CheckOutcome::Different, &record.output)
    };
    result.outcome = outcome;
    result.recorded_name = Some(shown_name(&matching.file_name));
    result.output_name = Some(shown_name(&record.output.file_name));
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    struct Dir(PathBuf);

    impl Dir {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!("depoaudio_check_{}", uuid::Uuid::new_v4().simple()));
            fs::create_dir(&path).unwrap();
            Self(path)
        }

        fn write(&self, name: &str, bytes: &[u8]) -> PathBuf {
            let path = self.0.join(name);
            fs::write(&path, bytes).unwrap();
            path
        }
    }

    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn sha(path: &Path) -> String {
        manifest::sha256_file(path, &|| false).unwrap().0
    }

    fn check(path: &Path, record: Option<&Path>) -> CheckResult {
        check_file(path, record.map(Path::to_path_buf), &|| false, &mut |_| {}).unwrap()
    }

    /// An output, its source, and the Convert record between them.
    fn converted(dir: &Dir) -> (PathBuf, PathBuf, Value) {
        let source = dir.write("room4.trm", b"source audio");
        let output = dir.write("room4.wav", b"output audio");
        let record = json!({
            "kind": MANIFEST_KIND,
            "manifestVersion": 1,
            "source": { "fileName": "room4.trm", "sha256": sha(&source), "sizeBytes": 12 },
            "output": { "fileName": "room4.wav", "sha256": sha(&output), "sizeBytes": 12 },
        });
        dir.write("room4.wav.depoaudio.json", record.to_string().as_bytes());
        (source, output, record)
    }

    #[test]
    fn a_match_and_one_changed_byte_leave_both_files_alone() {
        let dir = Dir::new();
        let (_, output, _) = converted(&dir);
        let record = manifest::manifest_path_for(&output);
        let before = (fs::read(&output).unwrap(), fs::read(&record).unwrap());
        let result = check(&output, None);
        assert_eq!(result.outcome, CheckOutcome::MatchesOutput);
        assert_eq!(result.record_name.as_deref(), Some("room4.wav.depoaudio.json"));
        assert_eq!((fs::read(&output).unwrap(), fs::read(&record).unwrap()), before);

        fs::write(&output, b"output audiO").unwrap();
        let result = check(&output, None);
        assert_eq!(result.outcome, CheckOutcome::Different);
        assert_eq!(result.recorded_name.as_deref(), Some("room4.wav"));
    }

    #[test]
    fn a_renamed_file_and_the_source_match_a_chosen_record() {
        let dir = Dir::new();
        let (source, output, _) = converted(&dir);
        let record = manifest::manifest_path_for(&output);
        let renamed = dir.0.join("exhibit 12.wav");
        fs::rename(&output, &renamed).unwrap();
        assert_eq!(check(&renamed, None).outcome, CheckOutcome::NoRecord);
        let result = check(&renamed, Some(&record));
        assert_eq!(result.outcome, CheckOutcome::MatchesOutput);
        assert_eq!(result.file_name, "exhibit 12.wav");
        assert_eq!(result.recorded_name.as_deref(), Some("room4.wav"));

        let result = check(&source, Some(&record));
        assert_eq!(result.outcome, CheckOutcome::MatchesSource);
        assert_eq!(result.recorded_name.as_deref(), Some("room4.trm"));
        assert_eq!(result.output_name.as_deref(), Some("room4.wav"));
    }

    #[test]
    fn every_source_of_a_merge_is_checked() {
        let dir = Dir::new();
        let (first, output, _) = converted(&dir);
        let second = dir.write("backup.wav", b"second source");
        let file = |path: &Path| json!({ "fileName": basename(&path.to_string_lossy()), "sha256": sha(path) });
        let record = json!({
            "kind": MERGE_MANIFEST_KIND,
            "manifestVersion": 1,
            "sources": [file(&first), file(&second)],
            "output": file(&output),
        });
        let record = dir.write("merge.json", record.to_string().as_bytes());
        let result = check(&second, Some(&record));
        assert_eq!(result.outcome, CheckOutcome::MatchesSource);
        assert_eq!(result.recorded_name.as_deref(), Some("backup.wav"));
        assert_eq!(check(&output, Some(&record)).outcome, CheckOutcome::MatchesOutput);
    }

    #[test]
    fn records_that_cannot_be_used_say_why() {
        let dir = Dir::new();
        let (_, output, good) = converted(&dir);
        let outcome = |bytes: &[u8]| {
            let record = dir.write("record.json", bytes);
            check(&output, Some(&record)).outcome
        };
        let changed = |pointer: &str, value: Value| {
            let mut record = good.clone();
            *record.pointer_mut(pointer).unwrap() = value;
            outcome(record.to_string().as_bytes())
        };
        assert_eq!(outcome(good.to_string().as_bytes()), CheckOutcome::MatchesOutput);
        assert_eq!(changed("/manifestVersion", json!(2)), CheckOutcome::NewerRecord);
        assert_eq!(changed("/kind", json!("depoaudio.future")), CheckOutcome::NewerRecord);

        let text = good.to_string();
        for bytes in [&b""[..], b"not json", b"[]", &text.as_bytes()[..text.len() / 2]] {
            assert_eq!(outcome(bytes), CheckOutcome::DamagedRecord);
        }
        assert_eq!(changed("/kind", json!("other")), CheckOutcome::DamagedRecord);
        assert_eq!(changed("/manifestVersion", json!(0)), CheckOutcome::DamagedRecord);
        assert_eq!(changed("/manifestVersion", json!("1")), CheckOutcome::DamagedRecord);
        assert_eq!(changed("/output/sha256", json!("abc")), CheckOutcome::DamagedRecord);
        assert_eq!(changed("/source", json!(null)), CheckOutcome::DamagedRecord);

        let huge = dir.0.join("huge.json");
        fs::File::create(&huge).unwrap().set_len(MAX_RECORD_BYTES + 1).unwrap();
        assert_eq!(check(&output, Some(&huge)).outcome, CheckOutcome::DamagedRecord);
        assert_eq!(check(&output, Some(&dir.0)).outcome, CheckOutcome::DamagedRecord);
    }

    #[test]
    fn a_record_that_cannot_be_read_is_not_called_damaged() {
        let dir = Dir::new();
        let (_, output, _) = converted(&dir);
        // The name fits, but not with the record's ending added.
        let long = dir.write(&format!("{}.wav", "a".repeat(246)), b"audio");
        assert_eq!(check(&long, None).outcome, CheckOutcome::NoRecord);

        // A path through a file fails with an error other than "not found".
        #[cfg(unix)]
        {
            let error = check_file(&output, Some(output.join("record.json")), &|| false, &mut |_| {}).unwrap_err();
            assert!(error.starts_with("The export record could not be read"), "{error}");
        }
        #[cfg(not(unix))]
        let _ = output;
    }

    #[test]
    fn names_from_a_record_are_cleaned() {
        assert_eq!(shown_name("a\u{202E}gpj\n.wav"), "agpj.wav");
        assert_eq!(shown_name(&"é".repeat(400)).chars().count(), MAX_NAME_CHARS);
    }

    #[test]
    fn a_large_file_reports_progress_and_stops_on_cancel() {
        let dir = Dir::new();
        let (_, output, _) = converted(&dir);
        fs::write(&output, vec![7u8; 5 * 1024 * 1024]).unwrap();
        let mut seen = Vec::new();
        check_file(&output, None, &|| false, &mut |percent| seen.push(percent)).unwrap();
        assert_eq!(seen, [20, 40, 60, 80, 100]);

        let slot = CheckSlot::default();
        let flag = slot.start();
        let mut seen = Vec::new();
        let error = check_file(&output, None, &|| flag.load(Ordering::Relaxed), &mut |percent| {
            seen.push(percent);
            slot.cancel();
        })
        .unwrap_err();
        assert_eq!(error, CHECK_CANCELLED_MESSAGE);
        assert_eq!(seen, [20], "stopped after the first block");

        let older = slot.start();
        let newer = slot.start();
        assert!(older.load(Ordering::Relaxed) && !newer.load(Ordering::Relaxed));
    }

    #[test]
    fn an_empty_file_can_be_checked_and_a_missing_one_is_an_error() {
        let dir = Dir::new();
        let (_, output, _) = converted(&dir);
        fs::write(&output, b"").unwrap();
        assert_eq!(check(&output, None).outcome, CheckOutcome::Different);
        fs::remove_file(&output).unwrap();
        assert!(check_file(&output, None, &|| false, &mut |_| {}).is_err());
    }
}
