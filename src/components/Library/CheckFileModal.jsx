import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { CircleCheck, CircleHelp, CircleX, X } from 'lucide-react'
import { basename } from '../../utils'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'

/** What the dialog says for each answer from `check_file_cmd`. */
function resultText(result) {
  const { outcome, fileName, recordedName, outputName, recordName } = result
  switch (outcome) {
    case 'matches-output':
      return {
        title: 'Matches',
        body: 'This file is the same as when DepoAudio saved it.',
        renamed: recordedName !== fileName && recordedName,
      }
    case 'matches-source':
      return {
        title: 'Matches',
        body: `This file is the same as a recording DepoAudio used to make ${outputName}.`,
        renamed: recordedName !== fileName && recordedName,
      }
    case 'different':
      return {
        title: 'Different',
        body: `This file isn’t the one described in the record. The record is for ${outputName}.`,
      }
    case 'no-record':
      return {
        title: 'Can’t check',
        body: 'There’s no export record beside this file. If you have the record, choose it. Its name ends in .depoaudio.json.',
      }
    case 'newer-record':
      return {
        title: 'Can’t check',
        body: `${recordName} is from a newer version of DepoAudio. Update DepoAudio, then check again.`,
      }
    default:
      return {
        title: 'Can’t check',
        body: `${recordName} is damaged or isn’t a DepoAudio export record.`,
      }
  }
}

const ICONS = {
  Matches: <CircleCheck size={16} aria-hidden="true" className="shrink-0 text-success" />,
  Different: <CircleX size={16} aria-hidden="true" className="shrink-0 text-destructive" />,
  'Can’t check': <CircleHelp size={16} aria-hidden="true" className="shrink-0 text-[hsl(var(--sub))]" />,
}

export default function CheckFileModal({ onClose }) {
  const [file, setFile] = useState(null)
  const [percent, setPercent] = useState(null) // null when no check is running
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('')
  // Counts checks, so an answer to one that was cancelled or replaced is ignored.
  const runRef = useRef(0)
  const checking = percent !== null

  useEffect(() => {
    const unlisten = listen('check:progress', event => {
      setPercent(current => (current === null ? null : event.payload))
    })
    return () => {
      runRef.current += 1
      unlisten.then(stop => stop()).catch(() => {})
      invoke('check_cancel_cmd').catch(() => {})
    }
  }, [])

  const pick = async options => {
    try {
      return await openDialog({ multiple: false, ...options })
    } catch (error) {
      console.error('File picker failed:', error)
      setResult(null)
      setMessage('The file picker could not be opened. Try again, or restart DepoAudio.')
      return null
    }
  }

  const check = async (path, recordPath) => {
    const run = ++runRef.current
    setFile(path)
    setResult(null)
    setMessage('')
    setPercent(0)
    try {
      const answer = await invoke('check_file_cmd', { path, recordPath })
      if (run !== runRef.current) return
      setResult(answer)
    } catch (error) {
      if (run !== runRef.current) return
      setMessage(String(error))
    }
    setPercent(null)
  }

  const chooseFile = async () => {
    const path = await pick({ title: 'Choose a file to check' })
    if (path) await check(path, null)
  }

  const chooseRecord = async () => {
    const recordPath = await pick({
      title: 'Choose the export record',
      filters: [{ name: 'Export record', extensions: ['json'] }],
    })
    if (recordPath) await check(file, recordPath)
  }

  const cancel = () => {
    runRef.current += 1
    setPercent(null)
    setMessage('Check cancelled.')
    invoke('check_cancel_cmd').catch(() => {})
  }

  const text = result && resultText(result)

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) onClose()
      }}
    >
      <DialogContent aria-busy={checking}>
        <DialogHeader>
          <DialogTitle>Check a file</DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close file check"
              className="rounded-full p-1 text-[hsl(var(--sub))] hover:text-foreground transition-colors"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </DialogClose>
        </DialogHeader>
        <DialogDescription className="px-5 pt-2.5 type-small text-[hsl(var(--sub))] leading-relaxed">
          See whether a file has changed since DepoAudio saved its export record. You can check the saved file or a
          recording it was made from. Nothing leaves this computer, and neither file is changed.
        </DialogDescription>

        <div className="px-5 pt-3.5 flex flex-col gap-2.5">
          {file && <p className="type-small font-semibold text-foreground break-all">{basename(file)}</p>}
          {checking && (
            <div className="flex items-center gap-2.5">
              <span
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-label="File check progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <span className="block h-full bg-[hsl(var(--blue))]" style={{ width: `${percent}%` }} />
              </span>
              <span aria-hidden="true" className="font-mono type-small tabular-nums text-[hsl(var(--sub))]">
                {percent}%
              </span>
            </div>
          )}
          <div role="status" aria-live="polite" aria-atomic="true">
            {checking && <span className="sr-only">Checking the file.</span>}
            {message && <p className="type-small text-foreground break-words">{message}</p>}
            {text && (
              <div className="rounded-md border border-border px-3 py-2.5">
                <p className="flex items-center gap-2 font-semibold text-foreground">
                  {ICONS[text.title]}
                  {text.title}
                </p>
                <p className="mt-1 type-small text-foreground break-words">{text.body}</p>
                {text.renamed && (
                  <p className="mt-1 type-small text-foreground break-words">Its name in the record: {text.renamed}</p>
                )}
                {(text.title === 'Matches' || text.title === 'Different') && (
                  <p className="mt-2 type-small text-[hsl(var(--sub))]">
                    The record isn’t signed. A match shows only that the file and the record agree, not who made them.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          {result && !checking && result.outcome.endsWith('record') && (
            <Button type="button" onClick={chooseRecord}>
              Choose its record
            </Button>
          )}
          {/* One button throughout, so keyboard focus stays put when a check starts or ends. */}
          <Button
            key="main"
            type="button"
            variant={checking ? 'default' : 'primary'}
            onClick={checking ? cancel : chooseFile}
          >
            {checking ? 'Cancel' : file ? 'Check another file' : 'Choose a file'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
