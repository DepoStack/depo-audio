//! Download one recording from a direct HTTPS link (#86).
//!
//! The person pastes a link, and DepoAudio fetches that one file into its
//! private work folder, checks that it holds audio, then moves it to the
//! folder the person chose. From there it is an ordinary local file.
//!
//! The link can come from anyone, so a request may only reach the public
//! internet. The link and every redirect are checked by [`check_url`], and
//! [`PublicResolver`] checks each address a name resolves to and hands the
//! connection only those addresses, so a name cannot change between the check
//! and the connection. System proxies are not used: a proxy looks names up
//! itself, which would skip that check.
//!
//! A link can carry a secret in its query. No error, log line or saved file
//! includes the link, and `reqwest` errors, which print it, are never shown.

use std::fs::{self, File};
use std::future::Future;
use std::io::Write;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::{header, StatusCode, Url};

use crate::safety::TempFile;

pub(crate) const CANCELLED_MESSAGE: &str = "Download cancelled";
const BUSY_MESSAGE: &str = "A download is already running. Wait for it to finish or cancel it.";
const PRIVATE_MESSAGE: &str =
    "That link points to a private or local network address. DepoAudio only downloads from the public internet.";
const NOT_MEDIA_MESSAGE: &str = "That link opens a web page, playlist or other text, not a recording. Use the link to the file itself, or download it in your browser and add it here.";

const MAX_REDIRECTS: usize = 5;
const CANCEL_POLL: Duration = Duration::from_millis(200);
const PROGRESS_EVERY: Duration = Duration::from_millis(250);
const MAX_NAME_CHARS: usize = 120;

/// Which addresses a download may reach. The app only ever builds `Public`.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Reach {
    Public,
    /// The tests' own server on this computer, over plain HTTP.
    #[cfg(test)]
    TestServer,
}

#[derive(Clone, Copy)]
pub(crate) struct Limits {
    pub max_bytes: u64,
    pub total: Duration,
    /// Longest wait for a connection, and for more data once connected.
    pub idle: Duration,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            // The same limit as `safety::check_file_safe`.
            max_bytes: 2 * 1024 * 1024 * 1024,
            total: Duration::from_secs(60 * 60),
            idle: Duration::from_secs(30),
        }
    }
}

// ── One download at a time ───────────────────────────────────────────────────

#[derive(Clone, Debug, Default)]
pub(crate) struct Cancel(Arc<AtomicBool>);

impl Cancel {
    pub(crate) fn check(&self) -> Result<(), String> {
        if self.0.load(Ordering::Relaxed) {
            Err(CANCELLED_MESSAGE.into())
        } else {
            Ok(())
        }
    }
}

#[derive(Debug, Default)]
pub(crate) struct DownloadSlot(Mutex<Option<Cancel>>);

/// A running download's claim on the slot; dropping it frees the slot.
pub(crate) struct DownloadRun<'a> {
    slot: &'a DownloadSlot,
    pub(crate) cancel: Cancel,
}

impl DownloadSlot {
    pub(crate) fn start(&self) -> Result<DownloadRun<'_>, String> {
        let mut current = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if current.is_some() {
            return Err(BUSY_MESSAGE.into());
        }
        let cancel = Cancel::default();
        *current = Some(cancel.clone());
        Ok(DownloadRun { slot: self, cancel })
    }

    /// Cancel the running download. False when none runs.
    pub(crate) fn cancel(&self) -> bool {
        let current = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(cancel) = current.as_ref() {
            cancel.0.store(true, Ordering::Relaxed);
        }
        current.is_some()
    }
}

impl Drop for DownloadRun<'_> {
    fn drop(&mut self) {
        *self.slot.0.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

// ── Where a request may go ───────────────────────────────────────────────────

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_documentation()
        || a == 0
        || a >= 224
        || (a == 100 && (64..128).contains(&b))
        || (a == 192 && b == 0 && c == 0)
        || (a == 192 && b == 88 && c == 99)
        || (a == 198 && (b == 18 || b == 19))
        // Azure's metadata and DNS service answers on this public address.
        || ip == Ipv4Addr::new(168, 63, 129, 16))
}

