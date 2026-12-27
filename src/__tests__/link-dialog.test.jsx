import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open as openFolder } from '@tauri-apps/plugin-dialog'
import LinkDialog from '../components/Convert/LinkDialog'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }))

const LINK = 'https://example.com/hearing.mp3?token=secret'
let emit
let finish
let fail
let onSaved

function Host() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button onClick={() => setOpen(true)}>Reopen</button>
      <LinkDialog open={open} onOpenChange={setOpen} onSaved={onSaved} />
    </>
  )
}

const field = () => screen.getByLabelText('Link to the file')
const startDownload = async () => {
  fireEvent.change(field(), { target: { value: ` ${LINK} ` } })
  fireEvent.click(screen.getByRole('button', { name: 'Download' }))
  await waitFor(() => expect(invoke).toHaveBeenCalledWith('url_import_cmd', expect.anything()))
}

beforeEach(() => {
  onSaved = vi.fn()
  listen.mockImplementation((_name, handler) => {
    emit = payload => handler({ payload })
    return Promise.resolve(() => {})
  })
  invoke.mockImplementation(command =>
    command === 'url_import_cmd'
      ? new Promise((resolve, reject) => {
          finish = resolve
          fail = reject
        })
      : Promise.resolve(true),
  )
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Add from a link', () => {
  it('shows progress, then queues the saved file and closes', async () => {
    render(<Host />)
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled()
    await startDownload()
    expect(invoke).toHaveBeenCalledWith('url_import_cmd', { url: LINK, destDir: null })
    await waitFor(() => {
      emit({ received: 50, total: 200 })
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
    })
    finish('/home/me/Downloads/hearing.mp3')
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('/home/me/Downloads/hearing.mp3'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(invoke).not.toHaveBeenCalledWith('url_import_cancel_cmd')
  })

  it('saves in the folder the person picks', async () => {
    openFolder.mockResolvedValue('/cases/smith')
    render(<Host />)
    fireEvent.click(screen.getByRole('button', { name: 'Choose folder' }))
    await screen.findByText('smith')
    await startDownload()
    expect(invoke).toHaveBeenCalledWith('url_import_cmd', { url: LINK, destDir: '/cases/smith' })
  })

  it('shows why a download failed and lets the person fix the link', async () => {
    render(<Host />)
    await startDownload()
    fail('There is no file at that link.')
    expect(await screen.findByRole('alert')).toHaveTextContent('There is no file at that link.')
    expect(field()).toBeEnabled()
    expect(field()).toHaveValue(` ${LINK} `)
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('cancels when closed during a download, and forgets the link', async () => {
    render(<Host />)
    await startDownload()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel download' }))
    expect(invoke).toHaveBeenCalledWith('url_import_cancel_cmd')
    fail('Download cancelled')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Reopen', hidden: true }))
    expect(field()).toHaveValue('')
    expect(onSaved).not.toHaveBeenCalled()
  })
})
