// Scan reads a bounded sample from the start of each file. Must match
// ANALYSIS_SAMPLE_SECS in src-tauri/src/ffmpeg.rs (a test checks the source).
export const SCAN_SAMPLE_SECS = 180

// "the first 3 minutes" / "the first 90 seconds"
export function scanSampleSpan(secs = SCAN_SAMPLE_SECS) {
  if (secs % 60 === 0) {
    const minutes = secs / 60
    return `the first ${minutes === 1 ? 'minute' : `${minutes} minutes`}`
  }
  return `the first ${secs} seconds`
}

export const SCAN_SAMPLE_NOTE = `Scan checks ${scanSampleSpan()} of each file.`

export function aggregateAnalysisResults(results) {
  if (!results.length) return null

  const narrowbandRates = results
    .filter(result => result.isNarrowband)
    .map(result => result.sampleRate)
    .filter(value => typeof value === 'number' && Number.isFinite(value))

  return {
    ...results[0],
    needsDenoise: results.some(result => result.needsDenoise),
    needsLeveling: results.some(result => result.needsLeveling),
    hasClipping: results.some(result => result.hasClipping),
    isNarrowband: results.some(result => result.isNarrowband),
    recommendations: [...new Set(results.flatMap(result => result.recommendations || []))],
    sampleRate: narrowbandRates.length ? Math.min(...narrowbandRates) : results[0].sampleRate,
  }
}