fn is_public_v6(ip: Ipv6Addr) -> bool {
    if let Some(mapped) = ip.to_ipv4_mapped() {
        return is_public_v4(mapped);
    }
    let s = ip.segments();
    // NAT64: the IPv4 address is in the last 32 bits.
    if s[..6] == [0x64, 0xff9b, 0, 0, 0, 0] {
        return is_public_v4(Ipv4Addr::from(((s[6] as u32) << 16) | s[7] as u32));
    }
    // Only 2000::/3 is routed on the internet. Inside it, leave out 2001::/23
    // (protocol assignments, Teredo), 6to4 and the documentation ranges.
    (s[0] & 0xe000) == 0x2000
        && !(s[0] == 0x2001 && (s[1] < 0x200 || s[1] == 0xdb8))
        && s[0] != 0x2002
        && !(s[0] == 0x3fff && s[1] < 0x1000)
}

fn is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => is_public_v4(ip),
        IpAddr::V6(ip) => is_public_v6(ip),
    }
}

fn is_local_name(host: &str) -> bool {
    !host.contains('.')
        || [".localhost", ".local", ".internal", ".lan", ".home.arpa"]
            .iter()
            .any(|suffix| host.ends_with(suffix))
}

fn check_url(url: &Url, reach: Reach) -> Result<(), String> {
    if !url.username().is_empty() || url.password().is_some() {
        return Err("That link has a user name or password in it. DepoAudio does not use links with sign-in details. Download the file in your browser and add it here.".into());
    }
    if reach != Reach::Public {
        return Ok(());
    }
    if url.scheme() != "https" {
        return Err("Use a link that starts with https://".into());
    }
    let host = url.host_str().unwrap_or_default().trim_end_matches('.').to_lowercase();
    let public = match host.trim_matches(['[', ']']).parse::<IpAddr>() {
        Ok(ip) => is_public(ip),
        Err(_) => !is_local_name(&host),
    };
    if public {
        Ok(())
    } else {
        Err(PRIVATE_MESSAGE.into())
    }
}

fn parse_url(link: &str, reach: Reach) -> Result<Url, String> {
    let mut url = Url::parse(link.trim()).map_err(|_| "Paste a full link that starts with https://".to_string())?;
    check_url(&url, reach)?;
    url.set_fragment(None);
    Ok(url)
}

/// Keep the addresses only if every one is public.
fn public_addresses(found: Vec<SocketAddr>) -> Option<Vec<SocketAddr>> {
    found.iter().all(|address| is_public(address.ip())).then_some(found)
}

struct PublicResolver {
    reach: Reach,
    refused: Arc<AtomicBool>,
}

impl Resolve for PublicResolver {
    fn resolve(&self, name: Name) -> Resolving {
        let (reach, refused) = (self.reach, self.refused.clone());
        Box::pin(async move {
            let host = name.as_str().to_string();
            let found: Vec<SocketAddr> = tauri::async_runtime::spawn_blocking(move || {
                (host.as_str(), 0).to_socket_addrs().map(Iterator::collect)
            })
            .await
            .map_err(std::io::Error::other)??;
            if reach != Reach::Public {
                return Ok(Box::new(found.into_iter()) as Addrs);
            }
            match public_addresses(found) {
                Some(public) => Ok(Box::new(public.into_iter()) as Addrs),
                None => {
                    refused.store(true, Ordering::Relaxed);
                    Err(PRIVATE_MESSAGE.into())
                }
            }
        })
    }
}

// ── The download ─────────────────────────────────────────────────────────────

pub(crate) struct Downloaded {
    pub file: TempFile,
    /// A safe file name taken from the link or the server, extension included
    /// when there was one.
    pub name: String,
}

struct Guard<'a> {
    cancel: &'a Cancel,
    deadline: Instant,
}

impl Guard<'_> {
    /// Wait for `work`, giving up when cancelled or out of time.
    async fn run<T>(&self, work: impl Future<Output = T>) -> Result<T, String> {
        let mut work = Box::pin(work);
        loop {
            self.cancel.check()?;
            if Instant::now() >= self.deadline {
                return Err(
                    "The download took too long and was stopped. Download the file in your browser and add it here."
                        .into(),
                );
            }
            if let Ok(done) = tokio::time::timeout(CANCEL_POLL, work.as_mut()).await {
                return Ok(done);
            }
        }
    }
}

