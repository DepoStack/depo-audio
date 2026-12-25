// ── Pick up where you left off ───────────────────────────────────────────────
//
// The playlist, the selected track and the position in it, kept in
// localStorage so the Player can bring them back after another tab or a
// restart. The backend keeps its own list of the paths and decides which of
// them the web view may read again (src-tauri/src/player_files.rs), so a path
// in this entry gives access to nothing.

export const SESSION_KEY = 'player-session'
// Positions this close to either end start from the beginning: there is
// nothing to come back to.
const EDGE_SECONDS = 5

const isTrack = t => t && typeof t.path === 'string' && t.path !== ''
const validPosition = v => (Number.isFinite(v) && v > 0 ? v : 0)

const fileName = path => path.split(/[\\/]/).pop()

// { tracks: [{ path, name, label, colorIndex }], activePath, position }, or
// null when nothing usable is saved.
export function loadSession(raw) {
  let saved
  try {
    saved = JSON.parse(raw || 'null')
  } catch {
    return null
  }
  if (!Array.isArray(saved?.tracks)) return null
  const seen = new Set()
  const tracks = saved.tracks
    .filter(t => isTrack(t) && !seen.has(t.path) && seen.add(t.path))
    .map((t, i) => ({
      path: t.path,
      name: fileName(t.path),
      label: typeof t.label === 'string' ? t.label : `Track ${i + 1}`,
      colorIndex: Number.isInteger(t.colorIndex) && t.colorIndex >= 0 ? t.colorIndex : i,
    }))
  if (!tracks.length) return null
  return { tracks, activePath: saved.activePath ?? null, position: validPosition(saved.position) }
}

// Throws when storage refuses, so the caller can say so. An empty playlist
// keeps no entry.
export function saveSession(storage, { tracks, activePath, position }) {
  if (!tracks.length) {
    storage.removeItem(SESSION_KEY)
    return
  }
  const kept = tracks.map(({ path, label, colorIndex }) => ({ path, label, colorIndex }))
  storage.setItem(SESSION_KEY, JSON.stringify({ tracks: kept, activePath, position: validPosition(position) }))
}

// Saves only the position, and only while the entry is there for this track:
// after "Clear all DepoAudio data" a playing track must not write it back.
export function savePosition(storage, path, position) {
  const session = loadSession(storage.getItem(SESSION_KEY))
  if (session?.activePath === path) saveSession(storage, { ...session, position })
}

// What to bring back, given the paths the web view may read again. `missing`
// names the recordings that were left out. The position is kept only when its
// own track is still there.
export function resumeFrom(session, readable) {
  const allowed = new Set(readable)
  const tracks = session.tracks.filter(t => allowed.has(t.path))
  const missing = session.tracks.filter(t => !allowed.has(t.path)).map(t => t.name)
  const active = tracks.find(t => t.path === session.activePath)
  return {
    tracks,
    missing,
    active: active ?? tracks[0] ?? null,
    position: active && session.position > EDGE_SECONDS ? session.position : 0,
  }
}

// The position to start from once the length is known.
export function resumeTime(position, duration) {
  return Number.isFinite(duration) && position > duration - EDGE_SECONDS ? 0 : position
}
