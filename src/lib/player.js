import { fmtTime } from '../utils'

// ── Player pure logic ────────────────────────────────────────────────────────
//
// Extracted from the Player tab so characterization tests can pin the
// behavior: what files the playlist accepts, how speed cycling steps, and
// how persisted bookmarks are validated and exported.

export const AUDIO_EXTS = [
  'wav',
  'mp3',
  'flac',
  'opus',
  'ogg',
  'm4a',
  'aac',
  'wma',
  'aif',
  'aiff',
  'sgmca',
  'trm',
  'ftr',
  'tll',
  'bwf',
  'dm',
  'dcr',
]
// These containers need native preprocessing before a browser media element
// can decode them. An SGMCA holds Direct Audio headers and one Ogg stream per
// recording session; a DigitalCAT .dm keeps its audio in time-stamped blocks
// that DepoAudio reads out during conversion; a Liberty / BIS DCR keeps its
// channels in its own block layout.
export const CONVERSION_REQUIRED_EXTS = new Set(['sgmca', 'trm', 'ftr', 'tll', 'dm', 'dcr'])
// The usual speeds: the speed menu, the ↑/↓ keys and the playback keys. Any
// speed between the first and the last in steps of 0.05 can be chosen too.
export const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const FINE_STEPS_PER_UNIT = 20
const MIN_SPEED = SPEED_STEPS[0]
const MAX_SPEED = SPEED_STEPS[SPEED_STEPS.length - 1]

const fineSpeed = v => Math.round(v * FINE_STEPS_PER_UNIT) / FINE_STEPS_PER_UNIT

// Parse the persisted playback speed; anything that is not a 0.05 step in
// range falls back to 1×
export function loadSpeed(raw) {
  const v = parseFloat(raw)
  return v >= MIN_SPEED && v <= MAX_SPEED && Math.abs(fineSpeed(v) - v) < 1e-9 ? fineSpeed(v) : 1
}

// Move the speed by one 0.05 step, clamped to the ends. Counted in whole
// steps so repeated moves never drift.
export function nudgeSpeed(speed, dir) {
  const next = (Math.round(loadSpeed(speed) * FINE_STEPS_PER_UNIT) + dir) / FINE_STEPS_PER_UNIT
  return Math.max(MIN_SPEED, Math.min(MAX_SPEED, next))
}

// The next usual speed up or down from any speed, clamped to the ends. An
// unknown current speed is treated as 1×.
export function cycleSpeedStep(speed, dir) {
  const from = loadSpeed(speed)
  if (dir > 0) return SPEED_STEPS.find(step => step > from) ?? MAX_SPEED
  return SPEED_STEPS.filter(step => step < from).pop() ?? MIN_SPEED
}

// Auto-backstep: when playback resumes after a pause, rewind this many
// seconds first so the last words are heard again. 0 means Off. Off is the
// default, so nobody's playback starts jumping back after an update; the
// person turns it on in the Backstep menu.
export const BACKSTEP_STEPS = [0, 1, 2, 3, 5]
export const DEFAULT_BACKSTEP = 0
export const BACKSTEP_RULE =
  'When you resume after a pause, the Player first rewinds this far. Seeks and track changes do not rewind.'

// Parse the persisted backstep; missing or off-menu values fall back to Off
export function loadBackstep(raw) {
  if (raw == null || raw === '') return DEFAULT_BACKSTEP
  const v = Number(raw)
  return BACKSTEP_STEPS.includes(v) ? v : DEFAULT_BACKSTEP
}

export function backstepLabel(seconds) {
  return seconds > 0 ? `${seconds}s` : 'Off'
}