fn client(reach: Reach, limits: Limits, refused: &Arc<AtomicBool>) -> Result<reqwest::Client, String> {
    // The updater's reqwest has no crypto provider of its own, and building a
    // client without one panics.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .no_proxy()
        .https_only(reach == Reach::Public)
        .redirect(reqwest::redirect::Policy::none())
        .referer(false)
        .dns_resolver(PublicResolver {
            reach,
            refused: refused.clone(),
        })
        .connect_timeout(limits.idle)
        .read_timeout(limits.idle)
        .user_agent("DepoAudio")
        .build()
        .map_err(|_| "DepoAudio could not start a secure connection.".into())
}

fn request_error(error: &reqwest::Error, refused: &AtomicBool) -> String {
    if refused.load(Ordering::Relaxed) {
        PRIVATE_MESSAGE.into()
    } else if error.is_timeout() {
        "The server stopped responding. Check your connection and try again.".into()
    } else if error.is_connect() {
        "DepoAudio could not connect to that server. Check the link and your connection. Networks that need a proxy are not supported; download the file in your browser instead.".into()
    } else {
        "The connection was lost before the whole file arrived. Nothing was saved. Try again.".into()
    }
}

fn status_error(status: StatusCode) -> String {
    match status.as_u16() {
        401 | 403 | 407 => {
            "That link needs a sign-in, or it has expired. Download the file in your browser and add it here.".into()
        }
        404 | 410 => "There is no file at that link.".into(),
        code => format!("The server did not send the file (HTTP {code})."),
    }
}

fn too_large(limits: Limits) -> String {
    format!(
        "That file is larger than {:.0} GB, the most DepoAudio downloads. Nothing was saved.",
        limits.max_bytes as f64 / (1024.0 * 1024.0 * 1024.0)
    )
}

/// Fetch `link` into a new `.part` file in DepoAudio's private work folder.
/// The file is removed when the result, or an unfinished download, is dropped.
pub(crate) async fn download(
    link: &str,
    cancel: &Cancel,
    progress: impl Fn(u64, Option<u64>),
) -> Result<Downloaded, String> {
    fetch(link, Reach::Public, Limits::default(), cancel, progress).await
}

async fn fetch(
    link: &str,
    reach: Reach,
    limits: Limits,
    cancel: &Cancel,
    progress: impl Fn(u64, Option<u64>),
) -> Result<Downloaded, String> {
    let first = parse_url(link, reach)?;
    let refused = Arc::new(AtomicBool::new(false));
    let client = client(reach, limits, &refused)?;
    let guard = Guard {
        cancel,
        deadline: Instant::now() + limits.total,
    };

    let mut url = first.clone();
    let mut redirects = 0;
    let mut response = loop {
        let request = client.get(url.clone()).header(header::ACCEPT_ENCODING, "identity");
        let response = guard
            .run(request.send())
            .await?
            .map_err(|error| request_error(&error, &refused))?;
        if !matches!(response.status().as_u16(), 301 | 302 | 303 | 307 | 308) {
            break response;
        }
        redirects += 1;
        if redirects > MAX_REDIRECTS {
            return Err("That link redirects too many times.".into());
        }
        url = response
            .headers()
            .get(header::LOCATION)
            .and_then(|value| value.to_str().ok())
            .and_then(|target| url.join(target).ok())
            .ok_or("That link redirects to an address DepoAudio cannot read.")?;
        check_url(&url, reach)?;
    };

    if response.status() != StatusCode::OK {
        return Err(status_error(response.status()));
    }
    if response
        .headers()
        .get(header::CONTENT_ENCODING)
        .is_some_and(|value| !value.as_bytes().eq_ignore_ascii_case(b"identity"))
    {
        return Err("The server sent a compressed copy instead of the original file. Download it in your browser and add it here.".into());
    }
    let total = response.content_length();
    if total.is_some_and(|bytes| bytes > limits.max_bytes) {
        return Err(too_large(limits));
    }

    let (file, mut writer) = crate::workdir::new_temp_file("depoaudio_download_", "part")?;
    let received = receive(&mut response, &mut writer, &guard, limits, total, &progress, &refused).await?;
    writer.sync_all().map_err(|error| write_error(&error))?;
    if received == 0 {
        return Err("The server sent an empty file.".into());
    }
    let name = file_name(
        response
            .headers()
            .get(header::CONTENT_DISPOSITION)
            .and_then(|v| v.to_str().ok()),
        &first,
        &url,
    );
    Ok(Downloaded { file, name })
}

