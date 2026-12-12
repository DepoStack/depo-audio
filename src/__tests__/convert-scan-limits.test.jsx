import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import ConvertTab from '../components/Convert/ConvertTab'

// Its own file on purpose: other Convert tests leave scans running, and their
// real watchdog intervals would read this file's fake clock and send extra
// cancels.

const preferencesContext = vi.hoisted(() => ({ current: null }))

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }))
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl: vi.fn(() => Promise.resolve()) }))
vi.mock('../hooks/PreferencesContext', () => ({
  usePreferencesContext: () => preferencesContext.current,
}))

function preferences() {
  return {
    mode: 'stereo',
    setMode: vi.fn(),
    formatOut: 'wav',
    setFormatOut: vi.fn(),
    labels: [],
    setLabels: vi.fn(),
    chanVols: [],
    setChanVols: vi.fn(),
    outDir: '',
    setOutDir: vi.fn(),
    rate: '48000',
    setRate: vi.fn(),
    mp3Bitrate: 192,
    setMp3Bitrate: vi.fn(),
    normalize: false,
    setNormalize: vi.fn(),
    trim: false,
    setTrim: vi.fn(),
    fade: false,
    setFade: vi.fn(),
    fadeDur: 0.5,
    setFadeDur: vi.fn(),
    hpf: false,
    setHpf: vi.fn(),
    denoise: false,
    setDenoise: vi.fn(),
    denoiseQuality: 'fast',
    setDenoiseQuality: vi.fn(),
    autoLevel: false,
    setAutoLevel: vi.fn(),
    declip: false,
    setDeclip: vi.fn(),
    enhance: false,
    setEnhance: vi.fn(),
    dereverb: false,
    setDereverb: vi.fn(),
  }
}

const firstFile = { path: 'C:\\case\\first.trm', name: 'first.trm', fmt: null }

function props(files = [firstFile]) {
  return {
    capabilities: { dereverbAvailable: false },
    files,
    dragOver: false,
    caseName: '',
    setCaseName: vi.fn(),
    onDragOver: vi.fn(),
    onDragLeave: vi.fn(),
    onDrop: vi.fn(),
    browseFiles: vi.fn(),
    browseOutDir: vi.fn(),
    removeFile: vi.fn(),
    clearAll: vi.fn(),
    jobs: {},
    converting: false,
    startConversion: vi.fn(),
    cancelConversion: vi.fn(),
    doneCount: 0,
    failCount: 0,
  }
}

