import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open as openFolder } from '@tauri-apps/plugin-dialog'
import { basename, fmtSize } from '../../utils'
import { Button } from '../ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog'
import { Input } from '../ui/input'
import { Label } from '../ui/label'

// Downloads one recording from a direct link, then hands its path to the
// queue. The link can hold a secret, so it lives only in this form: it is
// never stored, and the form is unmounted when the dialog closes.
function LinkForm({ onSaved, onClose, busyRef }) {
  const [link, setLink] = useState('')
  const [folder, setFolder] = useState('')
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const mountedRef = useRef(true)
  const downloading = progress !== null

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const chooseFolder = async () => {
    try {
      const dir = await openFolder({ directory: true })
      if (dir) setFolder(dir)
    } catch (reason) {
      setError(`Could not open the folder picker: ${String(reason)}`)
    }
  }

  const start = async event => {
    event.preventDefault()
    if (busyRef.current || !link.trim()) return
    busyRef.current = true
    setError('')
    setProgress({ received: 0, total: null })
    let unlisten = () => {}
    let path = ''
    try {
      unlisten = await listen('url-import:progress', ({ payload }) => {
        if (mountedRef.current) setProgress(payload)
      })
      path = await invoke('url_import_cmd', { url: link.trim(), destDir: folder || null })
    } catch (reason) {
      if (mountedRef.current) {
        setProgress(null)
        setError(String(reason))
        inputRef.current?.focus()
      }
    } finally {
      unlisten()
      busyRef.current = false
    }
    if (path) {
      onSaved(path)
      if (mountedRef.current) onClose()
    }
  }

  const percent = progress?.total ? Math.min(100, Math.floor((progress.received / progress.total) * 100)) : null
  const amount = progress?.total
    ? `${fmtSize(progress.received)} of ${fmtSize(progress.total)}`
    : fmtSize(progress?.received || 0)

  return (
    <form className="flex flex-col gap-4 p-6" onSubmit={start}>
      <DialogDescription>
        Paste the link to one audio or video file. DepoAudio saves it on this computer and adds it to the queue. Your
        recordings are not uploaded.
      </DialogDescription>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="recording-link">Link to the file</Label>
        <Input
          id="recording-link"
          ref={inputRef}
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="https://"
          value={link}
          disabled={downloading}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'recording-link-error recording-link-note' : 'recording-link-note'}
          onChange={event => setLink(event.target.value)}
        />
        <p id="recording-link-note" className="type-small text-ink-2">
          YouTube and pages that need a sign-in don&apos;t work here. Download those in your browser first.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="type-label text-ink-2">Save in</p>
          <p className="truncate" title={folder || undefined}>
            {folder ? basename(folder) : 'Downloads'}
          </p>
        </div>
        <Button type="button" variant="outline" disabled={downloading} onClick={chooseFolder}>
          Choose folder
        </Button>
      </div>

      {error && (
        <p id="recording-link-error" role="alert" className="border-l-[3px] border-destructive pl-3 text-destructive">
          {error}
        </p>
      )}

      {downloading && (
        <div className="flex flex-col gap-2">
          <p className="type-small text-ink-2">
            {percent === 100 ? 'Checking the recording' : 'Downloading'}{' '}
            <span className="type-time tabular-nums">{amount}</span>
          </p>
          <span
            className="h-1.5 overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-label="Download progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? undefined}
          >
            <span className="block h-full bg-foreground" style={{ width: `${percent ?? 0}%` }} />
          </span>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onClose}>
          {downloading ? 'Cancel download' : 'Cancel'}
        </Button>
        <Button type="submit" variant="primary" disabled={downloading || !link.trim()}>
          Download
        </Button>
      </div>
    </form>
  )
}

export default function LinkDialog({ open, onOpenChange, onSaved }) {
  const busyRef = useRef(false)

  const close = () => {
    if (busyRef.current) invoke('url_import_cancel_cmd').catch(() => {})
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) close()
      }}
    >
      <DialogContent onInteractOutside={event => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Add from a link</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <LinkForm onSaved={onSaved} onClose={close} busyRef={busyRef} />
      </DialogContent>
    </Dialog>
  )
}