async fn receive(
    response: &mut reqwest::Response,
    writer: &mut File,
    guard: &Guard<'_>,
    limits: Limits,
    total: Option<u64>,
    progress: &impl Fn(u64, Option<u64>),
    refused: &AtomicBool,
) -> Result<u64, String> {
    let mut received = 0u64;
    let mut head = Vec::new();
    let mut reported = Instant::now();
    progress(0, total);
    while let Some(chunk) = guard
        .run(response.chunk())
        .await?
        .map_err(|error| request_error(&error, refused))?
    {
        received += chunk.len() as u64;
        if received > limits.max_bytes {
            return Err(too_large(limits));
        }
        if head.len() < 64 {
            head.extend_from_slice(&chunk[..chunk.len().min(64)]);
            if is_text(&head) {
                return Err(NOT_MEDIA_MESSAGE.into());
            }
        }
        writer.write_all(&chunk).map_err(|error| write_error(&error))?;
        if reported.elapsed() >= PROGRESS_EVERY {
            reported = Instant::now();
            progress(received, total);
        }
    }
    progress(received, total);
    Ok(received)
}

fn write_error(error: &std::io::Error) -> String {
    if error.kind() == std::io::ErrorKind::StorageFull {
        "There is not enough free space for this download.".into()
    } else {
        format!("DepoAudio could not save the download: {}", error.kind())
    }
}

/// A web page, an error in JSON or XML, or a playlist. A playlist can name
/// other files for FFmpeg to open, so one from the internet is never probed.
fn is_text(head: &[u8]) -> bool {
    let head = head.strip_prefix(b"\xef\xbb\xbf").unwrap_or(head).trim_ascii_start();
    [&b"<"[..], b"{", b"#EXT", b"ffconcat", b"[playlist]", b"v=0\r", b"v=0\n"]
        .iter()
        .any(|start| head.starts_with(start))
}

// ── Names ────────────────────────────────────────────────────────────────────

fn disposition_name(value: &str) -> Option<String> {
    let at = value.to_ascii_lowercase().find("filename=")? + "filename=".len();
    let rest = value.get(at..)?.trim_start();
    let name = match rest.strip_prefix('"') {
        Some(quoted) => quoted.split('"').next()?,
        None => rest.split(';').next()?.trim(),
    };
    Some(name.to_string())
}

