import { beforeEach, describe, expect, it } from 'vitest'
import { cycleSpeedStep, loadSpeed, nudgeSpeed } from '../lib/player'
import { loadSession, resumeFrom, resumeTime, savePosition, saveSession, SESSION_KEY } from '../lib/playerSession'
import { channelNames, CHANNEL_NAMES_KEY, saveTypedNames, typedNames } from '../lib/channelNames'
import {
  findLines,
  flagRows,
  flagsToCsv,
  flagsToText,
  loadSegments,
  matchRanges,
  setFlagNote,
  setFlagReason,
} from '../lib/transcript'
import { clearWebData } from '../lib/localData'

beforeEach(() => localStorage.clear())

describe('fine speeds', () => {
  it('moves by 0.05 without drifting and stops at the ends', () => {
    let speed = 0.5
    const seen = [speed]
    for (let i = 0; i < 40; i += 1) seen.push((speed = nudgeSpeed(speed, 1)))
    expect(seen.slice(0, 14)).toEqual([0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15])
    expect(speed).toBe(2)
    expect(nudgeSpeed(0.5, -1)).toBe(0.5)
  })
  it('loads a saved fine speed and refuses anything else', () => {
    expect(loadSpeed('1.35')).toBe(1.35)
    for (const bad of ['1.33', '0.45', '2.05', 'Infinity', '']) expect(loadSpeed(bad)).toBe(1)
  })
  it('jumps from a fine speed to the nearest usual speed on that side', () => {
    expect(cycleSpeedStep(1.35, 1)).toBe(1.5)
    expect(cycleSpeedStep(1.35, -1)).toBe(1.25)
  })
})

describe('player session', () => {
  const tracks = [
    { path: '/c/a.wav', name: 'a.wav', label: 'Judge', colorIndex: 2 },
    { path: 'C:\\c\\b.wav', name: 'b.wav', label: '', colorIndex: 0 },
  ]
  const session = { tracks, activePath: 'C:\\c\\b.wav', position: 754.2 }

  it('round-trips the playlist, the names, the track and the position', () => {
    saveSession(localStorage, session)
    expect(loadSession(localStorage.getItem(SESSION_KEY))).toEqual(session)
  })
  it('keeps no entry for an empty playlist and survives a damaged one', () => {
    saveSession(localStorage, session)
    saveSession(localStorage, { tracks: [], activePath: null, position: 0 })
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    for (const raw of [null, '{', '[]', '{"tracks":[{}]}']) expect(loadSession(raw)).toBeNull()
  })
  it('does not write a position back after the data was cleared, or for another track', () => {
    saveSession(localStorage, session)
    savePosition(localStorage, '/c/a.wav', 9)
    expect(loadSession(localStorage.getItem(SESSION_KEY)).position).toBe(754.2)
    clearWebData(localStorage)
    savePosition(localStorage, session.activePath, 800)
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })
  it('leaves out files that cannot be read and drops the position with its track', () => {
    expect(
      resumeFrom(
        session,
        tracks.map(t => t.path),
      ),
    ).toEqual({
      tracks,
      missing: [],
      active: tracks[1],
      position: 754.2,
    })
    expect(resumeFrom(session, ['/c/a.wav'])).toEqual({
      tracks: [tracks[0]],
      missing: ['b.wav'],
      active: tracks[0],
      position: 0,
    })
  })
  it('starts from the beginning when the position was at the very end', () => {
    expect(resumeTime(98, 100)).toBe(0)
    expect(resumeTime(60, 100)).toBe(60)
    expect(resumeTime(60, NaN)).toBe(60)
  })
})

describe('find in the transcript', () => {
  const lines = [
    { id: 'a', speaker: 'THE WITNESS', text: 'Dr. Okafor said so.', page: 12, lineNo: 3 },
    { id: 'b', speaker: '', text: 'At 12:4 we stopped. OKAFOR, okafor.', page: 12, lineNo: 5 },
    { id: 'c', speaker: '', text: 'Nothing.', page: 12, lineNo: 4 },
  ]
  it('matches text and speaker names in any case', () => {
    expect(findLines(lines, ' okafor ')).toEqual({ matches: [0, 1], exact: -1 })
    expect(findLines(lines, 'witness').matches).toEqual([0])
    expect(findLines(lines, '  ')).toEqual({ matches: [], exact: -1 })
    expect(findLines(lines, '.*').matches).toEqual([])
  })
  it('finds a page and line as shown beside the lines', () => {
    expect(findLines(lines, '12:4')).toEqual({ matches: [1, 2], exact: 2 })
  })
  it('gives every place to mark in a line', () => {
    expect(matchRanges(lines[1].text, 'okafor')).toEqual([
      [20, 26],
      [28, 34],
    ])
    expect(matchRanges('İstanbul', 'stan')).toEqual([])
  })
})

describe('flag reasons', () => {
  const line = { id: 'a', start: 5, speaker: '', text: 'Hello', flag: { note: 'check' } }
  it('keeps the note when the reason changes, and the reason when the note changes', () => {
    let segments = setFlagReason([line], 'a', 'noise')
    segments = setFlagNote(segments, 'a', 'fan')
    expect(segments[0].flag).toEqual({ note: 'fan', reason: 'noise' })
    expect(setFlagReason(segments, 'a', '')[0].flag).toEqual({ note: 'fan' })
  })
  it('loads older flags unchanged and drops a reason it does not know', () => {
    const [old, odd] = loadSegments(
      JSON.stringify([line, { ...line, id: 'b', flag: { note: 'n', reason: 'toString' } }]),
    )
    expect(old.flag).toEqual({ note: 'check' })
    expect(odd.flag).toEqual({ note: 'n' })
  })
  it('exports the reason after the existing columns', () => {
    const rows = flagRows(setFlagReason([line], 'a', 'overlap'))
    expect(flagsToCsv(rows).split('\r\n')).toEqual([
      'Page,Line,Row,Audio time,Time of day,Excerpt,Note,Reason',
      ',,1,0:00:05,,Hello,check,Overlapping speakers',
      '',
    ])
    expect(flagsToText(rows)).toContain('  Reason: Overlapping speakers\n  Note: check')
  })
})

describe('channel names', () => {
  it('prefers typed names, then the record when it names these channels', () => {
    expect(channelNames({ count: 3, typed: ['Clerk', null, ''], recorded: ['Judge', 'Witness', 'Counsel'] })).toEqual([
      'Clerk',
      'Witness',
      '',
    ])
    expect(channelNames({ count: 2, recorded: ['Judge', 'Witness', 'Counsel'] })).toEqual(['', ''])
  })
  it('saves names per recording and keeps nothing when none are left', () => {
    saveTypedNames(localStorage, '/a.wav', ['Judge', null])
    saveTypedNames(localStorage, '/b.wav', [null, 'Witness'])
    expect(typedNames(localStorage, '/a.wav')).toEqual(['Judge', null])
    saveTypedNames(localStorage, '/a.wav', [null, null])
    saveTypedNames(localStorage, '/b.wav', [null, null])
    expect(localStorage.getItem(CHANNEL_NAMES_KEY)).toBeNull()
    localStorage.setItem(CHANNEL_NAMES_KEY, '[1]')
    expect(typedNames(localStorage, '/a.wav')).toEqual([])
  })
  it('goes with Clear all DepoAudio data', () => {
    saveTypedNames(localStorage, '/a.wav', ['Judge'])
    clearWebData(localStorage)
    expect(localStorage.getItem(CHANNEL_NAMES_KEY)).toBeNull()
  })
})
