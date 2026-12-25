import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import LibraryTab from '../components/Library/LibraryTab'

let onProgress = null
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn((name, handler) => {
    if (name === 'check:progress') onProgress = handler
    return Promise.resolve(() => {})
  }),
}))
vi.mock('../hooks/PreferencesContext', () => ({ usePreferencesContext: () => ({ maxScanDepth: 5 }) }))

vi.mock('../lib/speakerColors', () => ({ useSpeakerColors: () => ['#111'], speakerColorAt: () => '#111' }))

let answers
beforeEach(() => {
  answers = []
  invoke.mockImplementation(command =>
    command === 'check_file_cmd'
      ? new Promise((resolve, reject) => answers.push({ resolve, reject }))
      : Promise.resolve(),
  )
  open.mockResolvedValue('/rec/exhibit.wav')
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const answer = (outcome, extra) => ({
  outcome,
  fileName: 'exhibit.wav',
  recordName: 'room4.wav.depoaudio.json',
  recordedName: 'room4.wav',
  outputName: 'room4.wav',
  ...extra,
})

async function startCheck() {
  render(<LibraryTab cases={[]} setCases={vi.fn()} search="" setSearch={vi.fn()} labels={[]} readOnly />)
  // Checking reads no Library data, so it works while the Library is read-only.
  fireEvent.click(screen.getByRole('button', { name: 'Check a file' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Choose a file' }))
  await waitFor(() => expect(answers).toHaveLength(1))
}

const status = () => within(screen.getByRole('dialog'))

describe('Check a file', () => {
  it('shows progress, then a match with the recorded name and what it does not prove', async () => {
    await startCheck()
    expect(invoke).toHaveBeenCalledWith('check_file_cmd', { path: '/rec/exhibit.wav', recordPath: null })
    act(() => onProgress({ payload: 40 }))
    expect(screen.getByRole('progressbar', { name: 'File check progress' })).toHaveAttribute('aria-valuenow', '40')

    await act(async () => answers[0].resolve(answer('matches-output')))
    const live = status().getByRole('status')
    expect(live).toHaveTextContent('Matches')
    expect(live).toHaveTextContent('This file is the same as when DepoAudio saved it.')
    expect(live).toHaveTextContent('Its name in the record: room4.wav')
    expect(live).toHaveTextContent('The record isn’t signed.')
    expect(live.textContent).not.toMatch(/authentic|certified|verified/i)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it.each([
    ['matches-source', 'a recording DepoAudio used to make room4.wav'],
    ['different', 'Different'],
    ['newer-record', 'newer version of DepoAudio'],
    ['damaged-record', 'is damaged or isn’t a DepoAudio export record'],
  ])('says what %s means', async (outcome, words) => {
    await startCheck()
    await act(async () => answers[0].resolve(answer(outcome)))
    expect(status().getByRole('status')).toHaveTextContent(words)
  })

  it('asks for the record when there is none beside the file', async () => {
    await startCheck()
    await act(async () => answers[0].resolve(answer('no-record', { recordName: null })))
    open.mockResolvedValue('/other/room4.wav.depoaudio.json')
    fireEvent.click(screen.getByRole('button', { name: 'Choose its record' }))
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('check_file_cmd', {
        path: '/rec/exhibit.wav',
        recordPath: '/other/room4.wav.depoaudio.json',
      }),
    )
  })

  it('stops on Cancel and ignores a late answer', async () => {
    await startCheck()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(invoke).toHaveBeenCalledWith('check_cancel_cmd')
    await act(async () => answers[0].resolve(answer('matches-output')))
    expect(status().getByRole('status')).toHaveTextContent('Check cancelled.')
    expect(screen.queryByText('Matches')).not.toBeInTheDocument()
  })

  it('shows why a file could not be read', async () => {
    await startCheck()
    await act(async () => answers[0].reject('The file could not be read: denied'))
    expect(status().getByRole('status')).toHaveTextContent('The file could not be read: denied')
  })
})