fn percent_decoded(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = (bytes[i] == b'%').then(|| text.get(i + 1..i + 3)).flatten();
        match hex.and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
            Some(byte) => {
                out.push(byte);
                i += 3;
            }
            None => {
                out.push(bytes[i]);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn last_segment(url: &Url) -> Option<String> {
    url.path_segments()?.rfind(|part| !part.is_empty()).map(percent_decoded)
}

/// A single safe path component on macOS and Windows, or None.
fn safe_name(raw: &str) -> Option<String> {
    let last = raw.rsplit(['/', '\\']).next().unwrap_or_default();
    let cleaned: String = last
        .chars()
        .map(|c| {
            let hidden =
                matches!(c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2069}' | '\u{feff}');
            if c.is_control() || hidden || "<>:\"|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let cleaned = cleaned.trim().trim_start_matches('.').trim_end_matches(['.', ' ']);
    let (stem, ext) = match cleaned.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && ext.len() <= 8 => (stem, Some(ext)),
        _ => (cleaned, None),
    };
    if stem.is_empty() {
        return None;
    }
    let mut stem: String = stem.chars().take(MAX_NAME_CHARS).collect();
    let device = stem.split('.').next().unwrap_or_default().trim().to_ascii_uppercase();
    let numbered = device.len() == 4
        && (device.starts_with("COM") || device.starts_with("LPT"))
        && device.as_bytes()[3].is_ascii_digit();
    if numbered || matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL") {
        stem.insert(0, '_');
    }
    Some(match ext {
        Some(ext) => format!("{stem}.{ext}"),
        None => stem,
    })
}

/// The server's name for the file, else the link's, else the redirect's. The
/// first with an extension DepoAudio opens wins.
fn file_name(disposition: Option<&str>, first: &Url, last: &Url) -> String {
    let names: Vec<String> = [
        disposition.and_then(disposition_name),
        last_segment(first),
        last_segment(last),
    ]
    .into_iter()
    .flatten()
    .filter_map(|raw| safe_name(&raw))
    .collect();
    names
        .iter()
        .find(|name| crate::helpers::detect_format_by_extension(name).is_some())
        .or(names.first())
        .cloned()
        .unwrap_or_else(|| "recording".into())
}

/// The extension for a file whose own name does not say what it is, from the
/// container FFmpeg found in its bytes.
pub(crate) fn extension_for_container(format_name: &str) -> Option<&'static str> {
    format_name.split(',').find_map(|name| {
        Some(match name {
            "wav" | "w64" => "wav",
            "mp3" => "mp3",
            "flac" => "flac",
            "aac" => "aac",
            "ogg" => "ogg",
            "mov" | "mp4" | "m4a" => "m4a",
            "matroska" => "mkv",
            "aiff" => "aiff",
            "caf" => "caf",
            "amr" => "amr",
            "asf" => "wma",
            "avi" => "avi",
            "mpeg" => "mpg",
            _ => return None,
        })
    })
}

// ── Saving ───────────────────────────────────────────────────────────────────

/// Move the checked download into `dir` as `name`, or a numbered name if that
/// one is taken. The file appears there complete or not at all.
pub(crate) fn save(work: &Path, dir: &Path, name: &str) -> Result<PathBuf, String> {
    let target = crate::helpers::reserve_unique_path(&dir.join(name))?;
    move_or_copy(work, dir, &target).inspect_err(|_| {
        let _ = fs::remove_file(&target);
    })?;
    Ok(target)
}

fn move_or_copy(work: &Path, dir: &Path, target: &Path) -> Result<(), String> {
    if fs::rename(work, target).is_ok() {
        return Ok(());
    }
    // Another disk: copy next to the target, then rename over it.
    let part = TempFile::new(dir.join(format!("depoaudio_{}.part", uuid::Uuid::new_v4().simple())));
    let copy = || -> std::io::Result<()> {
        let mut to = File::create_new(&part.path)?;
        std::io::copy(&mut File::open(work)?, &mut to)?;
        to.sync_all()?;
        drop(to);
        fs::rename(&part.path, target)
    };
    copy().map_err(|error| write_error(&error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use std::net::TcpListener;

    const LIMITS: Limits = Limits {
        max_bytes: 100_000,
        total: Duration::from_secs(20),
        idle: Duration::from_secs(5),
    };

    /// A server that answers each connection with the next reply, then stops.
    fn serve(replies: Vec<Vec<u8>>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        std::thread::spawn(move || {
            for reply in replies {
                let (mut stream, _) = listener.accept().unwrap();
                let mut request = [0u8; 4096];
                let _ = stream.read(&mut request);
                let _ = stream.write_all(&reply);
            }
        });
        format!("http://{address}")
    }

    fn reply(head: &str, body: &[u8]) -> Vec<u8> {
        let mut out = format!(
            "HTTP/1.1 {head}\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
            body.len()
        )
        .into_bytes();
        out.extend_from_slice(body);
        out
    }

    fn get(link: &str, limits: Limits, cancel: &Cancel) -> Result<Downloaded, String> {
        tauri::async_runtime::block_on(fetch(link, Reach::TestServer, limits, cancel, |_, _| {}))
    }

    fn error(result: Result<Downloaded, String>) -> String {
        result.err().expect("the download should fail")
    }

    /// `.part` files in this process's work folder whose content starts with
    /// `marker`. Tests share that folder, so each looks for its own bytes.
    fn leftovers(marker: &[u8]) -> usize {
        let (probe, _) = crate::workdir::new_temp_file("depoaudio_test_", "tmp").unwrap();
        fs::read_dir(probe.path.parent().unwrap())
            .unwrap()
            .flatten()
            .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "part"))
            .filter(|entry| fs::read(entry.path()).is_ok_and(|bytes| bytes.starts_with(marker)))
            .count()
    }

    #[test]
    fn only_public_https_links_without_sign_in_details_are_accepted() {
        for link in [
            "https://example.com/a.mp3",
            "https://example.com:8443/a.mp3?token=1#part",
            "https://93.184.216.34/a.wav",
            "https://[2606:4700:4700::1111]/a.wav",
        ] {
            assert!(parse_url(link, Reach::Public).is_ok(), "{link}");
        }
        for link in [
            "",
            "example.com/a.mp3",
            "http://example.com/a.mp3",
            "ftp://example.com/a.mp3",
            "file:///etc/passwd",
            "https://user@example.com/a.mp3",
            "https://user:pass@example.com/a.mp3",
            "https://localhost/a.mp3",
            "https://LOCALHOST./a.mp3",
            "https://a.localhost/a.mp3",
            "https://printer/a.mp3",
            "https://nas.local/a.mp3",
            "https://metadata.google.internal/a",
            "https://127.0.0.1/a",
            "https://2130706433/a",
            "https://0x7f.1/a",
            "https://10.0.0.1/a",
            "https://172.16.0.1/a",
            "https://192.168.1.1/a",
            "https://169.254.169.254/latest/meta-data",
            "https://100.100.100.200/a",
            "https://168.63.129.16/a",
            "https://0.0.0.0/a",
            "https://224.0.0.1/a",
            "https://255.255.255.255/a",
            "https://[::1]/a",
            "https://[::]/a",
            "https://[fe80::1]/a",
            "https://[fd00:ec2::254]/a",
            "https://[::ffff:127.0.0.1]/a",
            "https://[::ffff:169.254.169.254]/a",
            "https://[64:ff9b::a9fe:a9fe]/a",
            "https://[2002:7f00:1::]/a",
        ] {
            assert!(parse_url(link, Reach::Public).is_err(), "{link}");
        }
    }

    #[test]
    fn a_name_with_any_private_address_is_refused() {
        let public: SocketAddr = "93.184.216.34:0".parse().unwrap();
        let private: SocketAddr = "10.0.0.8:0".parse().unwrap();
        assert_eq!(public_addresses(vec![public]), Some(vec![public]));
        assert_eq!(public_addresses(vec![public, private]), None);
    }

    #[test]
    fn a_name_that_resolves_to_this_computer_never_gets_a_connection() {
        let refused = Arc::new(AtomicBool::new(false));
        let resolver = PublicResolver {
            reach: Reach::Public,
            refused: refused.clone(),
        };
        let found = tauri::async_runtime::block_on(resolver.resolve("localhost".parse().unwrap()));
        assert!(found.is_err());
        assert!(refused.load(Ordering::Relaxed));
    }

    #[test]
    fn a_download_arrives_byte_for_byte_and_leaves_with_its_guard() {
        let body: Vec<u8> = (0..50_000u32).map(|i| (i % 251) as u8).collect();
        let base = serve(vec![reply("200 OK", &body)]);
        let seen = Mutex::new(Vec::new());
        let got = tauri::async_runtime::block_on(fetch(
            &format!("{base}/hearing.mp3?token=secret"),
            Reach::TestServer,
            LIMITS,
            &Cancel::default(),
            |done, total| seen.lock().unwrap().push((done, total)),
        ))
        .unwrap();
        assert_eq!(fs::read(&got.file.path).unwrap(), body);
        assert_eq!(got.name, "hearing.mp3");
        assert_eq!(seen.lock().unwrap().last(), Some(&(50_000, Some(50_000))));
        let path = got.file.path.clone();
        drop(got);
        assert!(!path.exists());
    }

    #[test]
    fn redirects_are_followed_a_few_times_and_checked_each_time() {
        let hop = |to: &str| reply(&format!("302 Found\r\nLocation: {to}"), b"");
        let base = serve(vec![hop("/files/a.wav"), reply("200 OK", b"RIFFdata")]);
        assert_eq!(
            get(&format!("{base}/go"), LIMITS, &Cancel::default()).unwrap().name,
            "a.wav"
        );

        let base = serve(vec![hop("/again"); MAX_REDIRECTS + 1]);
        assert!(error(get(&format!("{base}/go"), LIMITS, &Cancel::default())).contains("too many times"));

        let base = serve(vec![hop("https://user:pass@example.com/a.wav")]);
        assert!(error(get(&format!("{base}/go"), LIMITS, &Cancel::default())).contains("user name or password"));

        let from = Url::parse("https://example.com/a").unwrap();
        for target in ["http://example.com/a", "//127.0.0.1/a", "https://[::1]/a"] {
            assert!(
                check_url(&from.join(target).unwrap(), Reach::Public).is_err(),
                "{target}"
            );
        }
    }

    #[test]
    fn a_file_over_the_limit_is_refused_whether_or_not_the_server_says_so() {
        let limits = Limits {
            max_bytes: 1_000,
            ..LIMITS
        };
        let base = serve(vec![reply("200 OK", &[7; 2_000])]);
        assert!(error(get(&format!("{base}/a.wav"), limits, &Cancel::default())).contains("larger than"));

        let mut unsized_reply = b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\nOVERSIZE".to_vec();
        unsized_reply.extend_from_slice(&[7; 2_000]);
        let base = serve(vec![unsized_reply]);
        assert!(error(get(&format!("{base}/a.wav"), limits, &Cancel::default())).contains("larger than"));
        assert_eq!(leftovers(b"OVERSIZE"), 0);
    }

    #[test]
    fn a_download_cut_short_fails_and_leaves_nothing() {
        let base = serve(vec![
            b"HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: 5000\r\n\r\nCUTSHORT".to_vec(),
        ]);
        assert!(error(get(&format!("{base}/a.wav"), LIMITS, &Cancel::default())).contains("lost before"));
        assert_eq!(leftovers(b"CUTSHORT"), 0);
    }

    /// A server that sends the start of a file and then goes quiet.
    fn stalling(start: &'static [u8]) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let _ = stream.read(&mut [0u8; 4096]);
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 5000\r\n\r\n");
            let _ = stream.write_all(start);
            std::thread::sleep(Duration::from_secs(10));
        });
        base
    }

    #[test]
    fn cancel_stops_a_stalled_download_and_leaves_nothing() {
        let base = stalling(b"STALLED1");
        let slot = DownloadSlot::default();
        let run = slot.start().unwrap();
        assert!(slot.start().is_err());
        let started = Instant::now();
        std::thread::scope(|scope| {
            scope.spawn(|| {
                std::thread::sleep(Duration::from_millis(300));
                assert!(slot.cancel());
            });
            assert_eq!(
                error(get(&format!("{base}/a.wav"), LIMITS, &run.cancel)),
                CANCELLED_MESSAGE
            );
        });
        assert!(started.elapsed() < Duration::from_secs(3));
        assert_eq!(leftovers(b"STALLED1"), 0);
        drop(run);
        assert!(!slot.cancel());
        assert!(slot.start().is_ok());
    }

    #[test]
    fn a_quiet_server_and_a_slow_download_both_time_out() {
        let base = stalling(b"STALLED2");
        let limits = Limits {
            idle: Duration::from_millis(400),
            ..LIMITS
        };
        assert!(error(get(&format!("{base}/a.wav"), limits, &Cancel::default())).contains("stopped responding"));

        let base = stalling(b"STALLED3");
        let limits = Limits {
            total: Duration::from_millis(400),
            ..LIMITS
        };
        assert!(error(get(&format!("{base}/a.wav"), limits, &Cancel::default())).contains("took too long"));
        assert_eq!(leftovers(b"STALLED2") + leftovers(b"STALLED3"), 0);
    }

    #[test]
    fn pages_playlists_errors_and_compressed_copies_are_refused() {
        for body in [
            &b"<!doctype html><p>Sign in"[..],
            b"\xef\xbb\xbf\r\n <html>",
            b"{\"error\":1}",
            b"#EXTM3U\nfile:///etc/passwd",
            b"ffconcat version 1.0\nfile '/etc/passwd'",
        ] {
            let base = serve(vec![reply("200 OK\r\nContent-Type: audio/mpeg", body)]);
            assert_eq!(
                error(get(&format!("{base}/a.mp3"), LIMITS, &Cancel::default())),
                NOT_MEDIA_MESSAGE
            );
        }
        for (head, expected) in [
            ("403 Forbidden", "sign-in"),
            ("404 Not Found", "no file"),
            ("500 Oops", "HTTP 500"),
            ("206 Partial Content", "HTTP 206"),
            ("200 OK\r\nContent-Encoding: gzip", "compressed"),
        ] {
            let base = serve(vec![reply(head, b"RIFF")]);
            let message = error(get(&format!("{base}/a.mp3"), LIMITS, &Cancel::default()));
            assert!(message.contains(expected), "{head}: {message}");
        }
        let base = serve(vec![reply("200 OK", b"")]);
        assert!(error(get(&format!("{base}/a.mp3"), LIMITS, &Cancel::default())).contains("empty"));
    }

    #[test]
    fn no_error_repeats_the_link() {
        let closed = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        let cut = serve(vec![b"HTTP/1.1 200 OK\r\nContent-Length: 9\r\n\r\nab".to_vec()]);
        let refused = serve(vec![reply("403 Forbidden", b"")]);
        for base in [format!("http://{closed}"), cut, refused] {
            let message = error(get(&format!("{base}/a.wav?token=SECRET"), LIMITS, &Cancel::default()));
            assert!(
                !message.contains("SECRET") && !message.contains("127.0.0.1"),
                "{message}"
            );
        }
        for link in [
            "https://me:SECRET@example.com/a",
            "http://example.com/?t=SECRET",
            "SECRET",
        ] {
            assert!(!parse_url(link, Reach::Public).unwrap_err().contains("SECRET"));
        }
    }

    #[test]
    fn names_stay_inside_the_folder_and_keep_a_known_extension() {
        for (raw, expected) in [
            ("hearing 1.mp3", Some("hearing 1.mp3")),
            ("../../etc/passwd", Some("passwd")),
            ("..\\..\\boot.ini", Some("boot.ini")),
            (".hidden.wav", Some("hidden.wav")),
            ("a:b?.wav", Some("a_b_.wav")),
            ("a\u{202e}3pm.exe", Some("a_3pm.exe")),
            ("NUL.wav", Some("_NUL.wav")),
            ("com1", Some("_com1")),
            ("name. ", Some("name")),
            ("..", None),
            ("", None),
        ] {
            assert_eq!(safe_name(raw).as_deref(), expected, "{raw}");
        }
        assert!(safe_name(&format!("{}.wav", "é".repeat(400)))
            .unwrap()
            .ends_with(".wav"));

        let url = |link: &str| Url::parse(link).unwrap();
        let link = url("https://example.com/files/day%201.trm?sig=SECRET");
        assert_eq!(
            file_name(None, &link, &url("https://cdn.example.com/9f8e")),
            "day 1.trm"
        );
        assert_eq!(
            file_name(Some("attachment; filename=\"room 4.dcr\""), &link, &link),
            "room 4.dcr"
        );
        assert_eq!(
            file_name(Some("attachment; filename=download"), &link, &link),
            "day 1.trm"
        );
        assert_eq!(
            file_name(None, &url("https://example.com/"), &url("https://example.com/")),
            "recording"
        );
        assert_eq!(percent_decoded("%2e%2e%2Fa%zz%"), "../a%zz%");
    }

    #[test]
    fn every_container_extension_is_one_the_app_opens() {
        for name in [
            "wav",
            "mp3",
            "flac",
            "aac",
            "ogg",
            "mov,mp4,m4a,3gp",
            "matroska,webm",
            "aiff",
            "caf",
            "amr",
            "asf",
            "avi",
            "mpeg",
        ] {
            let ext = extension_for_container(name).unwrap();
            assert!(
                crate::helpers::detect_format_by_extension(&format!("a.{ext}")).is_some(),
                "{ext}"
            );
        }
        assert_eq!(extension_for_container("hls"), None);
        assert_eq!(extension_for_container("concat"), None);
    }

    #[test]
    fn saving_never_overwrites_and_leaves_nothing_behind_on_failure() {
        let dir = std::env::temp_dir().join(format!("depoaudio_url_{}", uuid::Uuid::new_v4().simple()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("a.wav"), b"mine").unwrap();
        let work = dir.join("work.part");
        fs::write(&work, b"new").unwrap();
        let saved = save(&work, &dir, "a.wav").unwrap();
        assert_eq!(saved, dir.join("a_1.wav"));
        assert_eq!(fs::read(dir.join("a.wav")).unwrap(), b"mine");
        assert_eq!(fs::read(&saved).unwrap(), b"new");
        assert!(save(&dir.join("gone.part"), &dir, "b.wav").is_err());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);
        fs::remove_dir_all(&dir).unwrap();
    }
}
