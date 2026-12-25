import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import PlayerTab from '../components/Player/PlayerTab'
import { SESSION_KEY } from '../lib/playerSession'
import { clearWebData } from '../lib/localData'

const backend = vi.hoisted(() => ({ readable: [], recorded: [], error: null }))

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: path => `asset://${path}`,
  invoke: vi.fn(command => {
    if (command === 'player_files_restore_cmd') {
      return backend.error ? Promise.reject(backend.error) : Promise.resolve(backend.readable)
    }
    if (command === 'recorded_channel_names_cmd') return Promise.resolve(backend.recorded)
    if (command === 'probe_audio_streams_cmd') {
      return Promise.resolve({ convertedIndex: 0, streams: [{ channels: 2 }] })
    }
    return Promise.resolve(null)
  }),
}))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('../components/common/Waveform', () => ({ default: () => null }))
vi.mock('../lib/speakerColors', () => ({
  SPEAKER_COUNT: 4,
  useSpeakerColors: () => ['#111111'],
  speakerColorAt: colors => colors[0],
}))
vi.mock('../components/Player/Transcript', () => ({ default: () => null }))

const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 5)))
const saved = () => JSON.parse(localStorage.getItem(SESSION_KEY))

async function openPlayer(props = {}) {
  const view = render(<PlayerTab dropHandlerRef={{ current: null }} {...props} />)
  await settle()
  return view
}

// jsdom plays nothing: give the element a length and a clock.
function control(view, duration = 1000) {
  const audio = view.container.querySelector('audio')
  let time = 0
  Object.defineProperty(audio, 'duration', { configurable: true, get: () => duration })
  Object.defineProperty(audio, 'currentTime', {
    configurable: true,
    get: () => time,
    set: v => {
      time = v
    },
  })
  return audio
}

const session = {
  tracks: [
    { path: '/c/one.wav', label: 'Morning', colorIndex: 0 },
    { path: '/c/two.wav', label: 'Afternoon', colorIndex: 1 },
  ],
  activePath: '/c/two.wav',
  position: 300,
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  backend.readable = ['/c/one.wav', '/c/two.wav']
  backend.recorded = []
  backend.error = null
  invoke.mockClear()
  window.HTMLMediaElement.prototype.load = vi.fn()
  window.HTMLMediaElement.prototype.pause = vi.fn()
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve())
})
afterEach(cleanup)

describe('pick up where you left off', () => {
  it('brings back the playlist, the track and the position, without playing', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    const view = await openPlayer()
    expect(screen.getByDisplayValue('Morning')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'two.wav' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText(/Picked up two\.wav at 0?5:00/)).toBeVisible()
    // Before the file has loaded the element says 0: that must not be saved.
    const audio = control(view)
    fireEvent.timeUpdate(audio)
    expect(saved().position).toBe(300)
    fireEvent.loadedMetadata(audio)
    expect(audio.currentTime).toBe(300)
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Start at 0:00' }))
    expect(audio.currentTime).toBe(0)
    expect(screen.queryByText(/Picked up/)).not.toBeInTheDocument()
  })

  it('starts at 0:00 when asked before the recording has loaded', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    const view = await openPlayer()
    const audio = control(view)
    fireEvent.click(screen.getByRole('button', { name: 'Start at 0:00' }))
    fireEvent.loadedMetadata(audio)
    expect(audio.currentTime).toBe(0)
    expect(saved().position).toBe(0)
  })

  it('saves the position as it plays and when the Player closes', async () => {
    const view = await openPlayer({ openRequest: { paths: ['/c/one.wav'] } })
    const audio = control(view)
    fireEvent.loadedMetadata(audio)
    audio.currentTime = 42
    fireEvent.timeUpdate(audio)
    expect(saved()).toMatchObject({ activePath: '/c/one.wav', position: 42 })
    audio.currentTime = 44
    fireEvent.timeUpdate(audio)
    expect(saved().position).toBe(42)
    view.unmount()
    expect(saved().position).toBe(44)
    expect(invoke).toHaveBeenCalledWith('player_files_remember_cmd', { paths: ['/c/one.wav'] })
  })

  it('does not write anything back once the data is cleared', async () => {
    const view = await openPlayer({ openRequest: { paths: ['/c/one.wav'] } })
    const audio = control(view)
    clearWebData(localStorage)
    audio.currentTime = 42
    fireEvent.timeUpdate(audio)
    view.unmount()
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
  })

  it('names the recordings it could not bring back', async () => {
    backend.readable = ['/c/one.wav']
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    await openPlayer()
    expect(screen.getByText(/Left out of your last playlist/)).toHaveTextContent('two.wav')
    expect(screen.queryByText(/Picked up/)).not.toBeInTheDocument()
    expect(saved().tracks.map(t => t.path)).toEqual(['/c/one.wav'])
  })

  it('keeps the saved playlist when the backend fails', async () => {
    backend.error = 'Playlist file is corrupt'
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    await openPlayer()
    expect(screen.getByText(/Playlist file is corrupt/)).toBeVisible()
    expect(saved()).toEqual(session)
  })

  it('opens a file sent from Convert on top of the last playlist', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    const view = await openPlayer({ openRequest: { paths: ['/c/new.wav'] } })
    expect(saved().tracks.map(t => t.path)).toEqual(['/c/one.wav', '/c/two.wav', '/c/new.wav'])
    expect(saved()).toMatchObject({ activePath: '/c/new.wav', position: 0 })
    const audio = control(view)
    fireEvent.loadedMetadata(audio)
    expect(audio.currentTime).toBe(0)
  })

  it('clears the playlist only after a yes, and leaves bookmarks alone', async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    localStorage.setItem('player-bookmarks', JSON.stringify([{ time: 3, label: 'x', trackPath: '/c/one.wav' }]))
    await openPlayer()
    fireEvent.click(screen.getByRole('button', { name: 'Clear playlist' }))
    expect(saved().tracks).toHaveLength(2)
    const buttons = screen.getAllByRole('button', { name: 'Clear playlist' })
    fireEvent.click(buttons[buttons.length - 1])
    await settle()
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(invoke).toHaveBeenLastCalledWith('player_files_remember_cmd', { paths: [] })
    expect(JSON.parse(localStorage.getItem('player-bookmarks'))).toHaveLength(1)
  })
})

describe('fine speed controls', () => {
  it('moves by 0.05 with the buttons and Shift+arrows, and by usual speeds with the arrows', async () => {
    await openPlayer({ openRequest: { paths: ['/c/one.wav'] } })
    const speed = screen.getByRole('combobox', { name: 'Speed' })
    fireEvent.click(screen.getByRole('button', { name: 'Faster by 0.05' }))
    expect(speed).toHaveValue('1.05')
    fireEvent.keyDown(window, { key: 'ArrowUp', shiftKey: true })
    expect(speed).toHaveValue('1.1')
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(speed).toHaveValue('1.25')
    expect(localStorage.getItem('player-speed')).toBe('1.25')
  })
})
