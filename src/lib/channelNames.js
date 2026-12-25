// ── Channel names in the Player ──────────────────────────────────────────────
//
// Names typed for a recording's channels, kept per track path in localStorage.
// They label the listening mix only: no audio file or export record changes.

export const CHANNEL_NAMES_KEY = 'player-channel-names'
export const MAX_CHANNEL_NAME_CHARS = 60

function loadAll(storage) {
  let saved
  try {
    saved = JSON.parse(storage?.getItem(CHANNEL_NAMES_KEY) || 'null')
  } catch {
    saved = null
  }
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
}

const cleanName = name => (typeof name === 'string' ? name.slice(0, MAX_CHANNEL_NAME_CHARS) : null)

// The typed names for a track: one entry per channel, null where the person
// typed nothing. A field they emptied is '', which hides the recorded name.
export function typedNames(storage, path) {
  const names = loadAll(storage)[path]
  return Array.isArray(names) ? names.map(cleanName) : []
}

// Throws when storage refuses, so the caller can say so.
export function saveTypedNames(storage, path, names) {
  const all = loadAll(storage)
  if (names.some(name => name != null)) all[path] = names.map(cleanName)
  else delete all[path]
  if (Object.keys(all).length) storage.setItem(CHANNEL_NAMES_KEY, JSON.stringify(all))
  else storage.removeItem(CHANNEL_NAMES_KEY)
}

// The name shown for each of `count` channels: typed first, then the one from
// the export record, used only when the record names exactly these channels.
export function channelNames({ count, typed = [], recorded = [] }) {
  const usable = Array.isArray(recorded) && recorded.length === count ? recorded : []
  return Array.from({ length: Math.max(0, count) }, (_, i) => typed[i] ?? cleanName(usable[i]) ?? '')
}