// Where playback should start when the person presses play.
// Backstep applies only when resuming from a pause at the same spot: an
// explicit seek, a track change or a loop wrap since the pause clears
// pausedAt (null), and nothing rewinds. The result never goes below 0, and
// never below the A-B loop start when the pause was inside an active loop.
export function resumePosition({ currentTime, pausedAt, backstep, loopStart = null }) {
  const t = Number.isFinite(currentTime) ? currentTime : 0
  if (!(backstep > 0) || pausedAt == null || Math.abs(t - pausedAt) > 0.05) return t
  const floor = loopStart != null && t >= loopStart ? loopStart : 0
  return Math.max(floor, t - backstep)
}

// Validate persisted bookmarks — corrupt storage must not crash the tab on
// every launch, so anything that isn't a well-shaped array is discarded.
export function loadBookmarks(raw) {
  try {
    const v = JSON.parse(raw || '[]')
    return Array.isArray(v) ? v.filter(b => b && typeof b.time === 'number' && typeof b.trackPath === 'string') : []
  } catch {
    return []
  }
}

// Native drops arrive unfiltered: keep only audio files, skip paths already
// queued (duplicate keys break selection), and dedupe within the drop itself.
export function partitionPlaybackPaths(paths, tracks) {
  const fresh = paths
    .map(p => (typeof p === 'string' ? p : p?.path))
    .filter(path => typeof path === 'string')
    .filter(path => AUDIO_EXTS.includes(path.split('.').pop()?.toLowerCase()))
    .filter(path => !tracks.some(t => t.path === path))
  const unique = [...new Set(fresh)]
  return {
    playable: unique.filter(path => !CONVERSION_REQUIRED_EXTS.has(path.split('.').pop()?.toLowerCase())),
    conversionRequired: unique.filter(path => CONVERSION_REQUIRED_EXTS.has(path.split('.').pop()?.toLowerCase())),
  }
}

// True when the Player's media element can open this file as it is
export function isPlayerPlayable(path) {
  const ext = typeof path === 'string' ? path.split('.').pop()?.toLowerCase() : ''
  return AUDIO_EXTS.includes(ext) && !CONVERSION_REQUIRED_EXTS.has(ext)
}

export const COMPARE_UNAVAILABLE_REASON = "Original can't be played here; open the output in Player."
// When the output fails to load in Compare (for example Opus or M4A in an
// older system web view).
export const COMPARE_OUTPUT_UNAVAILABLE =
  "Output can't be played here. Use Reveal in folder to open it in another player."

// What "Compare with original" on a converted row can do. The original must
// open in the web view as it is (court containers such as .sgmca/.trm/.ftr/.tll
// cannot), and so must the output. Split conversions compare the first
// playable output, and the note names it. When leading-silence trim ran, the
// output starts later in the recording than the original by an amount FFmpeg
// does not report, so the same position is not the same moment; `aligned` is
// false and the note says so.
export const COMPARE_TRIMMED_NOTE =
  'Trim silence removed audio from the start of the output, so the same position in the original is earlier in the recording. Positions do not line up.'

export function compareTarget(sourcePath, outputs, { trimmed = false } = {}) {
  const output = (outputs || []).find(out => isPlayerPlayable(out?.path)) ?? null
  if (!isPlayerPlayable(sourcePath) || !output) {
    return { enabled: false, output, reason: COMPARE_UNAVAILABLE_REASON, note: '', aligned: true }
  }
  const notes = [
    outputs.length > 1
      ? `Comparing ${output.name} with the original. The original plays all of its channels together.`
      : '',
    trimmed ? COMPARE_TRIMMED_NOTE : '',
  ].filter(Boolean)
  return { enabled: true, output, reason: '', note: notes.join(' '), aligned: !trimmed }
}

export function freshAudioPaths(paths, tracks) {
  return partitionPlaybackPaths(paths, tracks).playable
}

// The active track's bookmarks as "MM:SS<TAB>label" lines (for transcripts)
export function bookmarksToText(bookmarks, trackPath) {
  return bookmarks
    .filter(b => b.trackPath === trackPath)
    .sort((a, b) => a.time - b.time)
    .map(b => `${fmtTime(b.time)}\t${b.label || ''}`.trimEnd())
    .join('\n')
}