// Today's Scan limits, as the Convert screen applies them: a file is given up
// after 150 s with no scan:progress event, or 15 min in all, and the watchdog
// looks every 5 s. Only setInterval, clearInterval and Date are faked, and
// waitFor polls with setInterval, so these tests settle the mocked backend's
// promises with a real macrotask (flush) and then assert directly.
describe('ConvertTab scan time limits', () => {
  const secondFile = { path: 'C:\\case\\second.trm', name: 'second.trm', fmt: null }
  let progressHandler

  const analyzeCalls = () => invoke.mock.calls.filter(([command]) => command === 'analyze_audio_cmd')
  const cancelCalls = () => invoke.mock.calls.filter(([command]) => command === 'cancel_scan_cmd')
  const flush = () => act(() => new Promise(resolve => setTimeout(resolve, 0)))
  const advance = async ms => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })
    await flush()
  }
  const emitProgress = async (path, pct) => {
    await act(async () => {
      progressHandler({ payload: { path, gen: 1, phase: 'measure', pct } })
    })
  }

  // The first file never finishes on its own; the second one does.
  const mockScan = ({ cancel = () => Promise.resolve() } = {}) => {
    invoke.mockImplementation((command, args) => {
      if (command === 'analyze_audio_cmd') {
        return args.path === firstFile.path ? new Promise(() => {}) : Promise.resolve({ recommendations: [] })
      }
      if (command === 'cancel_scan_cmd') return cancel()
      return Promise.resolve()
    })
  }

  const startScan = async () => {
    render(<ConvertTab {...props([firstFile, secondFile])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Scan All (2)' }))
    await flush()
    expect(analyzeCalls()).toEqual([['analyze_audio_cmd', { path: firstFile.path }]])
  }

  const expectSecondFileScanned = () => {
    expect(analyzeCalls()).toHaveLength(2)
    expect(analyzeCalls()[1][1]).toEqual({ path: secondFile.path })
    expect(screen.getByRole('alert')).toHaveTextContent("1 of 2 files couldn't be analyzed and were skipped.")
    expect(screen.getByRole('button', { name: 'Scan All (2)' })).toBeEnabled()
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    preferencesContext.current = preferences()
    progressHandler = null
    invoke.mockReset()
    listen.mockReset()
    listen.mockImplementation((event, handler) => {
      if (event === 'scan:progress') progressHandler = handler
      return Promise.resolve(vi.fn())
    })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('cancels a file with no progress for the stall limit, then scans the next file', async () => {
    let confirmCancel
    mockScan({
      cancel: () =>
        new Promise(resolve => {
          confirmCancel = resolve
        }),
    })
    await startScan()

    await advance(150_000)
    expect(cancelCalls()).toHaveLength(0)

    await advance(5_000)
    expect(cancelCalls()).toHaveLength(1)
    // The next file waits until the backend confirms the cancel.
    expect(analyzeCalls()).toHaveLength(1)

    confirmCancel()
    await flush()
    expectSecondFileScanned()
  })

  it('cancels a file still reporting progress past the per-file cap, then scans the next file', async () => {
    mockScan()
    await startScan()

    for (let elapsed = 0; elapsed < 900_000; elapsed += 60_000) {
      await emitProgress(firstFile.path, elapsed / 900_000)
      await advance(60_000)
    }
    expect(cancelCalls()).toHaveLength(0)
    expect(analyzeCalls()).toHaveLength(1)

    await emitProgress(firstFile.path, 1)
    await advance(5_000)
    expect(cancelCalls()).toHaveLength(1)
    expectSecondFileScanned()
  })

  it('stops and asks to retry Cancel when cancelling a stalled file fails', async () => {
    mockScan({ cancel: () => Promise.reject(new Error('cancel IPC unavailable')) })
    await startScan()

    await advance(155_000)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The scan stalled, but it could not be stopped: Error: cancel IPC unavailable. Retry Cancel before starting another scan.',
    )
    expect(cancelCalls()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Retry cancel' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Scanning (2 files)…' })).toBeDisabled()

    await advance(155_000)
    expect(analyzeCalls()).toHaveLength(1)
    expect(cancelCalls()).toHaveLength(1)
  })

  it('says the scan timed out when cancelling a file past the per-file cap fails', async () => {
    mockScan({ cancel: () => Promise.reject(new Error('cancel IPC unavailable')) })
    await startScan()

    for (let elapsed = 0; elapsed <= 900_000; elapsed += 60_000) {
      await emitProgress(firstFile.path, elapsed / 900_000)
      await advance(60_000)
    }
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The scan timed out, but it could not be stopped: Error: cancel IPC unavailable. Retry Cancel before starting another scan.',
    )
    expect(analyzeCalls()).toHaveLength(1)
  })

  it('keeps scanning a file past the stall limit while progress keeps coming', async () => {
    mockScan()
    await startScan()

    for (let elapsed = 0; elapsed < 450_000; elapsed += 60_000) {
      await emitProgress(firstFile.path, elapsed / 450_000)
      await advance(60_000)
    }

    expect(cancelCalls()).toHaveLength(0)
    expect(analyzeCalls()).toHaveLength(1)
    expect(screen.getByRole('status', { name: 'Recording scan status' })).toHaveTextContent('Scanning 1 of 2')

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await flush()
    expect(cancelCalls()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Scan All (2)' })).toBeEnabled()
  })
})
