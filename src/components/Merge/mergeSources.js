import { basename } from '../../utils'

/** The job takes 2 to 4 recordings, each up to 30 minutes (merge_engine.rs). */
export const MAX_MERGE_SOURCES = 4
export const MAX_MERGE_MINUTES = 30

/** Message for a recording over the length limit, naming it. */
export function overLengthMessage(name) {
  return `"${name}" is longer than ${MAX_MERGE_MINUTES} minutes. Each recording can be up to ${MAX_MERGE_MINUTES} minutes.`
}

/**
 * Add picked paths to the list: skips any already in it and stops at the
 * four-source limit. Returns the new list, the sources added, and a notice
 * for what was left out.
 */
export function addMergeSources(current, paths) {
  const known = new Set(current.map(s => s.path))
  const added = []
  const duplicates = []
  let overLimit = 0
  for (const path of paths) {
    if (known.has(path)) {
      duplicates.push(basename(path))
    } else if (current.length + added.length >= MAX_MERGE_SOURCES) {
      overLimit += 1
    } else {
      known.add(path)
      added.push({ path, name: basename(path) })
    }
  }
  const notices = []
  if (duplicates.length) {
    notices.push(`${duplicates.join(', ')} ${duplicates.length === 1 ? 'is' : 'are'} already in the list.`)
  }
  if (overLimit) {
    notices.push(
      `Merge takes up to ${MAX_MERGE_SOURCES} recordings, so ${overLimit} more ${overLimit === 1 ? 'was' : 'were'} not added.`,
    )
  }
  return { sources: [...current, ...added], added, notice: notices.join(' ') }
}
