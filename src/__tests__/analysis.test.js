import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SCAN_SAMPLE_NOTE, SCAN_SAMPLE_SECS, aggregateAnalysisResults, scanSampleSpan } from '../lib/analysis'

describe('aggregateAnalysisResults', () => {
  it('aggregates batch-wide findings', () => {
    const result = aggregateAnalysisResults([
      {
        recommendations: ['normalize'],
        sampleRate: 48000,
      },
      {
        recommendations: ['normalize', 'denoise'],
        needsDenoise: true,
        isNarrowband: true,
        sampleRate: 16000,
      },
    ])

    expect(result.recommendations).toEqual(['normalize', 'denoise'])
    expect(result.needsDenoise).toBe(true)
    expect(result.sampleRate).toBe(16000)
  })

  it('does not invent findings for a file that reported none', () => {
    expect(aggregateAnalysisResults([{}])).toEqual({
      needsDenoise: false,
      needsLeveling: false,
      hasClipping: false,
      isNarrowband: false,
      recommendations: [],
      sampleRate: undefined,
    })
  })
})

describe('Scan sample copy', () => {
  it('matches the backend sample length in src-tauri/src/ffmpeg.rs', () => {
    const rust = readFileSync('src-tauri/src/ffmpeg.rs', 'utf8')
    const match = rust.match(/const ANALYSIS_SAMPLE_SECS: u32 = (\d+);/)
    expect(match).not.toBeNull()
    expect(SCAN_SAMPLE_SECS).toBe(Number(match[1]))
  })

  it('says how much of each file Scan checks', () => {
    expect(SCAN_SAMPLE_NOTE).toBe('Scan checks the first 3 minutes of each file.')
    expect(scanSampleSpan(60)).toBe('the first minute')
    expect(scanSampleSpan(90)).toBe('the first 90 seconds')
  })
})
